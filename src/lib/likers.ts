import {
  DEFAULT_IG_APP_ID,
  INSTAGRAM_GRAPHQL_ENDPOINT,
  INSTAGRAM_HOME_URL,
} from "./constants.js";
import type { InstagramTokens } from "./graphql/tokens.js";

const POST_LIKERS_USER_AGENT =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/148.0.0.0 Safari/537.36";

const POST_LIKERS_BROWSER_HEADERS = {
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

const INSTAGRAM_SHORTCODE_ALPHABET =
  "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
const INSTAGRAM_SHORTCODE_LENGTH = 11;
const SHORTCODE_PATTERN = /^[A-Za-z0-9_-]{1,11}$/;
const SHORTCODE_ALPHABET_PATTERN = /^[A-Za-z0-9_-]+$/;
const MEDIA_PK_PATTERN = /^\d+$/;
const SUPPORTED_POST_PATHS = new Set(["p", "reel", "tv"]);
const POST_LIKERS_DOC_ID = "24452425501069647";

export type PostLiker = {
  userId: string;
  username: string;
  fullName?: string;
  isPrivate?: boolean;
  isVerified?: boolean;
};

export type PostLikersResult = {
  mediaId: string;
  totalCount?: number;
  pageInfo?: PostLikersPageInfo;
  users: PostLiker[];
};

export type PostLikersPageInfo = {
  hasNextPage: boolean;
  endCursor?: string;
};

export type InstagramPostReference = {
  shortcode: string;
  mediaId: string;
};

export type FetchPostLikersInput = {
  mediaId: string;
  shortcode: string;
  limit: number;
  after?: string;
  cookieHeader: string;
  tokens: InstagramTokens;
  userAgent?: string;
  fetchImpl?: typeof fetch;
};

export function resolveInstagramPostMediaId(input: string): string {
  return resolveInstagramPostReference(input).mediaId;
}

export function resolveInstagramPostReference(
  input: string,
): InstagramPostReference {
  const shortcode = parseInstagramPostShortcode(input);
  let mediaId = 0n;
  for (const character of shortcode) {
    mediaId =
      mediaId * 64n + BigInt(INSTAGRAM_SHORTCODE_ALPHABET.indexOf(character));
  }
  return { shortcode, mediaId: mediaId.toString() };
}

export async function fetchPostLikers(
  input: FetchPostLikersInput,
): Promise<PostLikersResult> {
  return fetchPostLikersFromDocId(input, input.limit);
}

async function readPostLikersJson(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    throw new Error(
      "Instagram likers GraphQL response was not valid JSON. Instagram may have returned an HTML login, checkpoint, or rate-limit page.",
    );
  }
}

export async function fetchAllPostLikers(
  input: FetchPostLikersInput,
): Promise<PostLikersResult> {
  return fetchPostLikersFromDocId(input, undefined);
}

async function fetchPostLikersFromDocId(
  input: FetchPostLikersInput,
  limit: number | undefined,
): Promise<PostLikersResult> {
  validatePostLikersInputs(input);

  const fetchImpl = input.fetchImpl ?? fetch;
  const response = await fetchImpl(INSTAGRAM_GRAPHQL_ENDPOINT, {
    method: "POST",
    headers: buildPostLikersHeaders(input),
    body: buildPostLikersBody(input),
  });

  if (!response.ok) {
    throw new Error(
      `Instagram likers GraphQL request failed with HTTP ${response.status}.`,
    );
  }

  return parsePostLikersResult(
    input.mediaId,
    limit,
    await readPostLikersJson(response),
  );
}

export function formatPostLikers(result: PostLikersResult): string {
  const lines: string[] = [];
  if (result.totalCount === undefined) {
    lines.push(`count: ${result.users.length}`);
  } else {
    lines.push(
      `total: ${result.totalCount}`,
      `retrieved: ${result.users.length}`,
    );
  }

  if (result.users.length === 0) {
    return [
      ...lines,
      "No post likers found.",
      ...formatPostLikersNextPageHint(result.pageInfo),
    ].join("\n");
  }

  return [
    ...lines,
    ...result.users.map((user, index) => formatPostLiker(user, index)),
    ...formatPostLikersNextPageHint(result.pageInfo),
  ].join("\n");
}

