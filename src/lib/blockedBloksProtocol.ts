import {
  buildBootstrapAsyncParams,
  parseBootstrapAsyncParams,
} from "./bootstrap/asyncParams.js";
import {
  DEFAULT_IG_APP_ID,
  DEFAULT_USER_AGENT,
  INSTAGRAM_BLOCKED_ACCOUNTS_APP_ID,
  INSTAGRAM_BLOCKED_ACCOUNTS_PAGE_URL,
  INSTAGRAM_BLOCKED_ACCOUNTS_RELOADER_APP_ID,
  INSTAGRAM_HOME_URL,
  INSTAGRAM_WBLOKS_FETCH_ENDPOINT,
} from "./constants.js";
import {
  extractWebTokensFromHtml,
  type InstagramTokens,
} from "./graphql/tokens.js";
import { buildPrivateWebHeaders } from "./privateWebRuntime.js";

export type BlockedBloksRequestInput = {
  cookieHeader: string;
  tokens: InstagramTokens;
  userAgent?: string;
};

export type BlockedListRuntime = {
  bloksVersionId: string;
  webTokens: Pick<InstagramTokens, "lsd" | "fbDtsg" | "jazoest">;
  asyncParams: Record<string, string>;
};

export type BlockedListReloader = {
  appId: string;
  params: Record<string, string | number | boolean>;
};

export type ParsedBlockedAccount = {
  userId: string;
  username: string;
  fullName?: string;
  isPrivate?: boolean;
  isVerified?: boolean;
  isAutoBlocked?: boolean;
};

export type ParsedBlockedAccountsPayload = {
  users: ParsedBlockedAccount[];
  reloaders: BlockedListReloader[];
};

const BLOCKED_LIST_BROWSER_HEADERS = {
  "accept-language": "en-US,en;q=0.9",
  "sec-fetch-dest": "empty",
  "sec-fetch-mode": "cors",
  "sec-fetch-site": "same-origin",
  "x-asbd-id": "359341",
  "x-ig-max-touch-points": "0",
  "x-ig-www-claim": "0",
} as const;

const BLOKS_ASYNC_ACTION_MARKER = "__bloksAsyncActionWithDataManifest";
const BLOCKED_LIST_BLOKS_USER_ID = "0";

export function buildBlockedListPageHeaders(
  input: BlockedBloksRequestInput,
): Record<string, string> {
  return buildPrivateWebHeaders({
    accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
    cookieHeader: input.cookieHeader,
    tokens: input.tokens,
    csrf: "empty-if-missing",
    referer: INSTAGRAM_HOME_URL,
    userAgent: input.userAgent ?? DEFAULT_USER_AGENT,
  });
}

export function buildBlockedListHeaders(
  input: BlockedBloksRequestInput,
  runtime: BlockedListRuntime,
): Record<string, string> {
  return buildPrivateWebHeaders({
    accept: "*/*",
    cookieHeader: input.cookieHeader,
    tokens: input.tokens,
    contentType: "application/x-www-form-urlencoded;charset=UTF-8",
    browserHeaders: BLOCKED_LIST_BROWSER_HEADERS,
    origin: "https://www.instagram.com",
    referer: INSTAGRAM_BLOCKED_ACCOUNTS_PAGE_URL,
    userAgent: input.userAgent ?? DEFAULT_USER_AGENT,
    csrf: "empty-if-missing",
    fbLsdToken: runtime.webTokens.lsd,
    appId: DEFAULT_IG_APP_ID,
    requestedWith: true,
  });
}

export function buildBlockedListUrl(runtime: BlockedListRuntime): string {
  const url = new URL(INSTAGRAM_WBLOKS_FETCH_ENDPOINT);
  url.searchParams.set("appid", INSTAGRAM_BLOCKED_ACCOUNTS_APP_ID);
  url.searchParams.set("type", "app");
  url.searchParams.set("__bkv", runtime.bloksVersionId);
  return url.toString();
}

export function buildBlockedListReloaderUrl(
  runtime: BlockedListRuntime,
  reloader: BlockedListReloader,
): string {
  return buildBlockedListActionUrl(runtime, reloader.appId);
}

export function buildBlockedListActionUrl(
  runtime: BlockedListRuntime,
  appId: string,
): string {
  const url = new URL(INSTAGRAM_WBLOKS_FETCH_ENDPOINT);
  url.searchParams.set("appid", appId);
  url.searchParams.set("type", "action");
  url.searchParams.set("__bkv", runtime.bloksVersionId);
  return url.toString();
}

