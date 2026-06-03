import {
  DEFAULT_DOC_ID,
  DEFAULT_IG_APP_ID,
  DEFAULT_USER_AGENT,
  FRIENDLY_NAME,
  INSTAGRAM_GRAPHQL_ENDPOINT,
  INSTAGRAM_HOME_URL,
} from "../constants.js";
import type { ResolvedCookies } from "../cookies/types.js";
import { redactHeaders } from "../redaction.js";
import { buildNoteMutationBody, encodeMutationBody } from "./noteMutation.js";
import type { InstagramTokens } from "./tokens.js";

export type ActorSource = "--actor-id" | "ds_user_id";

export type NoteRequest = {
  text: string;
  actorId: string;
  actorSource: ActorSource;
  docId?: string;
  userAgent?: string;
  cookies: ResolvedCookies;
  tokens: InstagramTokens;
};

export type PreparedNoteRequest = {
  endpoint: string;
  method: "POST";
  docId: string;
  friendlyName: typeof FRIENDLY_NAME;
  headers: Record<string, string>;
  body: URLSearchParams;
};

export type DryRunSummary = {
  endpoint: string;
  method: "POST";
  doc_id: string;
  friendlyName: typeof FRIENDLY_NAME;
  actorSource: ActorSource;
  cookieSource: string;
  cookieNamesPresent: string[];
  tokenNamesPresent: string[];
  redactedHeaders: Record<string, string>;
  textLength: number;
  willExecute: false;
};

export function prepareNoteRequest(request: NoteRequest): PreparedNoteRequest {
  const docId = request.docId ?? DEFAULT_DOC_ID;
  const body = buildNoteMutationBody({
    text: request.text,
    actorId: request.actorId,
    docId,
    ...(request.tokens.lsd === undefined ? {} : { lsd: request.tokens.lsd }),
    ...(request.tokens.fbDtsg === undefined
      ? {}
      : { fbDtsg: request.tokens.fbDtsg }),
    ...(request.tokens.jazoest === undefined
      ? {}
      : { jazoest: request.tokens.jazoest }),
  });
  const headers = buildExecutionHeaders(
    request.cookies.header,
    request.tokens,
    request.userAgent ?? DEFAULT_USER_AGENT,
  );

  return {
    endpoint: INSTAGRAM_GRAPHQL_ENDPOINT,
    method: "POST",
    docId,
    friendlyName: FRIENDLY_NAME,
    headers,
    body: encodeMutationBody(body),
  };
}

export function buildDryRunSummary(request: NoteRequest): DryRunSummary {
  const prepared = prepareNoteRequest(request);
  return {
    endpoint: prepared.endpoint,
    method: prepared.method,
    doc_id: prepared.docId,
    friendlyName: prepared.friendlyName,
    actorSource: request.actorSource,
    cookieSource: describeCookieSource(request.cookies),
    cookieNamesPresent: request.cookies.names,
    tokenNamesPresent: presentTokenNames(request.tokens),
    redactedHeaders: redactHeaders(prepared.headers),
    textLength: request.text.length,
    willExecute: false,
  };
}

export async function executeNoteMutation(
  request: NoteRequest,
): Promise<unknown> {
  validateRequiredExecutionInputs(request);
  const prepared = prepareNoteRequest(request);
  const response = await fetch(prepared.endpoint, {
    method: prepared.method,
    headers: prepared.headers,
    body: prepared.body,
  });

  if (!response.ok) {
    throw new Error(
      `Instagram GraphQL mutation failed with HTTP ${response.status}.`,
    );
  }

  return response.json() as Promise<unknown>;
}

export function validateRequiredExecutionInputs(request: NoteRequest): void {
  const missing = [
    request.cookies.header.length === 0 ? "cookie" : undefined,
    request.text.length === 0 ? "text" : undefined,
    request.tokens.csrftoken === undefined ? "csrftoken" : undefined,
    request.tokens.sessionid === undefined ? "sessionid" : undefined,
    request.tokens.lsd === undefined ? "lsd" : undefined,
    request.actorId.length === 0 ? "actor_id" : undefined,
  ].filter((value): value is string => value !== undefined);

  if (missing.length > 0) {
    throw new Error(
      `Missing required execution input(s): ${missing.join(", ")}.`,
    );
  }
}

function buildExecutionHeaders(
  cookieHeader: string,
  tokens: InstagramTokens,
  userAgent: string,
): Record<string, string> {
  return {
    cookie: cookieHeader,
    "x-csrftoken": tokens.csrftoken ?? "",
    "x-fb-lsd": tokens.lsd ?? "",
    "x-ig-app-id": DEFAULT_IG_APP_ID,
    "user-agent": userAgent,
    origin: "https://www.instagram.com",
    referer: INSTAGRAM_HOME_URL,
    "content-type": "application/x-www-form-urlencoded",
  };
}

function presentTokenNames(tokens: InstagramTokens): string[] {
  return [
    tokens.csrftoken === undefined ? undefined : "csrftoken",
    tokens.lsd === undefined ? undefined : "lsd",
    tokens.fbDtsg === undefined ? undefined : "fb_dtsg",
    tokens.jazoest === undefined ? undefined : "jazoest",
  ].filter((value): value is string => value !== undefined);
}

function describeCookieSource(cookies: ResolvedCookies): string {
  if (cookies.source.kind === "manual") {
    return cookies.source.sourceLabel;
  }
  if (cookies.source.kind === "dia") {
    return cookies.source.profile === undefined
      ? "dia"
      : `dia:${cookies.source.profile}`;
  }
  return cookies.source.profile === undefined
    ? cookies.source.browser
    : `${cookies.source.browser}:${cookies.source.profile}`;
}