function validatePostLikersInputs(input: FetchPostLikersInput): void {
  if (input.cookieHeader.length === 0) {
    throw new Error("Likers requires a Cookie header.");
  }
  if (
    input.tokens.sessionid === undefined ||
    input.tokens.sessionid.length === 0
  ) {
    throw new Error("Likers requires cookies containing sessionid.");
  }
  if (!MEDIA_PK_PATTERN.test(input.mediaId)) {
    throw new Error("Media PK must be a numeric Instagram media PK.");
  }
  if (input.after !== undefined) {
    throw new Error(
      "Instagram likers cursor pagination is not supported by the current doc_id transport.",
    );
  }
  if (!SHORTCODE_PATTERN.test(input.shortcode)) {
    throw new Error(
      "Instagram post reference must use a canonical post URL or shortcode.",
    );
  }
  if (!Number.isInteger(input.limit) || input.limit < 1 || input.limit > 100) {
    throw new Error("Likers limit must be an integer from 1 to 100.");
  }
}

function buildPostLikersBody(input: FetchPostLikersInput): URLSearchParams {
  const body = new URLSearchParams({
    doc_id: POST_LIKERS_DOC_ID,
    variables: JSON.stringify({ id: input.mediaId }),
  });
  if (input.tokens.lsd !== undefined) {
    body.set("lsd", input.tokens.lsd);
  }
  if (input.tokens.fbDtsg !== undefined) {
    body.set("fb_dtsg", input.tokens.fbDtsg);
  }
  if (input.tokens.jazoest !== undefined) {
    body.set("jazoest", input.tokens.jazoest);
  }
  return body;
}

function parseInstagramPostShortcode(input: string): string {
  if (input.length === 0) {
    throw new Error("Instagram post reference cannot be empty.");
  }
  if (input !== input.trim()) {
    throw new Error(
      "Instagram post reference must not include surrounding whitespace.",
    );
  }

  if (looksLikeUrl(input) || input.startsWith("/")) {
    return parseInstagramPostUrl(input);
  }

  if (input.includes("/")) {
    throw new Error(
      "Instagram post reference must be a supported post URL or bare shortcode.",
    );
  }
  if (SHORTCODE_ALPHABET_PATTERN.test(input) && input.length > 11) {
    throw new Error(
      "Instagram post reference must use a canonical post URL or shortcode.",
    );
  }
  if (!SHORTCODE_PATTERN.test(input)) {
    throw new Error(
      "Instagram shortcode must contain only letters, numbers, underscores, or hyphens.",
    );
  }
  return input;
}

function looksLikeUrl(input: string): boolean {
  return /^[A-Za-z][A-Za-z\d+.-]*:/.test(input);
}

function parseInstagramPostUrl(input: string): string {
  let url: URL;
  try {
    url = input.startsWith("/")
      ? new URL(input, INSTAGRAM_HOME_URL)
      : new URL(input);
  } catch {
    throw new Error(
      "Instagram post reference must be a supported post URL or bare shortcode.",
    );
  }

  if (url.protocol !== "https:" && url.protocol !== "http:") {
    throw new Error("Instagram post URL must use http or https.");
  }
  if (
    url.hostname !== "www.instagram.com" &&
    url.hostname !== "instagram.com"
  ) {
    throw new Error("Instagram post URL host must be instagram.com.");
  }

  const [kind, shortcode, ...extraSegments] = url.pathname
    .split("/")
    .filter((segment) => segment.length > 0);
  if (kind === undefined || !SUPPORTED_POST_PATHS.has(kind)) {
    throw new Error(
      "Instagram post URL path must start with /p/, /reel/, or /tv/.",
    );
  }
  if (shortcode === undefined) {
    throw new Error("Instagram post URL is missing a shortcode.");
  }
  if (extraSegments.length > 0) {
    throw new Error(
      "Instagram post URL must contain a single shortcode path segment.",
    );
  }
  if (SHORTCODE_ALPHABET_PATTERN.test(shortcode) && shortcode.length > 11) {
    return shortcode.slice(0, INSTAGRAM_SHORTCODE_LENGTH);
  }
  if (!SHORTCODE_PATTERN.test(shortcode)) {
    throw new Error(
      "Instagram shortcode must contain only letters, numbers, underscores, or hyphens.",
    );
  }
  return shortcode;
}

