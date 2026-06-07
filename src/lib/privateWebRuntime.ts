import { DEFAULT_USER_AGENT, INSTAGRAM_HOME_URL } from "./constants.js";
import type { InstagramTokens } from "./graphql/tokens.js";

type HeaderInclusionMode = "omit-if-missing" | "empty-if-missing" | "never";

export type PrivateWebFetchAdapter = typeof fetch;

export type PrivateWebRuntimeInput = {
  fetchImpl?: PrivateWebFetchAdapter | undefined;
};

export type PrivateWebHeadersInput = {
  cookieHeader: string;
  tokens?: Pick<InstagramTokens, "csrftoken" | "lsd"> | undefined;
  userAgent?: string | undefined;
  referer?: string | undefined;
  origin?: string | undefined;
  accept?: string | undefined;
  appId?: string | undefined;
  contentType?: string | undefined;
  browserHeaders?: Record<string, string> | undefined;
  requestedWith?: boolean | undefined;
  csrf?: HeaderInclusionMode | undefined;
  fbLsd?: HeaderInclusionMode | undefined;
  fbLsdToken?: string | undefined;
};

export type PrivateWebRequestInput = {
  endpoint: string;
  method: "GET" | "POST";
  headers: Record<string, string>;
  body?: BodyInit | undefined;
  fetchImpl?: PrivateWebFetchAdapter | undefined;
  failureMessage: string;
  httpErrorMessage?: ((status: number) => string) | undefined;
  jsonParseErrorMessage?: string | undefined;
};

export const PRIVATE_WEB_BROWSER_HEADERS = {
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

export function selectPrivateWebFetch(
  input: PrivateWebRuntimeInput = {},
): PrivateWebFetchAdapter {
  return input.fetchImpl ?? fetch;
}

export function buildPrivateWebHeaders(
  input: PrivateWebHeadersInput,
): Record<string, string> {
  const headers: Record<string, string> = {};
  setHeader(headers, "accept", input.accept);
  headers.cookie = input.cookieHeader;
  Object.assign(headers, input.browserHeaders);
  setHeader(headers, "content-type", input.contentType);
  setHeader(headers, "origin", input.origin);
  headers.referer = input.referer ?? INSTAGRAM_HOME_URL;
  headers["user-agent"] = input.userAgent ?? DEFAULT_USER_AGENT;
  setIncludedHeader(
    headers,
    "x-csrftoken",
    input.tokens?.csrftoken,
    input.csrf ?? "omit-if-missing",
  );
  setIncludedHeader(
    headers,
    "x-fb-lsd",
    input.fbLsdToken ?? input.tokens?.lsd,
    input.fbLsd ?? "omit-if-missing",
  );
  setHeader(headers, "x-ig-app-id", input.appId);
  if (input.requestedWith === true) {
    headers["x-requested-with"] = "XMLHttpRequest";
  }
  return headers;
}

export async function requestPrivateWebJson(
  input: PrivateWebRequestInput,
): Promise<unknown> {
  const response = await requestPrivateWeb(input);
  try {
    return (await response.json()) as unknown;
  } catch (error) {
    if (input.jsonParseErrorMessage === undefined) {
      throw error;
    }
    throw new Error(input.jsonParseErrorMessage);
  }
}

export async function requestPrivateWebText(
  input: PrivateWebRequestInput,
): Promise<string> {
  const response = await requestPrivateWeb(input);
  return response.text();
}

export async function sendPrivateWebRequest(
  input: PrivateWebRequestInput,
): Promise<void> {
  await requestPrivateWeb(input);
}

async function requestPrivateWeb(
  input: PrivateWebRequestInput,
): Promise<Response> {
  const response = await selectPrivateWebFetch(input)(
    input.endpoint,
    buildRequestInit(input),
  );
  if (!response.ok) {
    throw new Error(formatHttpError(input, response.status));
  }
  return response;
}

function buildRequestInit(input: PrivateWebRequestInput): RequestInit {
  const init: RequestInit = {
    method: input.method,
    headers: input.headers,
  };
  if (input.body !== undefined) {
    init.body = input.body;
  }
  return init;
}

function formatHttpError(
  input: PrivateWebRequestInput,
  status: number,
): string {
  return input.httpErrorMessage === undefined
    ? `${input.failureMessage} failed with HTTP ${status}.`
    : input.httpErrorMessage(status);
}

function setHeader(
  headers: Record<string, string>,
  name: string,
  value: string | undefined,
): void {
  if (value !== undefined) {
    headers[name] = value;
  }
}

function setIncludedHeader(
  headers: Record<string, string>,
  name: string,
  value: string | undefined,
  mode: HeaderInclusionMode,
): void {
  if (mode === "never") {
    return;
  }
  if (mode === "empty-if-missing" || value !== undefined) {
    headers[name] = value ?? "";
  }
}
