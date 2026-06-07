import { DEFAULT_IG_APP_ID, INSTAGRAM_HOME_URL } from "./constants.js";
import type { InstagramTokens } from "./graphql/tokens.js";
import {
  buildPrivateWebHeaders,
  requestPrivateWebJson,
} from "./privateWebRuntime.js";

const INSTAGRAM_WEB_PROFILE_INFO_ENDPOINT =
  "https://www.instagram.com/api/v1/users/web_profile_info/";
const INSTAGRAM_USER_RESOLUTION_USER_AGENT =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/148.0.0.0 Safari/537.36";

export type FetchUserIdByUsernameInput = {
  username: string;
  cookieHeader: string;
  tokens: InstagramTokens;
  userAgent?: string;
  fetchImpl?: typeof fetch;
};

export type FetchUserIdByUsernameResult =
  | InstagramProfileSummary
  | InstagramAccessLimitedProfile;

export type InstagramProfileSummary = {
  userId: string;
  username?: string;
  isPrivate?: boolean;
  followersCount?: number;
  followingCount?: number;
};

export type InstagramAccessLimitedProfile = {
  kind: "access-limited";
  username: string;
};

export async function fetchUserIdByUsername(
  input: FetchUserIdByUsernameInput,
): Promise<FetchUserIdByUsernameResult> {
  const username = input.username.trim();
  if (username.length === 0) {
    throw new Error("Instagram username cannot be empty.");
  }

  const profile = parseProfileResolution(
    await requestPrivateWebJson({
      endpoint: buildUserResolutionUrl(username),
      method: "GET",
      headers: buildUserResolutionHeaders(input),
      ...(input.fetchImpl === undefined ? {} : { fetchImpl: input.fetchImpl }),
      failureMessage: "Instagram username resolution GET",
      httpErrorMessage: (status) =>
        `Could not resolve Instagram username: ${username} (HTTP ${status}).`,
    }),
  );
  if (profile === undefined) {
    throw new Error(
      `Could not resolve Instagram username: ${username}. This profile has blocked the account querying this data.`,
    );
  }
  return profile;
}

function buildUserResolutionUrl(username: string): string {
  const url = new URL(INSTAGRAM_WEB_PROFILE_INFO_ENDPOINT);
  url.searchParams.set("username", username);
  return url.toString();
}

function buildUserResolutionHeaders(
  input: FetchUserIdByUsernameInput,
): Record<string, string> {
  return buildPrivateWebHeaders({
    accept: "*/*",
    cookieHeader: input.cookieHeader,
    tokens: input.tokens,
    referer: INSTAGRAM_HOME_URL,
    userAgent: input.userAgent ?? INSTAGRAM_USER_RESOLUTION_USER_AGENT,
    appId: DEFAULT_IG_APP_ID,
    requestedWith: true,
  });
}

function parseProfileResolution(
  body: unknown,
): FetchUserIdByUsernameResult | undefined {
  if (!isRecord(body)) {
    return undefined;
  }
  const data = body.data;
  if (!isRecord(data)) {
    return undefined;
  }
  const user = data.user;
  if (!isRecord(user)) {
    return undefined;
  }

  const userId = readIdentifier(user, ["id", "pk", "pk_id", "user_id"]);
  const username = readString(user, "username");
  const isPrivate = readBoolean(user, "is_private");
  const followersCount = readNestedCount(user, "edge_followed_by");
  const followingCount = readNestedCount(user, "edge_follow");

  if (userId !== undefined) {
    return {
      userId,
      ...(username === undefined ? {} : { username }),
      ...(isPrivate === undefined ? {} : { isPrivate }),
      ...(followersCount === undefined ? {} : { followersCount }),
      ...(followingCount === undefined ? {} : { followingCount }),
    };
  }

  if (
    username !== undefined &&
    hasAccessLimitedProfileSignal(isPrivate, followersCount, followingCount)
  ) {
    return {
      kind: "access-limited",
      username,
    };
  }

  return undefined;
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

function readNestedCount(
  record: Record<string, unknown>,
  field: string,
): number | undefined {
  const nested = record[field];
  if (!isRecord(nested)) {
    return undefined;
  }
  const count = nested.count;
  return typeof count === "number" && Number.isFinite(count)
    ? count
    : undefined;
}

function hasAccessLimitedProfileSignal(
  isPrivate: boolean | undefined,
  followersCount: number | undefined,
  followingCount: number | undefined,
): boolean {
  return (
    isPrivate !== undefined ||
    followersCount !== undefined ||
    followingCount !== undefined
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