export function buildBlockedListBody(
  runtime: BlockedListRuntime,
  requestId: string,
  params: Record<string, string | number | boolean> = {},
): URLSearchParams {
  const body = new URLSearchParams();
  const fields: Record<string, string | undefined> = {
    __d: "www",
    __user: BLOCKED_LIST_BLOKS_USER_ID,
    __a: "1",
    __req: requestId,
    dpr: "2",
    __comet_req: "7",
    ...runtime.asyncParams,
    lsd: runtime.webTokens.lsd,
    fb_dtsg: runtime.webTokens.fbDtsg,
    jazoest: runtime.webTokens.jazoest,
    params: JSON.stringify(params),
  };

  for (const [key, value] of Object.entries(fields)) {
    if (value !== undefined && value.length > 0) {
      body.set(key, value);
    }
  }

  return body;
}

export function extractBlockedListRuntime(html: string): BlockedListRuntime {
  const bloksVersionId = firstMatch(html, [
    /"WebBloksVersioningID"\s*,\s*\[\]\s*,\s*\{\s*"versioningID"\s*:\s*"([^"]+)"/,
    /"WebBloksVersioningID"[^<]+"versioningID"\s*:\s*"([^"]+)"/,
    /"versioningID"\s*:\s*"([^"]+)"/,
    /"__bkv"\s*:\s*"([^"]+)"/,
    /[?&]__bkv=([^&"'<>]+)/,
  ]);

  if (bloksVersionId === undefined) {
    throw new Error(
      "Instagram blocked accounts page did not expose a WebBloks version id.",
    );
  }

  const bootstrapAsyncParams = buildBootstrapAsyncParams(
    parseBootstrapAsyncParams(html),
  );

  return {
    bloksVersionId,
    webTokens: extractWebTokensFromHtml(html),
    asyncParams: compactStringRecord({
      __hs: firstMatch(html, [
        /"__hs"\s*:\s*"([^"]+)"/,
        /"haste_session"\s*:\s*"([^"]+)"/,
      ]),
      __ccg: firstMatch(html, [
        /"__ccg"\s*:\s*"([^"]+)"/,
        /"connectionClass"\s*:\s*"([^"]+)"/,
      ]),
      __rev: firstMatch(html, [
        /"__rev"\s*:\s*"?([^",}\s]+)"?/,
        /"client_revision"\s*:\s*"?([^",}\s]+)"?/,
      ]),
      __hsi: firstMatch(html, [
        /"__hsi"\s*:\s*"?([^",}\s]+)"?/,
        /"hsi"\s*:\s*"?([^",}\s]+)"?/,
      ]),
      __s: firstMatch(html, [/"__s"\s*:\s*"([^"]+)"/]),
      __dyn: bootstrapAsyncParams.__dyn,
      __csr: bootstrapAsyncParams.__csr,
      __spin_r: firstMatch(html, [/"__spin_r"\s*:\s*"?([^",}\s]+)"?/]),
      __spin_b: firstMatch(html, [/"__spin_b"\s*:\s*"([^"]+)"/]),
      __spin_t: firstMatch(html, [/"__spin_t"\s*:\s*"?([^",}\s]+)"?/]),
      __hsdp: bootstrapAsyncParams.__hsdp,
      __hblp: bootstrapAsyncParams.__hblp,
      __sjsp: bootstrapAsyncParams.__sjsp,
      __crn: firstMatch(html, [/"__crn"\s*:\s*"?([^",}\s]+)"?/]),
    }),
  };
}

export function parseBlockedAccountsResponse(
  text: string,
): ParsedBlockedAccountsPayload {
  const jsonText = text.replace(/^\s*for\s*\(\s*;\s*;\s*\)\s*;\s*/, "");
  let body: unknown;
  try {
    body = JSON.parse(jsonText);
  } catch {
    throw new Error("Instagram blocked list response was not valid JSON.");
  }

  if (isInstagramErrorEnvelope(body)) {
    throw new Error("Instagram blocked list response was an error.");
  }

  const users = new Map<string, ParsedBlockedAccount>();
  const reloaders = new Map<string, BlockedListReloader>();
  collectBlockedAccounts(body, users, reloaders);

  return { users: [...users.values()], reloaders: [...reloaders.values()] };
}

