import { INSTAGRAM_MEDIA_ENDPOINT_BASE } from "./constants.js";
import type { InstagramTokens } from "./graphql/tokens.js";
import {
  type MediaDiscussionAuthor,
  buildMediaDiscussionHeaders,
  fetchMediaDiscussionPages,
  formatMediaDiscussionAuthor,
  formatMediaDiscussionTimestamp,
  formatShellArg,
  formatWrappedField,
  isRecord,
  normalizeText,
  parseMediaDiscussionAuthor,
  readBoolean,
  readIdentifier,
  readNumber,
  readString,
  resolveMediaDiscussionTarget,
  validateMediaDiscussionInputs,
} from "./mediaDiscussion.js";

const COMMENTS_PAGE_SIZE = 12;
const COMMENTS_CARD_SEPARATOR = "----------------------------------------";
const COMMENTS_WRAP_WIDTH = 88;

export type CommentsAuthor = MediaDiscussionAuthor;

export type Comment = {
  id: string;
  mediaId?: string;
  text: string;
  createdAt?: number;
  createdAtUtc?: number;
  likeCount?: number;
  childCommentCount?: number;
  commentIndex?: number;
  isRankedComment?: boolean;
  author?: CommentsAuthor;
};

export type CommentsCaption = {
  id: string;
  text: string;
  createdAt?: number;
  createdAtUtc?: number;
  author?: CommentsAuthor;
};

export type CommentsPageInfo = {
  commentCount?: number;
  hasMoreComments: boolean;
  hasMoreHeadloadComments: boolean;
  nextMinId?: string;
  nextMaxId?: string;
  threadingEnabled?: boolean;
};

export type CommentsPage = {
  comments: Comment[];
  caption?: CommentsCaption;
  pageInfo: CommentsPageInfo;
};

export type CommentsResult = {
  mediaId: string;
  comments: Comment[];
  caption?: CommentsCaption | undefined;
  pageInfo: CommentsPageInfo;
};

export type FetchCommentsInput = {
  mediaId: string;
  limit: number;
  all?: boolean;
  pageSize?: number;
  cookieHeader: string;
  tokens: InstagramTokens;
  minId?: string;
  maxId?: string;
  referer?: string;
  userAgent?: string;
  fetchImpl?: typeof fetch;
};

export type CommentsTarget = {
  mediaId: string;
  referer?: string;
};

export function prepareCommentsRequest(input: {
  mediaId: string;
  cookieHeader: string;
  tokens: InstagramTokens;
  pageSize?: number;
  minId?: string;
  maxId?: string;
  referer?: string;
  userAgent?: string;
}): {
  endpoint: string;
  method: "GET";
  headers: Record<string, string>;
} {
  return {
    endpoint: buildCommentsUrl(input),
    method: "GET",
    headers: buildCommentsHeaders(input),
  };
}

export function resolveCommentsTarget(target: string): CommentsTarget {
  return resolveMediaDiscussionTarget(
    target,
    "Comments target must be a media id, post URL, or shortcode.",
  );
}

export function parseCommentsPage(body: unknown): CommentsPage {
  if (!isRecord(body)) {
    return {
      comments: [],
      pageInfo: { hasMoreComments: false, hasMoreHeadloadComments: false },
    };
  }

  const rawComments = Array.isArray(body.comments) ? body.comments : [];
  const comments = rawComments.flatMap((rawComment) => {
    const comment = parseComment(rawComment);
    return comment === undefined ? [] : [comment];
  });
  const caption = parseCaption(body.caption);

  return {
    comments,
    ...(caption === undefined ? {} : { caption }),
    pageInfo: parseCommentsPageInfo(body),
  };
}

export async function fetchComments(
  input: FetchCommentsInput,
): Promise<CommentsResult> {
  validateCommentsInputs(input);

  const fetchImpl = input.fetchImpl ?? fetch;
  const all = input.all === true;
  let caption: CommentsCaption | undefined;
  let pageInfo: CommentsPageInfo = {
    hasMoreComments: false,
    hasMoreHeadloadComments: false,
  };
  const comments = await fetchMediaDiscussionPages<
    CommentsPage,
    Comment,
    CommentsCursor
  >({
    all,
    limit: input.limit,
    initialCursor: { minId: input.minId, maxId: input.maxId },
    fetchPage: (cursor) =>
      fetchCommentsPage(input, cursor.minId, cursor.maxId, fetchImpl),
    readItems: (page) => page.comments,
    onPage: (page) => {
      if (caption === undefined && page.caption !== undefined) {
        caption = page.caption;
      }
      pageInfo = page.pageInfo;
    },
    getRequestKey: getCommentsRequestKey,
    getNextCursor: getNextCommentsCursor,
  });

  return {
    mediaId: input.mediaId,
    comments,
    ...(caption === undefined ? {} : { caption }),
    pageInfo,
  };
}

