import {
  type BlockedListRuntime,
  type ParsedBlockedAccount,
  buildBlockedListActionUrl,
  buildBlockedListBody,
  buildBlockedListHeaders,
  buildBlockedListPageHeaders,
  buildBlockedListReloaderUrl,
  buildBlockedListUrl,
  containsBloksAction,
  extractBlockedListRuntime,
  parseBlockedAccountsResponse,
  parseBlockedBloksActionResponse,
} from "./blockedBloksProtocol.js";
import {
  DEFAULT_IG_APP_ID,
  DEFAULT_USER_AGENT,
  INSTAGRAM_BLOCKED_ACCOUNTS_CONFIRM_UNBLOCK_APP_ID,
  INSTAGRAM_BLOCKED_ACCOUNTS_PAGE_URL,
  INSTAGRAM_BLOCKED_ACCOUNTS_UNBLOCK_APP_ID,
  INSTAGRAM_HOME_URL,
  INSTAGRAM_WEB_FRIENDSHIPS_ENDPOINT_BASE,
} from "./constants.js";
import type { InstagramTokens } from "./graphql/tokens.js";
import {
  buildPrivateWebHeaders,
  requestPrivateWebText,
  selectPrivateWebFetch,
  sendPrivateWebRequest,
} from "./privateWebRuntime.js";
export type BlockedMutationAction = "block" | "unblock";

export type ExecuteBlockedMutationInput = {
  action: BlockedMutationAction;
  userId: string;
  cookieHeader: string;
  tokens: InstagramTokens;
  userAgent?: string;
  fetchImpl?: typeof fetch;
};

export type BlockedAccount = {
  userId: string;
  username: string;
  fullName?: string;
  isPrivate?: boolean;
  isVerified?: boolean;
};

export type BlockedAccountsList = {
  users: BlockedAccount[];
};

export type FetchBlockedAccountsInput = {
  cookieHeader: string;
  tokens: InstagramTokens;
  userAgent?: string;
  fetchImpl?: typeof fetch;
};

type LoadedBlockedAccounts = {
  runtime: BlockedListRuntime;
  requestCounter: number;
  users: ParsedBlockedAccount[];
  listParams?: Record<string, string | number | boolean>;
};

export async function executeBlockedMutation(
  input: ExecuteBlockedMutationInput,
): Promise<void> {
  validateBlockedMutationInput(input);

  const fetchImpl = selectPrivateWebFetch(input);
  if (input.action === "unblock") {
    await executeBlockedUnblockMutation(input, fetchImpl);
    return;
  }

  await sendPrivateWebRequest({
    endpoint: buildBlockedMutationUrl(input),
    method: "POST",
    headers: buildBlockedMutationHeaders(input),
    fetchImpl,
    failureMessage: `Instagram ${input.action} POST`,
  });
}

export async function fetchBlockedAccounts(
  input: FetchBlockedAccountsInput,
): Promise<BlockedAccountsList> {
  validateBlockedListInput(input);

  const fetchImpl = selectPrivateWebFetch(input);
  const loaded = await loadBlockedAccounts(input, fetchImpl);
  return { users: loaded.users.map(toPublicBlockedAccount) };
}

async function loadBlockedAccounts(
  input: FetchBlockedAccountsInput,
  fetchImpl: typeof fetch,
): Promise<LoadedBlockedAccounts> {
  const pageHtml = await requestPrivateWebText({
    endpoint: INSTAGRAM_BLOCKED_ACCOUNTS_PAGE_URL,
    method: "GET",
    headers: buildBlockedListPageHeaders(input),
    fetchImpl,
    failureMessage: "Instagram blocked accounts page GET",
  });
  const runtime = extractBlockedListRuntime(pageHtml);
  let requestCounter = 0;
  const initialPayload = parseBlockedAccountsResponse(
    await requestPrivateWebText({
      endpoint: buildBlockedListUrl(runtime),
      method: "POST",
      headers: buildBlockedListHeaders(input, runtime),
      body: buildBlockedListBody(runtime, String(++requestCounter)),
      fetchImpl,
      failureMessage: "Instagram blocked list POST",
    }),
  );
  const users = new Map<string, ParsedBlockedAccount>();
  addBlockedAccounts(users, initialPayload.users);
  let listParams: Record<string, string | number | boolean> | undefined;

  for (const reloader of initialPayload.reloaders) {
    listParams ??= reloader.params;
    addBlockedAccounts(
      users,
      parseBlockedAccountsResponse(
        await requestPrivateWebText({
          endpoint: buildBlockedListReloaderUrl(runtime, reloader),
          method: "POST",
          headers: buildBlockedListHeaders(input, runtime),
          body: buildBlockedListBody(
            runtime,
            String(++requestCounter),
            reloader.params,
          ),
          fetchImpl,
          failureMessage: "Instagram blocked list reloader POST",
        }),
      ).users,
    );
  }

  return {
    runtime,
    requestCounter,
    users: [...users.values()],
    ...(listParams === undefined ? {} : { listParams }),
  };
}