export function parseBlockedBloksActionResponse(
  text: string,
  actionName: string,
): unknown {
  const jsonText = text.replace(/^\s*for\s*\(\s*;\s*;\s*\)\s*;\s*/, "");
  let body: unknown;
  try {
    body = JSON.parse(jsonText);
  } catch {
    throw new Error(
      `Instagram blocked ${actionName} response was not valid JSON.`,
    );
  }

  if (isInstagramErrorEnvelope(body)) {
    throw new Error(`Instagram blocked ${actionName} response was an error.`);
  }

  return body;
}

function collectBlockedAccounts(
  value: unknown,
  users: Map<string, ParsedBlockedAccount>,
  reloaders: Map<string, BlockedListReloader>,
): void {
  if (Array.isArray(value)) {
    for (const item of value) {
      collectBlockedAccounts(item, users, reloaders);
    }
    return;
  }

  if (typeof value === "string") {
    if (value.includes("bk.action.")) {
      for (const parsedValue of parseKnownBlockedAccountBloksValues(value)) {
        collectBlockedAccounts(parsedValue, users, reloaders);
      }
      for (const parsedValue of parseKnownBlockedListReloaderBloksValues(
        value,
      )) {
        collectBlockedAccounts(parsedValue, users, reloaders);
      }

      let parsedValues: unknown[];
      try {
        parsedValues = parseBloksScriptValues(value);
      } catch {
        return;
      }
      for (const parsedValue of parsedValues) {
        collectBlockedAccounts(parsedValue, users, reloaders);
      }
    }
    return;
  }

  if (!isRecord(value)) {
    return;
  }

  const account =
    parseBlockedAccount(value) ?? parseBlockedAccountSubtree(value);
  if (account !== undefined) {
    users.set(`${account.userId}:${account.username}`, account);
  }

  const reloader = parseBlockedListReloader(value);
  if (reloader !== undefined) {
    reloaders.set(
      `${reloader.appId}:${JSON.stringify(reloader.params)}`,
      reloader,
    );
  }

  for (const child of Object.values(value)) {
    collectBlockedAccounts(child, users, reloaders);
  }
}

function parseBlockedAccount(
  value: Record<string, unknown>,
): ParsedBlockedAccount | undefined {
  const userId = readIdentifier(value, ["pk", "pk_id", "id", "user_id"]);
  const username = readString(value, "username");
  if (userId === undefined || username === undefined) {
    return undefined;
  }

  const displayName = readFirstString(value, ["full_name", "secondary_text"]);
  const isPrivate = readBoolean(value, "is_private");
  const isVerified = readBoolean(value, "is_verified");
  const isAutoBlocked = readBoolean(value, "is_auto_blocked");

  return {
    userId,
    username,
    ...(displayName === undefined ? {} : { fullName: displayName }),
    ...(isPrivate === undefined ? {} : { isPrivate }),
    ...(isVerified === undefined ? {} : { isVerified }),
    ...(isAutoBlocked === undefined ? {} : { isAutoBlocked }),
  };
}

function parseBlockedAccountSubtree(
  value: Record<string, unknown>,
): ParsedBlockedAccount | undefined {
  const candidate = collectBlockedAccountCandidate(value);
  if (candidate.userId === undefined || candidate.username === undefined) {
    return undefined;
  }

  return {
    userId: candidate.userId,
    username: candidate.username,
    ...(candidate.fullName === undefined
      ? {}
      : { fullName: candidate.fullName }),
    ...(candidate.isPrivate === undefined
      ? {}
      : { isPrivate: candidate.isPrivate }),
    ...(candidate.isVerified === undefined
      ? {}
      : { isVerified: candidate.isVerified }),
    ...(candidate.isAutoBlocked === undefined
      ? {}
      : { isAutoBlocked: candidate.isAutoBlocked }),
  };
}

type BlockedAccountCandidate = {
  userId?: string;
  username?: string;
  fullName?: string;
  isPrivate?: boolean;
  isVerified?: boolean;
  isAutoBlocked?: boolean;
};

function collectBlockedAccountCandidate(
  value: unknown,
): BlockedAccountCandidate {
  const candidate: BlockedAccountCandidate = {};
  collectBlockedAccountCandidateFields(value, candidate);
  return candidate;
}