function buildPostLikersHeaders(
  input: FetchPostLikersInput,
): Record<string, string> {
  return {
    accept: "*/*",
    "content-type": "application/x-www-form-urlencoded",
    cookie: input.cookieHeader,
    ...POST_LIKERS_BROWSER_HEADERS,
    origin: "https://www.instagram.com",
    referer: INSTAGRAM_HOME_URL,
    "user-agent": input.userAgent ?? POST_LIKERS_USER_AGENT,
    "x-ig-app-id": DEFAULT_IG_APP_ID,
    "x-requested-with": "XMLHttpRequest",
    ...(input.tokens.csrftoken === undefined
      ? {}
      : { "x-csrftoken": input.tokens.csrftoken }),
    ...(input.tokens.lsd === undefined ? {} : { "x-fb-lsd": input.tokens.lsd }),
  };
}

function parsePostLikersResult(
  mediaId: string,
  limit: number | undefined,
  body: unknown,
): PostLikersResult {
  if (!isRecord(body)) {
    throw new Error(
      "Instagram likers GraphQL response did not include expected likers data.",
    );
  }

  const likers = readXdtLikers(body);
  if (likers === undefined) {
    throw new Error(
      "Instagram likers GraphQL response did not include expected likers data.",
    );
  }
  if (!Array.isArray(likers.users)) {
    throw new Error(
      "Instagram likers GraphQL response did not include expected likers data.",
    );
  }

  const rawUsers = likers.users;
  const users = rawUsers.flatMap((rawUser) => {
    const user = parsePostLiker(rawUser);
    return user === undefined ? [] : [user];
  });
  const totalCount = readSafeCount(likers, "count");

  return {
    mediaId,
    ...(totalCount === undefined ? {} : { totalCount }),
    users: limit === undefined ? users : users.slice(0, limit),
  };
}

function readXdtLikers(
  body: Record<string, unknown>,
): Record<string, unknown> | undefined {
  const data = body.data;
  if (!isRecord(data)) {
    return undefined;
  }
  const likers = data.xdt_api__v1__likes__media_id__likers;
  return isRecord(likers) ? likers : undefined;
}

function parsePostLiker(value: unknown): PostLiker | undefined {
  if (!isRecord(value)) {
    return undefined;
  }

  const userId = readIdentifier(value, ["pk", "pk_id", "id", "user_id"]);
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

function formatPostLiker(user: PostLiker, index: number): string {
  const name =
    user.fullName === undefined || user.fullName.length === 0
      ? `@${user.username}`
      : `@${user.username} (${user.fullName})`;
  const markers = [
    user.isPrivate === true ? "[private]" : undefined,
    user.isVerified === true ? "[verified]" : undefined,
  ].filter((marker): marker is string => marker !== undefined);
  const markerSuffix = markers.length === 0 ? "" : ` ${markers.join(" ")}`;

  return `${index + 1}. ${name} user_id: ${user.userId}${markerSuffix}`;
}

function formatPostLikersNextPageHint(
  pageInfo: PostLikersPageInfo | undefined,
): string[] {
  if (pageInfo?.hasNextPage !== true || pageInfo.endCursor === undefined) {
    return [];
  }
  return [
    "",
    "To get more likers, run:",
    `  gram likers <post> --after ${formatShellArg(pageInfo.endCursor)}`,
  ];
}

function formatShellArg(value: string): string {
  return `'${value.replaceAll("'", "'\\''")}'`;
}

function readString(
  record: Record<string, unknown>,
  field: string,
): string | undefined {
  const value = record[field];
  return typeof value === "string" && value.length > 0 ? value : undefined;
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

function readSafeCount(
  record: Record<string, unknown>,
  field: string,
): number | undefined {
  const value = record[field];
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0
    ? value
    : undefined;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
