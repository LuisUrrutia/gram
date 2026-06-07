import {
  DEFAULT_IG_APP_ID,
  INSTAGRAM_HOME_URL,
  INSTAGRAM_MEDIA_ENDPOINT_BASE,
} from "./constants.js";
import type { InstagramTokens } from "./graphql/tokens.js";

const COMMENTS_USER_AGENT =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/148.0.0.0 Safari/537.36";
const COMMENTS_PAGE_SIZE = 12;
const COMMENTS_CARD_SEPARATOR = "----------------------------------------";
const COMMENTS_WRAP_WIDTH = 88;
const INSTAGRAM_SHORTCODE_ALPHABET =
  "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
const INSTAGRAM_POST_PATH_PATTERN = /^\/(p|reel|tv)\/([^/?#]+)\/?$/;

const COMMENTS_BROWSER_HEADERS = {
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

export type CommentsAuthor = {
  userId: string;
  username: string;
  fullName?: string;
  isPrivate?: boolean;
  isVerified?: boolean;
};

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
  if (/^\d+$/.test(target)) {
    return { mediaId: target };
  }

  const urlTarget = parseInstagramPostUrl(target);
  if (urlTarget !== undefined) {
    return urlTarget;
  }

  return { mediaId: decodeInstagramShortcode(target) };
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
  const comments: Comment[] = [];
  let minId = input.minId;
  let maxId = input.maxId;
  const all = input.all === true;
  let caption: CommentsCaption | undefined;
  let pageInfo: CommentsPageInfo = {
    hasMoreComments: false,
    hasMoreHeadloadComments: false,
  };
  const seenRequestKeys = new Set<string>();

  while (all || comments.length < input.limit) {
    const requestKey = getCommentsRequestKey(minId, maxId);
    if (seenRequestKeys.has(requestKey)) {
      break;
    }
    seenRequestKeys.add(requestKey);

    const page = await fetchCommentsPage(input, minId, maxId, fetchImpl);
    comments.push(...page.comments);
    if (caption === undefined && page.caption !== undefined) {
      caption = page.caption;
    }
    pageInfo = page.pageInfo;

    if (
      page.pageInfo.hasMoreHeadloadComments &&
      page.pageInfo.nextMinId !== undefined &&
      page.pageInfo.nextMinId.length > 0
    ) {
      const nextRequestKey = getCommentsRequestKey(
        page.pageInfo.nextMinId,
        undefined,
      );
      if (seenRequestKeys.has(nextRequestKey)) {
        break;
      }
      minId = page.pageInfo.nextMinId;
      maxId = undefined;
      continue;
    }
    if (
      page.pageInfo.hasMoreComments &&
      page.pageInfo.nextMaxId !== undefined &&
      page.pageInfo.nextMaxId.length > 0
    ) {
      const nextRequestKey = getCommentsRequestKey(
        undefined,
        page.pageInfo.nextMaxId,
      );
      if (seenRequestKeys.has(nextRequestKey)) {
        break;
      }
      maxId = page.pageInfo.nextMaxId;
      minId = undefined;
      continue;
    }
    break;
  }

  return {
    mediaId: input.mediaId,
    comments: all ? comments : comments.slice(0, input.limit),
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
  return {
    accept: "*/*",
    cookie: input.cookieHeader,
    ...COMMENTS_BROWSER_HEADERS,
    referer: input.referer ?? INSTAGRAM_HOME_URL,
    "user-agent": input.userAgent ?? COMMENTS_USER_AGENT,
    "x-ig-app-id": DEFAULT_IG_APP_ID,
    "x-requested-with": "XMLHttpRequest",
    ...(input.tokens.csrftoken === undefined
      ? {}
      : { "x-csrftoken": input.tokens.csrftoken }),
  };
}

function parseInstagramPostUrl(target: string): CommentsTarget | undefined {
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
        "Comments target must be a media id, post URL, or shortcode.",
      );
    }
    value = value * 64n + BigInt(digit);
  }
  return value.toString();
}

function validateCommentsInputs(input: FetchCommentsInput): void {
  if (input.cookieHeader.length === 0) {
    throw new Error("Comments lookup requires a Cookie header.");
  }
  if (
    input.tokens.sessionid === undefined ||
    input.tokens.sessionid.length === 0
  ) {
    throw new Error("Comments lookup requires cookies containing sessionid.");
  }
  if (!Number.isInteger(input.limit) || input.limit < 1 || input.limit > 100) {
    throw new Error("Comments lookup limit must be an integer from 1 to 100.");
  }
  const pageSize =
    input.pageSize ?? (input.all === true ? 50 : COMMENTS_PAGE_SIZE);
  if (!Number.isInteger(pageSize) || pageSize < 1 || pageSize > 100) {
    throw new Error(
      "Comments lookup page size must be an integer from 1 to 100.",
    );
  }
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
  lines.push(...formatWrappedField("comment: ", normalizeText(comment.text)));
  lines.push(`   comment_id: ${comment.id}`);
  const metadata = formatCommentMetadata(comment);
  if (metadata.length > 0) {
    lines.push(`   ${metadata}`);
  }
  return lines.join("\n");
}

function formatCommentsAuthor(author: CommentsAuthor | undefined): string {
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

function getCommentsRequestKey(
  minId: string | undefined,
  maxId: string | undefined,
): string {
  if (minId !== undefined) {
    return `min:${minId}`;
  }
  if (maxId !== undefined) {
    return `max:${maxId}`;
  }
  return "root";
}

function formatShellArg(value: string): string {
  return `'${value.replaceAll("'", "'\\''")}'`;
}

function normalizeText(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}

function formatWrappedField(prefix: string, value: string): string[] {
  const width = COMMENTS_WRAP_WIDTH - prefix.length - 3;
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