function collectBlockedAccountCandidateFields(
  value: unknown,
  candidate: BlockedAccountCandidate,
): void {
  if (Array.isArray(value)) {
    for (const item of value) {
      collectBlockedAccountCandidateFields(item, candidate);
    }
    return;
  }

  if (!isRecord(value)) {
    return;
  }

  if (candidate.userId === undefined) {
    const userId = readIdentifier(value, ["pk", "pk_id", "id", "user_id"]);
    if (userId !== undefined) {
      candidate.userId = userId;
    }
  }
  if (candidate.username === undefined) {
    const username = readString(value, "username");
    if (username !== undefined) {
      candidate.username = username;
    }
  }
  if (candidate.fullName === undefined) {
    const fullName = readFirstString(value, ["full_name", "secondary_text"]);
    if (fullName !== undefined) {
      candidate.fullName = fullName;
    }
  }
  if (candidate.isPrivate === undefined) {
    const isPrivate = readBoolean(value, "is_private");
    if (isPrivate !== undefined) {
      candidate.isPrivate = isPrivate;
    }
  }
  if (candidate.isVerified === undefined) {
    const isVerified = readBoolean(value, "is_verified");
    if (isVerified !== undefined) {
      candidate.isVerified = isVerified;
    }
  }
  if (candidate.isAutoBlocked === undefined) {
    const isAutoBlocked = readBoolean(value, "is_auto_blocked");
    if (isAutoBlocked !== undefined) {
      candidate.isAutoBlocked = isAutoBlocked;
    }
  }

  for (const child of Object.values(value)) {
    collectBlockedAccountCandidateFields(child, candidate);
  }
}

function parseBlockedListReloader(
  value: Record<string, unknown>,
): BlockedListReloader | undefined {
  if (value[BLOKS_ASYNC_ACTION_MARKER] !== true) {
    return undefined;
  }

  const appId = readString(value, "appId");
  if (appId !== INSTAGRAM_BLOCKED_ACCOUNTS_RELOADER_APP_ID) {
    return undefined;
  }

  const params = value.params;
  if (!isRecord(params)) {
    return undefined;
  }

  return { appId, params: compactScalarRecord(params) };
}

function isInstagramErrorEnvelope(value: unknown): boolean {
  return (
    isRecord(value) &&
    (value.error !== undefined ||
      value.errorSummary !== undefined ||
      value.errorDescription !== undefined)
  );
}

export function containsBloksAction(value: unknown, appId: string): boolean {
  if (typeof value === "string") {
    return value.includes(appId);
  }
  if (Array.isArray(value)) {
    return value.some((item) => containsBloksAction(item, appId));
  }
  if (!isRecord(value)) {
    return false;
  }
  return Object.values(value).some((item) => containsBloksAction(item, appId));
}

type BloksExpression =
  | string
  | number
  | boolean
  | null
  | { call: string; args: BloksExpression[] };

type BloksToken =
  | { kind: "left" }
  | { kind: "right" }
  | { kind: "comma" }
  | { kind: "string"; value: string }
  | { kind: "number"; value: string }
  | { kind: "identifier"; value: string };

function parseBloksScriptValues(script: string): unknown[] {
  const tokens = tokenizeBloksScript(script);
  const parser = new BloksParser(tokens);
  const expressions = parser.parseAll();
  return expressions.map(evaluateBloksExpression);
}

function parseKnownBlockedAccountBloksValues(script: string): unknown[] {
  const values: unknown[] = [];
  let index = 0;

  while (index < script.length) {
    const mapStart = script.indexOf("(bk.action.map.Make", index);
    if (mapStart === -1) {
      break;
    }

    const expression = readBalancedParenthetical(script, mapStart);
    if (expression === undefined) {
      index = mapStart + 1;
      continue;
    }

    if (
      expression.text.includes('"user_id"') &&
      expression.text.includes('"username"')
    ) {
      try {
        values.push(...parseBloksScriptValues(expression.text));
      } catch {
        values.push(...emptyMalformedBloksSnippetValues());
      }
    }

    index = expression.nextIndex;
  }

  return values;
}

