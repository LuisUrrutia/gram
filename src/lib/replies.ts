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

const REPLIES_PAGE_SIZE = 12;
const REPLIES_CARD_SEPARATOR = "----------------------------------------";
const REPLIES_WRAP_WIDTH = 88;

export type RepliesAuthor = MediaDiscussionAuthor;

export type Reply = {
  id: string;
  mediaId?: string;
  parentCommentId?: string;
  repliedToCommentId?: string;
  replyRootCommentId?: string;
  text: string;
  createdAt?: number;
  createdAtUtc?: number;
  likeCount?: number;
  childCommentIndex?: number;
  isRankedComment?: boolean;
  author?: RepliesAuthor;
};

export type ParentComment = {
  id: string;
  mediaId?: string;
  parentCommentId?: string;
  text: string;
  createdAt?: number;
  createdAtUtc?: number;
  likeCount?: number;
  childCommentCount?: number;
  author?: RepliesAuthor;
};

export type RepliesPageInfo = {
  childCommentCount?: number;
  hasMoreHeadChildComments: boolean;
  hasMoreTailChildComments: boolean;
  nextMinChildCursor?: string;
  nextMaxChildCursor?: string;
  status?: string;
};

export type RepliesPage = {
  replies: Reply[];
  parentComment?: ParentComment;
  pageInfo: RepliesPageInfo;
};

export type RepliesResult = {
  mediaId: string;
  commentId: string;
  replies: Reply[];
  parentComment?: ParentComment | undefined;
  pageInfo: RepliesPageInfo;
};

export type FetchRepliesInput = {
  mediaId: string;
  commentId: string;
  limit: number;
  all?: boolean;
  pageSize?: number;
  cookieHeader: string;
  tokens: InstagramTokens;
  minId?: string;
  referer?: string;
  userAgent?: string;
  fetchImpl?: typeof fetch;
};

export type RepliesTarget = {
  mediaId: string;
  referer?: string;
};

export function prepareRepliesRequest(input: {
  mediaId: string;
  commentId: string;
  cookieHeader: string;
  tokens: InstagramTokens;
  pageSize?: number;
  minId?: string;
  referer?: string;
  userAgent?: string;
}): {
  endpoint: string;
  method: "GET";
  headers: Record<string, string>;
} {
  return {
    endpoint: buildRepliesUrl(input),
    method: "GET",
    headers: buildRepliesHeaders(input),
  };
}

export function resolveRepliesTarget(target: string): RepliesTarget {
  return resolveMediaDiscussionTarget(
    target,
    "Replies target must be a media id, post URL, or shortcode.",
  );
}

export function parseRepliesPage(body: unknown): RepliesPage {
  if (!isRecord(body)) {
    return {
      replies: [],
      pageInfo: {
        hasMoreHeadChildComments: false,
        hasMoreTailChildComments: false,
      },
    };
  }

  const rawReplies = Array.isArray(body.child_comments)
    ? body.child_comments
    : [];
  const replies = rawReplies.flatMap((rawReply) => {
    const reply = parseReply(rawReply);
    return reply === undefined ? [] : [reply];
  });
  const parentComment = parseParentComment(body.parent_comment);

  return {
    replies,
    ...(parentComment === undefined ? {} : { parentComment }),
    pageInfo: parseRepliesPageInfo(body),
  };
}

export async function fetchReplies(
  input: FetchRepliesInput,
): Promise<RepliesResult> {
  validateRepliesInputs(input);

  const fetchImpl = input.fetchImpl ?? fetch;
  const all = input.all === true;
  const pageSize = input.pageSize ?? (all === true ? 50 : REPLIES_PAGE_SIZE);
  let parentComment: ParentComment | undefined;
  let pageInfo: RepliesPageInfo = {
    hasMoreHeadChildComments: false,
    hasMoreTailChildComments: false,
  };
  const replies = await fetchMediaDiscussionPages<
    RepliesPage,
    Reply,
    string | undefined
  >({
    all,
    limit: input.limit,
    initialCursor: input.minId,
    fetchPage: (minId) => fetchRepliesPage(input, minId, pageSize, fetchImpl),
    readItems: (page) => page.replies,
    onPage: (page) => {
      if (parentComment === undefined && page.parentComment !== undefined) {
        parentComment = page.parentComment;
      }
      pageInfo = page.pageInfo;
    },
    getRequestKey: getRepliesRequestKey,
    getNextCursor: getNextRepliesCursor,
  });

  return {
    mediaId: input.mediaId,
    commentId: input.commentId,
    replies,
    ...(parentComment === undefined ? {} : { parentComment }),
    pageInfo,
  };
}

