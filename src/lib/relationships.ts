import {
  DEFAULT_IG_APP_ID,
  INSTAGRAM_FRIENDSHIPS_ENDPOINT_BASE,
  INSTAGRAM_HOME_URL,
} from "./constants.js";
import type { InstagramTokens } from "./graphql/tokens.js";
import {
  PRIVATE_WEB_BROWSER_HEADERS,
  buildPrivateWebHeaders,
  requestPrivateWebJson,
  selectPrivateWebFetch,
} from "./privateWebRuntime.js";

const RELATIONSHIP_USER_AGENT =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/148.0.0.0 Safari/537.36";

const RELATIONSHIP_PAGE_SIZE = 12;
const RELATIONSHIP_DETAILS_UNAVAILABLE_MESSAGE =
  "details unavailable: profile may be private, blocked, or inaccessible.";

export type RelationshipKind = "following" | "followers";

export type RelationshipUser = {
  userId: string;
  username: string;
  fullName?: string;
  isPrivate?: boolean;
  isVerified?: boolean;
};

export type RelationshipList = {
  kind: RelationshipKind;
  userId: string;
  totalCount?: number;
  users: RelationshipUser[];
};

export type RelationshipInaccessible = {
  access: "inaccessible";
  kind: RelationshipKind;
  target: {
    userId?: string;
    username: string;
    followersCount?: number;
    followingCount?: number;
  };
};

export type RelationshipResult = RelationshipList | RelationshipInaccessible;

export type FetchRelationshipsInput = {
  kind: RelationshipKind;
  userId: string;
  limit: number;
  cookieHeader: string;
  tokens: InstagramTokens;
  userAgent?: string;
  fetchImpl?: typeof fetch;
};

type RelationshipPage = {
  users: RelationshipUser[];
  nextMaxId?: string;
};

export async function fetchRelationships(
  input: FetchRelationshipsInput,
): Promise<RelationshipList> {
  validateRelationshipInputs(input);

  const fetchImpl = selectPrivateWebFetch(input);
  const users: RelationshipUser[] = [];
  let maxId: string | undefined;

  while (users.length < input.limit) {
    const page = await fetchRelationshipPage(
      input,
      RELATIONSHIP_PAGE_SIZE,
      maxId,
      fetchImpl,
    );
    users.push(...page.users);

    if (page.nextMaxId === undefined || page.nextMaxId.length === 0) {
      break;
    }
    maxId = page.nextMaxId;
  }

  return {
    kind: input.kind,
    userId: input.userId,
    users: users.slice(0, input.limit),
  };
}

export function formatRelationships(result: RelationshipResult): string {
  if ("access" in result) {
    const lines = [
      result.target.userId === undefined
        ? `${result.kind} for @${result.target.username}`
        : `${result.kind} for user_id: ${result.target.userId}`,
    ];

    const unavailableCount = readInaccessibleRelationshipCount(result);
    if (unavailableCount !== undefined) {
      lines.push(`count: ${unavailableCount}`);
    }
    lines.push(RELATIONSHIP_DETAILS_UNAVAILABLE_MESSAGE);

    return lines.join("\n");
  }

  const lines = [`${result.kind} for user_id: ${result.userId}`];
  if (result.totalCount === undefined) {
    lines.push(`count: ${result.users.length}`);
  } else {
    lines.push(
      `total: ${result.totalCount}`,
      `retrieved: ${result.users.length}`,
    );
  }

  if (result.users.length === 0) {
    return [...lines, `No ${result.kind} found.`].join("\n");
  }

  return [
    ...lines,
    ...result.users.map((user, index) => formatRelationshipUser(user, index)),
  ].join("\n");
}

function readInaccessibleRelationshipCount(
  result: RelationshipInaccessible,
): number | undefined {
  return result.kind === "following"
    ? result.target.followingCount
    : result.target.followersCount;
}

function validateRelationshipInputs(input: FetchRelationshipsInput): void {
  if (input.cookieHeader.length === 0) {
    throw new Error("Relationship lookup requires a Cookie header.");
  }
  if (
    input.tokens.sessionid === undefined ||
    input.tokens.sessionid.length === 0
  ) {
    throw new Error(
      "Relationship lookup requires cookies containing sessionid.",
    );
  }
  if (!Number.isInteger(input.limit) || input.limit < 1 || input.limit > 100) {
    throw new Error(
      "Relationship lookup limit must be an integer from 1 to 100.",
    );
  }
}

async function fetchRelationshipPage(
  input: FetchRelationshipsInput,
  count: number,
  maxId: string | undefined,
  fetchImpl: typeof fetch,
): Promise<RelationshipPage> {
  return parseRelationshipPage(
    await requestPrivateWebJson({
      endpoint: buildRelationshipUrl(input, count, maxId),
      method: "GET",
      headers: buildRelationshipHeaders(input),
      fetchImpl,
      failureMessage: "Instagram relationship GET",
    }),
  );
}

function buildRelationshipUrl(
  input: FetchRelationshipsInput,
  count: number,
  maxId: string | undefined,
): string {
  const url = new URL(
    `${INSTAGRAM_FRIENDSHIPS_ENDPOINT_BASE}/${encodeURIComponent(input.userId)}/${input.kind}/`,
  );
  url.searchParams.set("count", String(count));
  if (maxId !== undefined) {
    url.searchParams.set("max_id", maxId);
  }
  if (input.kind === "followers") {
    url.searchParams.set("search_surface", "follow_list_page");
  }
  return url.toString();
}

function buildRelationshipHeaders(
  input: FetchRelationshipsInput,
): Record<string, string> {
  return buildPrivateWebHeaders({
    accept: "*/*",
    cookieHeader: input.cookieHeader,
    tokens: input.tokens,
    browserHeaders: PRIVATE_WEB_BROWSER_HEADERS,
    referer: INSTAGRAM_HOME_URL,
    userAgent: input.userAgent ?? RELATIONSHIP_USER_AGENT,
    appId: DEFAULT_IG_APP_ID,
    requestedWith: true,
  });
}

function parseRelationshipPage(body: unknown): RelationshipPage {
  if (!isRecord(body)) {
    return { users: [] };
  }

  const rawUsers = Array.isArray(body.users) ? body.users : [];
  const users = rawUsers.flatMap((rawUser) => {
    const user = parseRelationshipUser(rawUser);
    return user === undefined ? [] : [user];
  });
  const nextMaxId = readString(body, "next_max_id");

  return {
    users,
    ...(nextMaxId === undefined ? {} : { nextMaxId }),
  };
}

function parseRelationshipUser(value: unknown): RelationshipUser | undefined {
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

function formatRelationshipUser(user: RelationshipUser, index: number): string {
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

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