function parseKnownBlockedListReloaderBloksValues(script: string): unknown[] {
  const values: unknown[] = [];
  let index = 0;

  while (index < script.length) {
    const actionStart = script.indexOf(
      "(bk.action.bloks.AsyncActionWithDataManifest",
      index,
    );
    if (actionStart === -1) {
      break;
    }

    const expression = readBalancedParenthetical(script, actionStart);
    if (expression === undefined) {
      index = actionStart + 1;
      continue;
    }

    if (expression.text.includes(INSTAGRAM_BLOCKED_ACCOUNTS_RELOADER_APP_ID)) {
      try {
        values.push(...parseBloksScriptValues(expression.text));
      } catch {
        values.push(...emptyMalformedBloksSnippetValues());
      }
    }

    index = expression.nextIndex;
  }

  return values;
}

function emptyMalformedBloksSnippetValues(): unknown[] {
  return [];
}

function readBalancedParenthetical(
  script: string,
  startIndex: number,
): { text: string; nextIndex: number } | undefined {
  let depth = 0;
  let inString = false;
  let escaped = false;

  for (let index = startIndex; index < script.length; index += 1) {
    const char = script[index];
    if (char === undefined) {
      break;
    }

    if (inString) {
      if (escaped) {
        escaped = false;
        continue;
      }
      if (char === "\\") {
        escaped = true;
        continue;
      }
      if (char === '"') {
        inString = false;
      }
      continue;
    }

    if (char === '"') {
      inString = true;
      continue;
    }
    if (char === "(") {
      depth += 1;
    }
    if (char === ")") {
      depth -= 1;
      if (depth === 0) {
        return {
          text: script.slice(startIndex, index + 1),
          nextIndex: index + 1,
        };
      }
    }
  }

  return undefined;
}

class BloksParser {
  private index = 0;

  constructor(private readonly tokens: BloksToken[]) {}

  parseAll(): BloksExpression[] {
    const expressions: BloksExpression[] = [];
    while (this.index < this.tokens.length) {
      if (this.peek()?.kind === "comma") {
        this.index += 1;
        continue;
      }
      expressions.push(this.parseExpression());
    }
    return expressions;
  }

  private parseExpression(): BloksExpression {
    const token = this.next();
    if (token === undefined) {
      throw new Error("Unexpected end of Bloks script.");
    }
    if (token.kind === "string") {
      return token.value;
    }
    if (token.kind === "number") {
      return Number(token.value);
    }
    if (token.kind === "identifier") {
      if (token.value === "true") {
        return true;
      }
      if (token.value === "false") {
        return false;
      }
      if (token.value === "null") {
        return null;
      }
      return token.value;
    }
    if (token.kind !== "left") {
      throw new Error("Unexpected Bloks token.");
    }

    const callToken = this.next();
    if (callToken?.kind !== "identifier") {
      throw new Error("Expected Bloks call name.");
    }

    const args: BloksExpression[] = [];
    while (this.peek()?.kind !== "right") {
      if (this.peek() === undefined) {
        throw new Error("Unclosed Bloks call.");
      }
      if (this.peek()?.kind === "comma") {
        this.index += 1;
        continue;
      }
      args.push(this.parseExpression());
    }
    this.index += 1;

    return { call: callToken.value, args };
  }

  private peek(): BloksToken | undefined {
    return this.tokens[this.index];
  }

  private next(): BloksToken | undefined {
    const token = this.tokens[this.index];
    this.index += 1;
    return token;
  }
}

function tokenizeBloksScript(script: string): BloksToken[] {
  const tokens: BloksToken[] = [];
  let index = 0;

  while (index < script.length) {
    const char = script[index];
    if (char === undefined) {
      break;
    }
    if (/\s/.test(char)) {
      index += 1;
      continue;
    }
    if (char === "(") {
      tokens.push({ kind: "left" });
      index += 1;
      continue;
    }
    if (char === ")") {
      tokens.push({ kind: "right" });
      index += 1;
      continue;
    }
    if (char === ",") {
      tokens.push({ kind: "comma" });
      index += 1;
      continue;
    }
    if (char === '"') {
      const parsed = readQuotedString(script, index);
      tokens.push({ kind: "string", value: parsed.value });
      index = parsed.nextIndex;
      continue;
    }
    if (char === "-" || /\d/.test(char)) {
      const parsed = readNumberToken(script, index);
      tokens.push({ kind: "number", value: parsed.value });
      index = parsed.nextIndex;
      continue;
    }

    const parsed = readIdentifierToken(script, index);
    tokens.push({ kind: "identifier", value: parsed.value });
    index = parsed.nextIndex;
  }

  return tokens;
}