export function formatReplies(result: RepliesResult): string {
  const lines = [
    `replies for media_id: ${result.mediaId}`,
    `parent_comment_id: ${result.commentId}`,
  ];
  if (result.pageInfo.childCommentCount === undefined) {
    lines.push(`count: ${result.replies.length}`);
  } else {
    lines.push(
      `total: ${result.pageInfo.childCommentCount}`,
      `retrieved: ${result.replies.length}`,
    );
  }

  if (result.parentComment !== undefined) {
    lines.push("", formatParentComment(result.parentComment));
  }

  if (result.replies.length === 0) {
    return [...lines, "No replies found."].join("\n");
  }

  return [
    ...lines,
    "",
    result.replies
      .map((reply, index) => formatReply(reply, index))
      .join(`\n\n${REPLIES_CARD_SEPARATOR}\n\n`),
    ...formatRepliesNextPageHint(
      result.mediaId,
      result.commentId,
      result.pageInfo,
    ),
  ].join("\n");
}

function buildRepliesUrl(input: {
  mediaId: string;
  commentId: string;
  pageSize?: number;
  minId?: string;
}): string {
  const url = new URL(
    `${INSTAGRAM_MEDIA_ENDPOINT_BASE}/${encodeURIComponent(input.mediaId)}/comments/${encodeURIComponent(input.commentId)}/child_comments/`,
  );
  url.searchParams.set("is_chronological", "true");
  url.searchParams.set("paging_direction", "view_more");
  url.searchParams.set("count", String(input.pageSize ?? REPLIES_PAGE_SIZE));
  if (input.minId !== undefined) {
    url.searchParams.set("min_id", input.minId);
  }
  return url.toString();
}

function getRepliesRequestKey(minId: string | undefined): string {
  return minId === undefined ? "root" : `min:${minId}`;
}

function buildRepliesHeaders(input: {
  cookieHeader: string;
  tokens: InstagramTokens;
  referer?: string;
  userAgent?: string;
}): Record<string, string> {
  return buildMediaDiscussionHeaders(input);
}

function validateRepliesInputs(input: FetchRepliesInput): void {
  const pageSize =
    input.pageSize ?? (input.all === true ? 50 : REPLIES_PAGE_SIZE);
  validateMediaDiscussionInputs({
    resourceName: "Replies",
    cookieHeader: input.cookieHeader,
    tokens: input.tokens,
    limit: input.limit,
    pageSize,
  });
}

async function fetchRepliesPage(
  input: FetchRepliesInput,
  minId: string | undefined,
  pageSize: number,
  fetchImpl: typeof fetch,
): Promise<RepliesPage> {
  const prepared = prepareRepliesRequest({
    mediaId: input.mediaId,
    commentId: input.commentId,
    cookieHeader: input.cookieHeader,
    tokens: input.tokens,
    pageSize,
    ...(minId === undefined ? {} : { minId }),
    ...(input.referer === undefined ? {} : { referer: input.referer }),
    ...(input.userAgent === undefined ? {} : { userAgent: input.userAgent }),
  });
  const response = await fetchImpl(prepared.endpoint, {
    method: prepared.method,
    headers: prepared.headers,
  });

  if (!response.ok) {
    throw new Error(
      `Instagram replies GET failed with HTTP ${response.status}.`,
    );
  }

  return parseRepliesPage(await response.json());
}

function parseReply(value: unknown): Reply | undefined {
  if (!isRecord(value)) {
    return undefined;
  }
  const id = readIdentifier(value, ["id", "pk", "strong_id__", "comment_id"]);
  const text = readString(value, "text");
  if (id === undefined || text === undefined) {
    return undefined;
  }

  const mediaId = readIdentifier(value, ["media_id"]);
  const parentCommentId = readIdentifier(value, ["parent_comment_id"]);
  const repliedToCommentId = readIdentifier(value, ["replied_to_comment_id"]);
  const replyRootCommentId = readIdentifier(value, ["reply_root_comment_id"]);
  const createdAt = readNumber(value, "created_at");
  const createdAtUtc = readNumber(value, "created_at_utc");
  const likeCount =
    readNumber(value, "comment_like_count") ?? readNumber(value, "like_count");
  const childCommentIndex = readNumber(value, "child_comment_index");
  const isRankedComment = readBoolean(value, "is_ranked_comment");
  const author = parseRepliesAuthor(value.user);

  return {
    id,
    ...(mediaId === undefined ? {} : { mediaId }),
    ...(parentCommentId === undefined ? {} : { parentCommentId }),
    ...(repliedToCommentId === undefined ? {} : { repliedToCommentId }),
    ...(replyRootCommentId === undefined ? {} : { replyRootCommentId }),
    text,
    ...(createdAt === undefined ? {} : { createdAt }),
    ...(createdAtUtc === undefined ? {} : { createdAtUtc }),
    ...(likeCount === undefined ? {} : { likeCount }),
    ...(childCommentIndex === undefined ? {} : { childCommentIndex }),
    ...(isRankedComment === undefined ? {} : { isRankedComment }),
    ...(author === undefined ? {} : { author }),
  };
}