export function formatComments(result: CommentsResult): string {
  const lines = [`comments for media_id: ${result.mediaId}`];
  if (result.pageInfo.commentCount === undefined) {
    lines.push(`count: ${result.comments.length}`);
  } else {
    lines.push(
      `total: ${result.pageInfo.commentCount}`,
      `retrieved: ${result.comments.length}`,
    );
  }

  if (result.caption !== undefined) {
    lines.push(`caption: ${normalizeText(result.caption.text)}`);
  }

  if (result.comments.length === 0) {
    return [...lines, "No comments found."].join("\n");
  }

  return [
    ...lines,
    "",
    result.comments
      .map((comment, index) => formatComment(comment, index))
      .join(`\n\n${COMMENTS_CARD_SEPARATOR}\n\n`),
    ...formatCommentsNextPageHint(result.mediaId, result.pageInfo),
  ].join("\n");
}

function buildCommentsUrl(input: {
  mediaId: string;
  pageSize?: number;
  minId?: string;
  maxId?: string;
}): string {
  const url = new URL(
    `${INSTAGRAM_MEDIA_ENDPOINT_BASE}/${encodeURIComponent(input.mediaId)}/comments/`,
  );
  url.searchParams.set("can_support_threading", "true");
  url.searchParams.set("permalink_enabled", "false");
  url.searchParams.set("count", String(input.pageSize ?? COMMENTS_PAGE_SIZE));
  if (input.minId !== undefined) {
    url.searchParams.set("min_id", input.minId);
  }
  if (input.maxId !== undefined) {
    url.searchParams.set("max_id", input.maxId);
  }
  return url.toString();
}

function buildCommentsHeaders(input: {
  cookieHeader: string;
  tokens: InstagramTokens;
  referer?: string;
  userAgent?: string;
}): Record<string, string> {
  return buildMediaDiscussionHeaders(input);
}

function validateCommentsInputs(input: FetchCommentsInput): void {
  const pageSize =
    input.pageSize ?? (input.all === true ? 50 : COMMENTS_PAGE_SIZE);
  validateMediaDiscussionInputs({
    resourceName: "Comments",
    cookieHeader: input.cookieHeader,
    tokens: input.tokens,
    limit: input.limit,
    pageSize,
  });
}

async function fetchCommentsPage(
  input: FetchCommentsInput,
  minId: string | undefined,
  maxId: string | undefined,
  fetchImpl: typeof fetch,
): Promise<CommentsPage> {
  const prepared = prepareCommentsRequest({
    mediaId: input.mediaId,
    cookieHeader: input.cookieHeader,
    tokens: input.tokens,
    pageSize: input.pageSize ?? (input.all === true ? 50 : COMMENTS_PAGE_SIZE),
    ...(minId === undefined ? {} : { minId }),
    ...(maxId === undefined ? {} : { maxId }),
    ...(input.referer === undefined ? {} : { referer: input.referer }),
    ...(input.userAgent === undefined ? {} : { userAgent: input.userAgent }),
  });
  const response = await fetchImpl(prepared.endpoint, {
    method: prepared.method,
    headers: prepared.headers,
  });

  if (!response.ok) {
    throw new Error(
      `Instagram comments GET failed with HTTP ${response.status}.`,
    );
  }

  return parseCommentsPage(await response.json());
}

function parseComment(value: unknown): Comment | undefined {
  if (!isRecord(value)) {
    return undefined;
  }
  const id = readIdentifier(value, ["id", "pk", "strong_id__", "comment_id"]);
  const text = readString(value, "text");
  if (id === undefined || text === undefined) {
    return undefined;
  }

  const mediaId = readIdentifier(value, ["media_id"]);
  const createdAt = readNumber(value, "created_at");
  const createdAtUtc = readNumber(value, "created_at_utc");
  const likeCount =
    readNumber(value, "comment_like_count") ?? readNumber(value, "like_count");
  const childCommentCount = readNumber(value, "child_comment_count");
  const commentIndex = readNumber(value, "comment_index");
  const isRankedComment = readBoolean(value, "is_ranked_comment");
  const author = parseCommentsAuthor(value.user);

  return {
    id,
    ...(mediaId === undefined ? {} : { mediaId }),
    text,
    ...(createdAt === undefined ? {} : { createdAt }),
    ...(createdAtUtc === undefined ? {} : { createdAtUtc }),
    ...(likeCount === undefined ? {} : { likeCount }),
    ...(childCommentCount === undefined ? {} : { childCommentCount }),
    ...(commentIndex === undefined ? {} : { commentIndex }),
    ...(isRankedComment === undefined ? {} : { isRankedComment }),
    ...(author === undefined ? {} : { author }),
  };
}

