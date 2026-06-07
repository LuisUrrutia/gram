import { DEFAULT_IG_APP_ID, INSTAGRAM_HOME_URL } from "./constants.js";
import type { InstagramTokens } from "./graphql/tokens.js";

const MEDIA_DISCUSSION_USER_AGENT =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/148.0.0.0 Safari/537.36";
const INSTAGRAM_SHORTCODE_ALPHABET =
  "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
const INSTAGRAM_POST_PATH_PATTERN = /^\/(p|reel|tv)\/([^/?#]+)\/?$/;

const MEDIA_DISCUSSION_BROWSER_HEADERS = {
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

export type MediaDiscussionAuthor = {
  userId: string;
  username: string;
  fullName?: string;
  isPrivate?: boolean;
  isVerified?: boolean;
};

export type MediaDiscussionTarget = {
  mediaId: string;
  referer?: string;
};

export type MediaDiscussionRequestInput = {
  cookieHeader: string;
  tokens: InstagramTokens;
  referer?: string;
  userAgent?: string;
};

export type MediaDiscussionValidationInput = {
  resourceName: "Comments" | "Replies";
  cookieHeader: string;
  tokens: InstagramTokens;
  limit: number;
  pageSize: number;
};

export type MediaDiscussionPageLoopInput<Page, Item, Cursor> = {
  all: boolean;
  limit: number;
  initialCursor: Cursor;
  fetchPage: (cursor: Cursor) => Promise<Page>;
  readItems: (page: Page) => Item[];
  onPage: (page: Page) => void;
  getRequestKey: (cursor: Cursor) => string;
  getNextCursor: (page: Page) => Cursor | undefined;
};

export function buildMediaDiscussionHeaders(
  input: MediaDiscussionRequestInput,
): Record<string, string> {
  return {
    accept: "*/*",
    cookie: input.cookieHeader,
    ...MEDIA_DISCUSSION_BROWSER_HEADERS,
    referer: input.referer ?? INSTAGRAM_HOME_URL,
    "user-agent": input.userAgent ?? MEDIA_DISCUSSION_USER_AGENT,
    "x-ig-app-id": DEFAULT_IG_APP_ID,
    "x-requested-with": "XMLHttpRequest",
    ...(input.tokens.csrftoken === undefined
      ? {}
      : { "x-csrftoken": input.tokens.csrftoken }),
  };
}

export function resolveMediaDiscussionTarget(
  target: string,
  invalidShortcodeMessage: string,
): MediaDiscussionTarget {
  if (/^\d+$/.test(target)) {
    return { mediaId: target };
  }

  const urlTarget = parseInstagramPostUrl(target, invalidShortcodeMessage);
  if (urlTarget !== undefined) {
    return urlTarget;
  }

  return {
    mediaId: decodeInstagramShortcode(target, invalidShortcodeMessage),
  };
}

export function validateMediaDiscussionInputs(
  input: MediaDiscussionValidationInput,
): void {
  if (input.cookieHeader.length === 0) {
    throw new Error(`${input.resourceName} lookup requires a Cookie header.`);
  }
  if (
    input.tokens.sessionid === undefined ||
    input.tokens.sessionid.length === 0
  ) {
    throw new Error(
      `${input.resourceName} lookup requires cookies containing sessionid.`,
    );
  }
  if (!Number.isInteger(input.limit) || input.limit < 1 || input.limit > 100) {
    throw new Error(
      `${input.resourceName} lookup limit must be an integer from 1 to 100.`,
    );
  }
  if (
    !Number.isInteger(input.pageSize) ||
    input.pageSize < 1 ||
    input.pageSize > 100
  ) {
    throw new Error(
      `${input.resourceName} lookup page size must be an integer from 1 to 100.`,
    );
  }
}

export async function fetchMediaDiscussionPages<Page, Item, Cursor>(
  input: MediaDiscussionPageLoopInput<Page, Item, Cursor>,
): Promise<Item[]> {
  const items: Item[] = [];
  let cursor = input.initialCursor;
  const seenRequestKeys = new Set<string>();

  while (input.all || items.length < input.limit) {
    const requestKey = input.getRequestKey(cursor);
    if (seenRequestKeys.has(requestKey)) {
      break;
    }
    seenRequestKeys.add(requestKey);

    const page = await input.fetchPage(cursor);
    items.push(...input.readItems(page));
    input.onPage(page);

    const nextCursor = input.getNextCursor(page);
    if (nextCursor === undefined) {
      break;
    }
    if (seenRequestKeys.has(input.getRequestKey(nextCursor))) {
      break;
    }
    cursor = nextCursor;
  }

  return input.all ? items : items.slice(0, input.limit);
}

export function parseMediaDiscussionAuthor(
  value: unknown,
): MediaDiscussionAuthor | undefined {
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

export function formatMediaDiscussionAuthor(
  author: MediaDiscussionAuthor | undefined,
): string {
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

export function formatMediaDiscussionTimestamp(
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

export function formatShellArg(value: string): string {
  return `'${value.replaceAll("'", "'\\''")}'`;
}

export function normalizeText(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}

export function formatWrappedField(
  prefix: string,
  value: string,
  wrapWidth: number,
): string[] {
  const width = wrapWidth - prefix.length - 3;
  return wrapText(value, width).map((line, index) =>
    index === 0
      ? `   ${prefix}${line}`
      : `   ${" ".repeat(prefix.length)}${line}`,
  );
}

export function readString(
  record: Record<string, unknown>,
  field: string,
): string | undefined {
  const value = record[field];
  return typeof value === "string" && value.length > 0 ? value : undefined;
}

export function readNumber(
  record: Record<string, unknown>,
  field: string,
): number | undefined {
  const value = record[field];
  return typeof value === "number" && Number.isFinite(value)
    ? value
    : undefined;
}

export function readBoolean(
  record: Record<string, unknown>,
  field: string,
): boolean | undefined {
  const value = record[field];
  return typeof value === "boolean" ? value : undefined;
}

export function readIdentifier(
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

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseInstagramPostUrl(
  target: string,
  invalidShortcodeMessage: string,
): MediaDiscussionTarget | undefined {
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
    mediaId: decodeInstagramShortcode(shortcode, invalidShortcodeMessage),
    referer: `https://www.instagram.com/${kind}/${shortcode}/`,
  };
}

function decodeInstagramShortcode(
  shortcode: string,
  invalidShortcodeMessage: string,
): string {
  let value = 0n;
  for (const character of shortcode) {
    const digit = INSTAGRAM_SHORTCODE_ALPHABET.indexOf(character);
    if (digit < 0) {
      throw new Error(invalidShortcodeMessage);
    }
    value = value * 64n + BigInt(digit);
  }
  return value.toString();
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
