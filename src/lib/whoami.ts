import {
  DEFAULT_IG_APP_ID,
  INSTAGRAM_CURRENT_USER_ENDPOINT,
  INSTAGRAM_HOME_URL,
  INSTAGRAM_USER_INFO_ENDPOINT_BASE,
} from "./constants.js";
import type { InstagramTokens } from "./graphql/tokens.js";

const WHOAMI_USER_AGENT =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/148.0.0.0 Safari/537.36";

const WHOAMI_BROWSER_HEADERS = {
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

export type WhoamiResult = {
  username: string;
  fullName?: string;
  userId: string;
  engine: "web";
  credentials: string;
};

export type FetchWhoamiInput = {
  cookieHeader: string;
  tokens: InstagramTokens;
  credentials: string;
  userAgent?: string;
  fetchImpl?: typeof fetch;
};

type InstagramAccount = {
  username: string;
  fullName?: string;
  userId: string;
};

type AccountLookupResult =
  | { account: InstagramAccount }
  | { reason: string };

export async function fetchWhoami(
  input: FetchWhoamiInput,
): Promise<WhoamiResult> {
  validateWhoamiInputs(input);

  const fetchImpl = input.fetchImpl ?? fetch;
  const reasons: string[] = [];

  const primary = await fetchAccountFromUrl(
    INSTAGRAM_CURRENT_USER_ENDPOINT,
    input,
    fetchImpl,
    "current-user",
  );
  if ("account" in primary) {
    return toWhoamiResult(primary.account, input.credentials);
  }
  reasons.push(primary.reason);

  if (input.tokens.dsUserId !== undefined && input.tokens.dsUserId.length > 0) {
    const fallback = await fetchAccountFromUrl(
      `${INSTAGRAM_USER_INFO_ENDPOINT_BASE}/${encodeURIComponent(input.tokens.dsUserId)}/info/`,
      input,
      fetchImpl,
      "fallback",
    );
    if ("account" in fallback) {
      return toWhoamiResult(fallback.account, input.credentials);
    }
    reasons.push(fallback.reason);
  } else {
    reasons.push("fallback skipped because ds_user_id cookie is missing");
  }

  throw new Error(
    `Failed to determine current Instagram user. Lookup reasons: ${reasons.join(
      "; ",
    )}.`,
  );
}

export function formatWhoami(result: WhoamiResult): string {
  const userLine =
    result.fullName === undefined || result.fullName.length === 0
      ? `user: @${result.username}`
      : `user: @${result.username} (${result.fullName})`;

  return [
    userLine,
    `user_id: ${result.userId}`,
    `engine: ${result.engine}`,
    `credentials: ${result.credentials}`,
  ].join("\n");
}

function validateWhoamiInputs(input: FetchWhoamiInput): void {
  if (input.cookieHeader.length === 0) {
    throw new Error("Whoami requires a Cookie header.");
  }
  if (
    input.tokens.sessionid === undefined ||
    input.tokens.sessionid.length === 0
  ) {
    throw new Error("Whoami requires cookies containing sessionid.");
  }
}

async function fetchAccountFromUrl(
  url: string,
  input: FetchWhoamiInput,
  fetchImpl: typeof fetch,
  label: "current-user" | "fallback",
): Promise<AccountLookupResult> {
  try {
    const response = await fetchImpl(url, {
      method: "GET",
      headers: buildWhoamiHeaders(input),
    });
    if (!response.ok) {
      return { reason: `${label} HTTP ${response.status}` };
    }

    const body: unknown = await response.json();
    const account = parseAccount(body);
    return account === undefined
      ? { reason: `${label} parse/account-shape failure` }
      : { account };
  } catch {
    return { reason: `${label} parse/account-shape failure` };
  }
}

function buildWhoamiHeaders(input: FetchWhoamiInput): Record<string, string> {
  return {
    accept: "*/*",
    ...WHOAMI_BROWSER_HEADERS,
    cookie: input.cookieHeader,
    referer: INSTAGRAM_HOME_URL,
    "user-agent": input.userAgent ?? WHOAMI_USER_AGENT,
    "x-ig-app-id": DEFAULT_IG_APP_ID,
    "x-requested-with": "XMLHttpRequest",
    ...(input.tokens.csrftoken === undefined
      ? {}
      : { "x-csrftoken": input.tokens.csrftoken }),
  };
}

function parseAccount(body: unknown): InstagramAccount | undefined {
  if (!isRecord(body)) {
    return undefined;
  }

  const user = body.user;
  if (!isRecord(user)) {
    return undefined;
  }

  const username = readString(user, "username");
  const userId = readIdentifier(user, ["pk", "pk_id", "id", "user_id"]);
  if (username === undefined || userId === undefined) {
    return undefined;
  }

  const fullName = readString(user, "full_name");
  return {
    username,
    userId,
    ...(fullName === undefined ? {} : { fullName }),
  };
}

function toWhoamiResult(
  account: InstagramAccount,
  credentials: string,
): WhoamiResult {
  return {
    username: account.username,
    userId: account.userId,
    engine: "web",
    credentials,
    ...(account.fullName === undefined ? {} : { fullName: account.fullName }),
  };
}

function readString(
  record: Record<string, unknown>,
  field: string,
): string | undefined {
  const value = record[field];
  return typeof value === "string" && value.length > 0 ? value : undefined;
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
