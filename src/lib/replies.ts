import {
  DEFAULT_IG_APP_ID,
  INSTAGRAM_HOME_URL,
  INSTAGRAM_MEDIA_ENDPOINT_BASE,
} from "./constants.js";
import type { InstagramTokens } from "./graphql/tokens.js";

const REPLIES_USER_AGENT =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/148.0.0.0 Safari/537.36";
const REPLIES_PAGE_SIZE = 12;
const REPLIES_CARD_SEPARATOR = "----------------------------------------";
const REPLIES_WRAP_WIDTH = 88;
const INSTAGRAM_SHORTCODE_ALPHABET =
  "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
const INSTAGRAM_POST_PATH_PATTERN = /^\/(p|reel|tv)\/([^/?#]+)\/?$/;

const REPLIES_BROWSER_HEADERS = {
  "accept-language": "en-US,en;q=0.9",
  priority: "u=1, i",
  "sec-ch-prefers-color-scheme": "dark",
  "sec-ch-ua": '"Not/A)Brand";v="99", "Chromium";v="148"',
  "sec-ch-ua-full-version-list":
    '"Not/A)Brand";v="99.0.0.0", "Chromium";v="148.0.7778.216"',
  "sec-ch-ua-mobile": "?0",
  "sec-ch-ua-model": '""',
  "sec-ch-ua-platform": '"macOS"',
  "sec-ch-ua-platform-version": '"26.5.0"',
  "sec-fetch-dest": "empty",
  "sec-fetch-mode": "cors",
  "sec-fetch-site": "same-origin",
  "x-asbd-id": "359341",
  "x-ig-max-touch-points": "0",
  "x-ig-www-claim": "0",
} as const;

export type RepliesAuthor = {
  userId: string;
  username: string;
  fullName?: string;
  isPrivate?: boolean;
  isVerified?: boolean;
};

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
  if (/^\d+$/.test(target)) {
    return { mediaId: target };
  }

  const urlTarget = parseInstagramPostUrl(target);
  if (urlTarget !== undefined) {
    return urlTarget;
  }

  return { mediaId: decodeInstagramShortcode(target) };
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
  const replies: Reply[] = [];
  let minId = input.minId;
  const all = input.all === true;
  const pageSize = input.pageSize ?? (all === true ? 50 : REPLIES_PAGE_SIZE);
  let parentComment: ParentComment | undefined;
  let pageInfo: RepliesPageInfo = {
    hasMoreHeadChildComments: false,
    hasMoreTailChildComments: false,
  };
  const seenRequestKeys = new Set<string>();

  while (all || replies.length < input.limit) {
    const requestKey = getRepliesRequestKey(minId);
    if (seenRequestKeys.has(requestKey)) {
      break;
    }
    seenRequestKeys.add(requestKey);

    const page = await fetchRepliesPage(input, minId, pageSize, fetchImpl);
    replies.push(...page.replies);
    if (parentComment === undefined && page.parentComment !== undefined) {
      parentComment = page.parentComment;
    }
    pageInfo = page.pageInfo;

    if (
      page.pageInfo.hasMoreHeadChildComments &&
      page.pageInfo.nextMinChildCursor !== undefined &&
      page.pageInfo.nextMinChildCursor.length > 0
    ) {
      const nextRequestKey = getRepliesRequestKey(
        page.pageInfo.nextMinChildCursor,
      );
      if (seenRequestKeys.has(nextRequestKey)) {
        break;
      }
      minId = page.pageInfo.nextMinChildCursor;
      continue;
    }
    break;
  }

  return {
    mediaId: input.mediaId,
    commentId: input.commentId,
    replies: all ? replies : replies.slice(0, input.limit),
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
  return {
    accept: "*/*",
    cookie: input.cookieHeader,
    ...REPLIES_BROWSER_HEADERS,
    referer: input.referer ?? INSTAGRAM_HOME_URL,
    "user-agent": input.userAgent ?? REPLIES_USER_AGENT,
    "x-ig-app-id": DEFAULT_IG_APP_ID,
    "x-requested-with": "XMLHttpRequest",
    ...(input.tokens.csrftoken === undefined
      ? {}
      : { "x-csrftoken": input.tokens.csrftoken }),
  };
}

function parseInstagramPostUrl(target: string): RepliesTarget | undefined {
  let url: URL;
  try {
    url = new URL(target);
  } catch {
    return undefined;
  }
  if (
    url.hostname !== "www.instagram.com" &&
    url.hostname !== "instagram.com"
  ) {
    return undefined;
  }
  const match = INSTAGRAM_POST_PATH_PATTERN.exec(url.pathname);
  if (match === null) {
    return undefined;
  }
  const kind = match[1];
  const shortcode = match[2];
  if (kind === undefined || shortcode === undefined) {
    return undefined;
  }
  return {
    mediaId: decodeInstagramShortcode(shortcode),
    referer: `https://www.instagram.com/${kind}/${shortcode}/`,
  };
}

function decodeInstagramShortcode(shortcode: string): string {
  let value = 0n;
  for (const character of shortcode) {
    const digit = INSTAGRAM_SHORTCODE_ALPHABET.indexOf(character);
    if (digit < 0) {
      throw new Error(
        "Replies target must be a media id, post URL, or shortcode.",
      );
    }
    value = value * 64n + BigInt(digit);
  }
  return value.toString();
}

function validateRepliesInputs(input: FetchRepliesInput): void {
  if (input.cookieHeader.length === 0) {
    throw new Error("Replies lookup requires a Cookie header.");
  }
  if (
    input.tokens.sessionid === undefined ||
    input.tokens.sessionid.length === 0
  ) {
    throw new Error("Replies lookup requires cookies containing sessionid.");
  }
  if (!Number.isInteger(input.limit) || input.limit < 1 || input.limit > 100) {
    throw new Error("Replies lookup limit must be an integer from 1 to 100.");
  }
  const pageSize =
    input.pageSize ?? (input.all === true ? 50 : REPLIES_PAGE_SIZE);
  if (!Number.isInteger(pageSize) || pageSize < 1 || pageSize > 100) {
    throw new Error(
      "Replies lookup page size must be an integer from 1 to 100.",
    );
  }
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
  if (!isRecord(value)) {
    return undefined;
  }
  const userId = readIdentifier(value, ["id", "pk", "pk_id", "user_id"]);
  const username = readString(value, "username");
  if (userId === undefined || username === undefined) {
    return undefined;
  }
  const fullName = readString(value, "full_name");
  const isPrivate = readBoolean(value, "is_private");
  const isVerified = readBoolean(value, "is_verified");
  return {
    userId,
    username,
    ...(fullName === undefined ? {} : { fullName }),
    ...(isPrivate === undefined ? {} : { isPrivate }),
    ...(isVerified === undefined ? {} : { isVerified }),
  };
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
  lines.push(...formatWrappedField("reply: ", normalizeText(reply.text)));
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
    ...formatWrappedField("comment: ", normalizeText(parentComment.text)),
  );
  lines.push(`   comment_id: ${parentComment.id}`);
  const metadata = formatParentCommentMetadata(parentComment);
  if (metadata.length > 0) {
    lines.push(`   ${metadata}`);
  }
  return lines.join("\n");
}

function formatRepliesAuthor(author: RepliesAuthor | undefined): string {
  if (author === undefined) {
    return "@unknown";
  }
  const name =
    author.fullName === undefined || author.fullName.length === 0
      ? `@${author.username}`
      : `@${author.username} (${author.fullName})`;
  const markers = [
    author.isPrivate === true ? "[private]" : undefined,
    author.isVerified === true ? "[verified]" : undefined,
  ].filter((marker): marker is string => marker !== undefined);
  return markers.length === 0 ? name : `${name} ${markers.join(" ")}`;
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
  if (value === undefined) {
    return undefined;
  }
  const date = new Date(value * 1000);
  if (Number.isNaN(date.getTime())) {
    return undefined;
  }
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");
  const day = String(date.getUTCDate()).padStart(2, "0");
  const hour = String(date.getUTCHours()).padStart(2, "0");
  const minute = String(date.getUTCMinutes()).padStart(2, "0");
  return `${year}-${month}-${day} ${hour}:${minute} UTC`;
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

function formatShellArg(value: string): string {
  return `'${value.replaceAll("'", "'\\''")}'`;
}

function normalizeText(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}

function formatWrappedField(prefix: string, value: string): string[] {
  const width = REPLIES_WRAP_WIDTH - prefix.length - 3;
  return wrapText(value, width).map((line, index) =>
    index === 0
      ? `   ${prefix}${line}`
      : `   ${" ".repeat(prefix.length)}${line}`,
  );
}

function wrapText(value: string, width: number): string[] {
  const words = value.split(" ");
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    if (current.length === 0) {
      current = word;
      continue;
    }
    if (current.length + 1 + word.length > width) {
      lines.push(current);
      current = word;
      continue;
    }
    current = `${current} ${word}`;
  }
  if (current.length > 0) {
    lines.push(current);
  }
  return lines.length === 0 ? [""] : lines;
}

function readString(
  record: Record<string, unknown>,
  field: string,
): string | undefined {
  const value = record[field];
  return typeof value === "string" && value.length > 0 ? value : undefined;
}

function readNumber(
  record: Record<string, unknown>,
  field: string,
): number | undefined {
  const value = record[field];
  return typeof value === "number" && Number.isFinite(value)
    ? value
    : undefined;
}

function readBoolean(
  record: Record<string, unknown>,
  field: string,
): boolean | undefined {
  const value = record[field];
  return typeof value === "boolean" ? value : undefined;
}

function readIdentifier(
  record: Record<string, unknown>,
  fields: string[],
): string | undefined {
  for (const field of fields) {
    const value = record[field];
    if (typeof value === "string" && value.length > 0) {
      return value;
    }
    if (typeof value === "number" && Number.isFinite(value)) {
      return String(value);
    }
  }
  return undefined;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