function parseCaption(value: unknown): CommentsCaption | undefined {
  if (!isRecord(value)) {
    return undefined;
  }
  const id = readIdentifier(value, ["id", "pk", "strong_id__", "caption_id"]);
  const text = readString(value, "text");
  if (id === undefined || text === undefined) {
    return undefined;
  }
  const createdAt = readNumber(value, "created_at");
  const createdAtUtc = readNumber(value, "created_at_utc");
  const author = parseCommentsAuthor(value.user);
  return {
    id,
    text,
    ...(createdAt === undefined ? {} : { createdAt }),
    ...(createdAtUtc === undefined ? {} : { createdAtUtc }),
    ...(author === undefined ? {} : { author }),
  };
}

function parseCommentsAuthor(value: unknown): CommentsAuthor | undefined {
  return parseMediaDiscussionAuthor(value);
}

function parseCommentsPageInfo(
  record: Record<string, unknown>,
): CommentsPageInfo {
  const commentCount = readNumber(record, "comment_count");
  const hasMoreComments = readBoolean(record, "has_more_comments") ?? false;
  const hasMoreHeadloadComments =
    readBoolean(record, "has_more_headload_comments") ?? false;
  const nextMinId = readString(record, "next_min_id");
  const nextMaxId = readString(record, "next_max_id");
  const threadingEnabled = readBoolean(record, "threading_enabled");

  return {
    ...(commentCount === undefined ? {} : { commentCount }),
    hasMoreComments,
    hasMoreHeadloadComments,
    ...(nextMinId === undefined ? {} : { nextMinId }),
    ...(nextMaxId === undefined ? {} : { nextMaxId }),
    ...(threadingEnabled === undefined ? {} : { threadingEnabled }),
  };
}

function formatComment(comment: Comment, index: number): string {
  const lines = [`${index + 1}. ${formatCommentsAuthor(comment.author)}`];
  lines.push(...formatCommentField("comment: ", normalizeText(comment.text)));
  lines.push(`   comment_id: ${comment.id}`);
  const metadata = formatCommentMetadata(comment);
  if (metadata.length > 0) {
    lines.push(`   ${metadata}`);
  }
  return lines.join("\n");
}

function formatCommentsAuthor(author: CommentsAuthor | undefined): string {
  return formatMediaDiscussionAuthor(author);
}

function formatCommentMetadata(comment: Comment): string {
  return [
    comment.likeCount === undefined ? undefined : `likes: ${comment.likeCount}`,
    comment.childCommentCount === undefined
      ? undefined
      : `replies: ${comment.childCommentCount}`,
    formatCommentsTimestamp(comment.createdAtUtc ?? comment.createdAt),
  ]
    .filter((entry): entry is string => entry !== undefined && entry.length > 0)
    .join(" | ");
}

function formatCommentsTimestamp(
  value: number | undefined,
): string | undefined {
  return formatMediaDiscussionTimestamp(value);
}

function formatCommentsNextPageHint(
  mediaId: string,
  pageInfo: CommentsPageInfo,
): string[] {
  if (
    pageInfo.hasMoreHeadloadComments &&
    pageInfo.nextMinId !== undefined &&
    pageInfo.nextMinId.length > 0
  ) {
    return [
      "",
      "To get more comments, run:",
      `  gram comments ${mediaId} --min-id ${formatShellArg(pageInfo.nextMinId)}`,
    ];
  }
  if (
    pageInfo.hasMoreComments &&
    pageInfo.nextMaxId !== undefined &&
    pageInfo.nextMaxId.length > 0
  ) {
    return [
      "",
      "To get more comments, run:",
      `  gram comments ${mediaId} --max-id ${formatShellArg(pageInfo.nextMaxId)}`,
    ];
  }
  return [];
}

type CommentsCursor = {
  minId: string | undefined;
  maxId: string | undefined;
};

function getNextCommentsCursor(page: CommentsPage): CommentsCursor | undefined {
  if (
    page.pageInfo.hasMoreHeadloadComments &&
    page.pageInfo.nextMinId !== undefined &&
    page.pageInfo.nextMinId.length > 0
  ) {
    return { minId: page.pageInfo.nextMinId, maxId: undefined };
  }
  if (
    page.pageInfo.hasMoreComments &&
    page.pageInfo.nextMaxId !== undefined &&
    page.pageInfo.nextMaxId.length > 0
  ) {
    return { minId: undefined, maxId: page.pageInfo.nextMaxId };
  }
  return undefined;
}

function getCommentsRequestKey(cursor: CommentsCursor): string {
  if (cursor.minId !== undefined) {
    return `min:${cursor.minId}`;
  }
  if (cursor.maxId !== undefined) {
    return `max:${cursor.maxId}`;
  }
  return "root";
}

function formatCommentField(prefix: string, value: string): string[] {
  return formatWrappedField(prefix, value, COMMENTS_WRAP_WIDTH);
}
