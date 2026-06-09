import { requestPrivateWebJson } from "../privateWebRuntime.js";
import {
  buildGraphQlOperationBody,
  CURRENT_NOTE_DOC_ID,
  CURRENT_NOTE_FRIENDLY_NAME,
  encodeGraphQlOperationBody,
  prepareGraphQlOperationRequest,
} from "./operations.js";
import type { InstagramTokens } from "./tokens.js";

const NOTE_QUERY_JSON_PARSE_ERROR_MESSAGE =
  "Instagram Note GraphQL response was not valid JSON. Instagram may have returned an HTML login, checkpoint, or rate-limit page.";

export type CurrentInstagramNote = {
  text: string;
  createdAt?: string;
};

export type FetchCurrentNoteInput = {
  cookieHeader: string;
  tokens: Pick<
    InstagramTokens,
    "sessionid" | "dsUserId" | "csrftoken" | "lsd" | "fbDtsg" | "jazoest"
  >;
  userAgent?: string;
  fetchImpl?: typeof fetch;
};

export type CurrentNoteQueryInput = {
  userId: string;
  tokens?: Pick<InstagramTokens, "lsd" | "fbDtsg" | "jazoest">;
};

export type CurrentNoteQueryBody = {
  fb_api_caller_class: "RelayModern";
  fb_api_req_friendly_name: typeof CURRENT_NOTE_FRIENDLY_NAME;
  doc_id: typeof CURRENT_NOTE_DOC_ID;
  variables: string;
  server_timestamps: "true";
  lsd?: string;
  fb_dtsg?: string;
  jazoest?: string;
};

export async function fetchCurrentNote(
  input: FetchCurrentNoteInput,
): Promise<CurrentInstagramNote | undefined> {
  const userId = validateCurrentNoteInputs(input);
  const prepared = prepareGraphQlOperationRequest({
    operation: { kind: "currentNote", userId, tokens: input.tokens },
    cookieHeader: input.cookieHeader,
    tokens: input.tokens,
    ...(input.userAgent === undefined ? {} : { userAgent: input.userAgent }),
  });

  const body = await requestPrivateWebJson({
    endpoint: prepared.endpoint,
    method: prepared.method,
    headers: prepared.headers,
    body: prepared.body,
    fetchImpl: input.fetchImpl,
    failureMessage: "Instagram Note GraphQL request",
    jsonParseErrorMessage: NOTE_QUERY_JSON_PARSE_ERROR_MESSAGE,
  });

  return parseCurrentNote(body);
}

export function formatCurrentNote(
  note: CurrentInstagramNote | undefined,
): string {
  if (note === undefined) {
    return "No current Instagram Note found.";
  }

  const lines = [`note: ${note.text}`];
  if (note.createdAt !== undefined) {
    lines.push(`created_at: ${note.createdAt}`);
  }
  return lines.join("\n");
}

export function parseCurrentNote(
  body: unknown,
): CurrentInstagramNote | undefined {
  const root = readRecord(body, "data");
  const tray = readRecord(root, "xdt_get_inbox_tray_items");
  const items = readArray(tray, "inbox_tray_items");
  const firstItem = items[0];
  if (!isRecord(firstItem)) {
    return undefined;
  }

  const noteDict = readRecord(firstItem, "note_dict");
  const text = readString(noteDict, "text");
  if (text === undefined || text.length === 0) {
    return undefined;
  }

  const createdAt = readStringOrNumber(noteDict, "created_at");
  return {
    text,
    ...(createdAt === undefined ? {} : { createdAt }),
  };
}

function validateCurrentNoteInputs(input: FetchCurrentNoteInput): string {
  if (input.cookieHeader.length === 0) {
    throw new Error("Note lookup requires a Cookie header.");
  }
  if (
    input.tokens.sessionid === undefined ||
    input.tokens.sessionid.length === 0
  ) {
    throw new Error("Note lookup requires cookies containing sessionid.");
  }
  if (
    input.tokens.dsUserId === undefined ||
    input.tokens.dsUserId.length === 0
  ) {
    throw new Error("Note lookup requires cookies containing ds_user_id.");
  }
  return input.tokens.dsUserId;
}

export function buildCurrentNoteQueryBody(
  input: CurrentNoteQueryInput,
): CurrentNoteQueryBody {
  const body = buildGraphQlOperationBody({
    kind: "currentNote",
    userId: input.userId,
    ...(input.tokens === undefined ? {} : { tokens: input.tokens }),
  });
  return {
    ...body,
    fb_api_req_friendly_name: CURRENT_NOTE_FRIENDLY_NAME,
    doc_id: CURRENT_NOTE_DOC_ID,
    server_timestamps: "true",
  };
}

export function encodeCurrentNoteQueryBody(
  body: CurrentNoteQueryBody,
): URLSearchParams {
  return encodeGraphQlOperationBody(body);
}

function readRecord(
  source: Record<string, unknown> | undefined,
  key: string,
): Record<string, unknown> | undefined;
function readRecord(
  source: unknown,
  key: string,
): Record<string, unknown> | undefined;
function readRecord(
  source: unknown,
  key: string,
): Record<string, unknown> | undefined {
  if (!isRecord(source)) {
    return undefined;
  }
  const value = source[key];
  return isRecord(value) ? value : undefined;
}

function readArray(
  source: Record<string, unknown> | undefined,
  key: string,
): unknown[] {
  if (source === undefined) {
    return [];
  }
  const value = source[key];
  return Array.isArray(value) ? value : [];
}

function readString(
  source: Record<string, unknown> | undefined,
  key: string,
): string | undefined {
  if (source === undefined) {
    return undefined;
  }
  const value = source[key];
  return typeof value === "string" ? value : undefined;
}

function readStringOrNumber(
  source: Record<string, unknown> | undefined,
  key: string,
): string | undefined {
  if (source === undefined) {
    return undefined;
  }
  const value = source[key];
  if (typeof value === "string") {
    return value;
  }
  return typeof value === "number" && Number.isFinite(value)
    ? String(value)
    : undefined;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