async function executeBlockedUnblockMutation(
  input: ExecuteBlockedMutationInput,
  fetchImpl: typeof fetch,
): Promise<void> {
  const loaded = await loadBlockedAccounts(input, fetchImpl);
  const account = loaded.users.find((user) => user.userId === input.userId);
  if (account === undefined) {
    throw new Error(
      `Instagram blocked list did not include user_id ${input.userId}.`,
    );
  }

  const params = buildBlockedUnblockActionParams(loaded.listParams, account);
  const confirmBody = parseBlockedBloksActionResponse(
    await requestPrivateWebText({
      endpoint: buildBlockedListActionUrl(
        loaded.runtime,
        INSTAGRAM_BLOCKED_ACCOUNTS_CONFIRM_UNBLOCK_APP_ID,
      ),
      method: "POST",
      headers: buildBlockedListHeaders(input, loaded.runtime),
      body: buildBlockedListBody(
        loaded.runtime,
        String(++loaded.requestCounter),
        params,
      ),
      fetchImpl,
      failureMessage: "Instagram blocked unblock confirmation POST",
    }),
    "unblock confirmation",
  );
  if (
    !containsBloksAction(confirmBody, INSTAGRAM_BLOCKED_ACCOUNTS_UNBLOCK_APP_ID)
  ) {
    throw new Error(
      "Instagram blocked unblock confirmation response did not expose the unblock action.",
    );
  }

  parseBlockedBloksActionResponse(
    await requestPrivateWebText({
      endpoint: buildBlockedListActionUrl(
        loaded.runtime,
        INSTAGRAM_BLOCKED_ACCOUNTS_UNBLOCK_APP_ID,
      ),
      method: "POST",
      headers: buildBlockedListHeaders(input, loaded.runtime),
      body: buildBlockedListBody(
        loaded.runtime,
        String(++loaded.requestCounter),
        params,
      ),
      fetchImpl,
      failureMessage: "Instagram blocked unblock POST",
    }),
    "unblock",
  );
}

function buildBlockedUnblockActionParams(
  listParams: Record<string, string | number | boolean> | undefined,
  account: ParsedBlockedAccount,
): Record<string, string | number | boolean> {
  const containerIdOfList = readStringOrNumberParam(
    listParams,
    "container_id_of_list",
  );
  const containerIdOfRows = readStringOrNumberParam(
    listParams,
    "container_id_of_rows",
  );
  if (containerIdOfList === undefined || containerIdOfRows === undefined) {
    throw new Error(
      "Instagram blocked list did not expose unblock container params.",
    );
  }

  return {
    container_id_of_list: containerIdOfList,
    container_id_of_rows: containerIdOfRows,
    username: account.username,
    user_id: account.userId,
    is_auto_blocked: account.isAutoBlocked ?? false,
  };
}

export function formatBlockedAccounts(result: BlockedAccountsList): string {
  const lines = ["blocked for current user", `count: ${result.users.length}`];
  if (result.users.length === 0) {
    return [...lines, "No blocked accounts found."].join("\n");
  }

  return [
    ...lines,
    ...result.users.map((user, index) => formatBlockedAccount(user, index)),
  ].join("\n");
}

function validateBlockedMutationInput(
  input: ExecuteBlockedMutationInput,
): void {
  if (!/^\d+$/.test(input.userId)) {
    throw new Error("Blocked user id must be numeric.");
  }
  if (input.cookieHeader.trim().length === 0) {
    throw new Error("Blocked user mutation requires a Cookie header.");
  }
  if (
    input.tokens.sessionid === undefined ||
    input.tokens.sessionid.length === 0
  ) {
    throw new Error(
      "Blocked user mutation requires cookies containing sessionid.",
    );
  }
  if (
    input.tokens.csrftoken === undefined ||
    input.tokens.csrftoken.length === 0
  ) {
    throw new Error(
      "Blocked user mutation requires cookies containing csrftoken.",
    );
  }
}

function validateBlockedListInput(input: FetchBlockedAccountsInput): void {
  if (input.cookieHeader.trim().length === 0) {
    throw new Error("Blocked list requires a Cookie header.");
  }
  if (
    input.tokens.sessionid === undefined ||
    input.tokens.sessionid.length === 0
  ) {
    throw new Error("Blocked list requires cookies containing sessionid.");
  }
  if (
    input.tokens.csrftoken === undefined ||
    input.tokens.csrftoken.length === 0
  ) {
    throw new Error("Blocked list requires cookies containing csrftoken.");
  }
}

function buildBlockedMutationUrl(input: ExecuteBlockedMutationInput): string {
  return `${INSTAGRAM_WEB_FRIENDSHIPS_ENDPOINT_BASE}/${input.userId}/${input.action}/`;
}

function buildBlockedMutationHeaders(
  input: ExecuteBlockedMutationInput,
): Record<string, string> {
  return buildPrivateWebHeaders({
    cookieHeader: input.cookieHeader,
    tokens: input.tokens,
    csrf: "empty-if-missing",
    appId: DEFAULT_IG_APP_ID,
    requestedWith: true,
    referer: INSTAGRAM_HOME_URL,
    origin: "https://www.instagram.com",
    userAgent: input.userAgent ?? DEFAULT_USER_AGENT,
  });
}

function addBlockedAccounts(
  users: Map<string, ParsedBlockedAccount>,
  accounts: ParsedBlockedAccount[],
): void {
  for (const account of accounts) {
    users.set(`${account.userId}:${account.username}`, account);
  }
}

function toPublicBlockedAccount(account: ParsedBlockedAccount): BlockedAccount {
  return {
    userId: account.userId,
    username: account.username,
    ...(account.fullName === undefined ? {} : { fullName: account.fullName }),
    ...(account.isPrivate === undefined
      ? {}
      : { isPrivate: account.isPrivate }),
    ...(account.isVerified === undefined
      ? {}
      : { isVerified: account.isVerified }),
  };
}

function formatBlockedAccount(user: BlockedAccount, index: number): string {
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

function readStringOrNumberParam(
  record: Record<string, string | number | boolean> | undefined,
  field: string,
): string | number | undefined {
  const value = record?.[field];
  if (typeof value === "string" && value.length > 0) {
    return value;
  }
  if (typeof value === "number" && Number.isFinite(value)) {
    return value;
  }
  return undefined;
}