function readQuotedString(
  script: string,
  startIndex: number,
): { value: string; nextIndex: number } {
  let value = "";
  let index = startIndex + 1;
  while (index < script.length) {
    const char = script[index];
    if (char === undefined) {
      break;
    }
    if (char === "\\") {
      const next = script[index + 1];
      if (next !== undefined) {
        value += next;
        index += 2;
        continue;
      }
    }
    if (char === '"') {
      return { value, nextIndex: index + 1 };
    }
    value += char;
    index += 1;
  }
  return { value, nextIndex: index };
}

function readNumberToken(
  script: string,
  startIndex: number,
): { value: string; nextIndex: number } {
  let index = startIndex;
  while (index < script.length) {
    const char = script[index];
    if (char === undefined || !/[\d.-]/.test(char)) {
      break;
    }
    index += 1;
  }
  return { value: script.slice(startIndex, index), nextIndex: index };
}

function readIdentifierToken(
  script: string,
  startIndex: number,
): { value: string; nextIndex: number } {
  let index = startIndex;
  while (index < script.length) {
    const char = script[index];
    if (char === undefined || /[\s(),]/.test(char)) {
      break;
    }
    index += 1;
  }
  return { value: script.slice(startIndex, index), nextIndex: index };
}

function evaluateBloksExpression(expression: BloksExpression): unknown {
  if (!isBloksCall(expression)) {
    return expression;
  }

  const args = expression.args.map(evaluateBloksExpression);
  if (expression.call === "bk.action.bloks.AsyncActionWithDataManifest") {
    const appId = args[0];
    const params = args[1];
    if (typeof appId === "string" && isRecord(params)) {
      return {
        [BLOKS_ASYNC_ACTION_MARKER]: true,
        appId,
        params,
      };
    }
  }
  if (expression.call.endsWith(".Const")) {
    return args[0];
  }
  if (expression.call === "bk.action.array.Make") {
    return args;
  }
  if (expression.call === "bk.action.map.Make") {
    return evaluateBloksMap(args);
  }
  return args;
}

function evaluateBloksMap(args: unknown[]): unknown {
  const keys = args[0];
  const values = args[1];
  if (args.length === 2 && isStringArray(keys) && Array.isArray(values)) {
    return Object.fromEntries(keys.map((key, index) => [key, values[index]]));
  }

  const entries: [string, unknown][] = [];
  for (let index = 0; index < args.length; index += 2) {
    const key = args[index];
    if (typeof key === "string") {
      entries.push([key, args[index + 1]]);
    }
  }

  return entries.length === 0 ? args : Object.fromEntries(entries);
}

function isBloksCall(
  expression: BloksExpression,
): expression is { call: string; args: BloksExpression[] } {
  return (
    typeof expression === "object" &&
    expression !== null &&
    "call" in expression
  );
}

function isStringArray(value: unknown): value is string[] {
  return (
    Array.isArray(value) && value.every((item) => typeof item === "string")
  );
}

function readString(
  record: Record<string, unknown>,
  field: string,
): string | undefined {
  const value = record[field];
  return typeof value === "string" && value.length > 0 ? value : undefined;
}

function readFirstString(
  record: Record<string, unknown>,
  fields: string[],
): string | undefined {
  for (const field of fields) {
    const value = readString(record, field);
    if (value !== undefined) {
      return value;
    }
  }
  return undefined;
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

function compactStringRecord(
  record: Record<string, string | undefined>,
): Record<string, string> {
  return Object.fromEntries(
    Object.entries(record).filter(
      (entry): entry is [string, string] =>
        entry[1] !== undefined && entry[1].length > 0,
    ),
  );
}

function compactScalarRecord(
  record: Record<string, unknown>,
): Record<string, string | number | boolean> {
  return Object.fromEntries(
    Object.entries(record).filter(
      (entry): entry is [string, string | number | boolean] =>
        typeof entry[1] === "string" ||
        typeof entry[1] === "boolean" ||
        (typeof entry[1] === "number" && Number.isFinite(entry[1])),
    ),
  );
}

function firstMatch(html: string, patterns: RegExp[]): string | undefined {
  for (const pattern of patterns) {
    const match = html.match(pattern);
    const value = match?.[1];
    if (value !== undefined && value.length > 0) {
      return value;
    }
  }
  return undefined;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