function parseParentComment(value: unknown): ParentComment | undefined {
  if (!isRecord(value)) {
    return undefined;
  }
  const id = readIdentifier(value, ["id", "pk", "strong_id__", "comment_id"]);
  const text = readString(value, "text");
  if (id === undefined || text === undefined) {
    return undefined;
  }

  const mediaId = readIdentifier(value, ["media_id"]);
  const parentCommentId = readIdentifier(value, ["parent_comment_id"]);
  const createdAt = readNumber(value, "created_at");
  const createdAtUtc = readNumber(value, "created_at_utc");
  const likeCount =
    readNumber(value, "comment_like_count") ?? readNumber(value, "like_count");
  const childCommentCount = readNumber(value, "child_comment_count");
  const author = parseRepliesAuthor(value.user);

  return {
    id,
    ...(mediaId === undefined ? {} : { mediaId }),
    ...(parentCommentId === undefined ? {} : { parentCommentId }),
    text,
    ...(createdAt === undefined ? {} : { createdAt }),
    ...(createdAtUtc === undefined ? {} : { createdAtUtc }),
    ...(likeCount === undefined ? {} : { likeCount }),
    ...(childCommentCount === undefined ? {} : { childCommentCount }),
    ...(author === undefined ? {} : { author }),
  };
}

function parseRepliesAuthor(value: unknown): RepliesAuthor | undefined {
  return parseMediaDiscussionAuthor(value);
}

function parseRepliesPageInfo(
  record: Record<string, unknown>,
): RepliesPageInfo {
  const childCommentCount = readNumber(record, "child_comment_count");
  const hasMoreHeadChildComments =
    readBoolean(record, "has_more_head_child_comments") ?? false;
  const hasMoreTailChildComments =
    readBoolean(record, "has_more_tail_child_comments") ?? false;
  const nextMinChildCursor = readString(record, "next_min_child_cursor");
  const nextMaxChildCursor =
    readString(record, "next_max_child_cursor") ??
    readString(record, "next_max_child_comment_id");
  const status = readString(record, "status");

  return {
    ...(childCommentCount === undefined ? {} : { childCommentCount }),
    hasMoreHeadChildComments,
    hasMoreTailChildComments,
    ...(nextMinChildCursor === undefined ? {} : { nextMinChildCursor }),
    ...(nextMaxChildCursor === undefined ? {} : { nextMaxChildCursor }),
    ...(status === undefined ? {} : { status }),
  };
}

function formatReply(reply: Reply, index: number): string {
  const lines = [`${index + 1}. ${formatRepliesAuthor(reply.author)}`];
  lines.push(...formatReplyField("reply: ", normalizeText(reply.text)));
  lines.push(`   reply_id: ${reply.id}`);
  const metadata = formatReplyMetadata(reply);
  if (metadata.length > 0) {
    lines.push(`   ${metadata}`);
  }
  return lines.join("\n");
}

function formatParentComment(parentComment: ParentComment): string {
  const lines = [`parent: ${formatRepliesAuthor(parentComment.author)}`];
  lines.push(
    ...formatReplyField("comment: ", normalizeText(parentComment.text)),
  );
  lines.push(`   comment_id: ${parentComment.id}`);
  const metadata = formatParentCommentMetadata(parentComment);
  if (metadata.length > 0) {
    lines.push(`   ${metadata}`);
  }
  return lines.join("\n");
}

function formatRepliesAuthor(author: RepliesAuthor | undefined): string {
  return formatMediaDiscussionAuthor(author);
}

function formatReplyMetadata(reply: Reply): string {
  return [
    reply.likeCount === undefined ? undefined : `likes: ${reply.likeCount}`,
    formatRepliesTimestamp(reply.createdAtUtc ?? reply.createdAt),
  ]
    .filter((entry): entry is string => entry !== undefined && entry.length > 0)
    .join(" | ");
}

function formatParentCommentMetadata(parentComment: ParentComment): string {
  return [
    parentComment.likeCount === undefined
      ? undefined
      : `likes: ${parentComment.likeCount}`,
    parentComment.childCommentCount === undefined
      ? undefined
      : `replies: ${parentComment.childCommentCount}`,
    formatRepliesTimestamp(
      parentComment.createdAtUtc ?? parentComment.createdAt,
    ),
  ]
    .filter((entry): entry is string => entry !== undefined && entry.length > 0)
    .join(" | ");
}

function formatRepliesTimestamp(value: number | undefined): string | undefined {
  return formatMediaDiscussionTimestamp(value);
}

function formatRepliesNextPageHint(
  mediaId: string,
  commentId: string,
  pageInfo: RepliesPageInfo,
): string[] {
  if (
    pageInfo.hasMoreHeadChildComments &&
    pageInfo.nextMinChildCursor !== undefined &&
    pageInfo.nextMinChildCursor.length > 0
  ) {
    return [
      "",
      "To get more replies, run:",
      `  gram replies ${mediaId} ${commentId} --min-id ${formatShellArg(pageInfo.nextMinChildCursor)}`,
    ];
  }
  return [];
}

function getNextRepliesCursor(page: RepliesPage): string | undefined {
  if (
    page.pageInfo.hasMoreHeadChildComments &&
    page.pageInfo.nextMinChildCursor !== undefined &&
    page.pageInfo.nextMinChildCursor.length > 0
  ) {
    return page.pageInfo.nextMinChildCursor;
  }
  return undefined;
}

function formatReplyField(prefix: string, value: string): string[] {
  return formatWrappedField(prefix, value, REPLIES_WRAP_WIDTH);
}
