import {
  DEFAULT_DOC_ID,
  DEFAULT_IG_APP_ID,
  DEFAULT_POST_DOC_ID,
  DEFAULT_POST_FALLBACK_DOC_ID,
  DEFAULT_TIMELINE_DOC_ID,
  FRIENDLY_NAME,
  INSTAGRAM_GRAPHQL_ENDPOINT,
  INSTAGRAM_HOME_URL,
  INSTAGRAM_TIMELINE_GRAPHQL_ENDPOINT,
  POST_FALLBACK_FRIENDLY_NAME,
  POST_FALLBACK_ROOT_FIELD_NAME,
  POST_FRIENDLY_NAME,
  POST_ROOT_FIELD_NAMES,
  TIMELINE_FRIENDLY_NAME,
  TIMELINE_ROOT_FIELD_NAME,
} from "../constants.js";
import {
  PRIVATE_WEB_BROWSER_HEADERS,
  buildPrivateWebHeaders,
} from "../privateWebRuntime.js";
import type { InstagramTokens } from "./tokens.js";

export const CURRENT_NOTE_DOC_ID = "35764301849850753";
export const CURRENT_NOTE_FRIENDLY_NAME = "PolarisProfileNoteBubbleQuery";
const POST_LIKERS_DOC_ID = "24452425501069647";

const POST_USER_AGENT =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/148.0.0.0 Safari/537.36";
const POST_LIKERS_USER_AGENT = POST_USER_AGENT;
const TIMELINE_USER_AGENT = POST_USER_AGENT;

export type RelayOperationBody = {
  fb_api_caller_class: "RelayModern";
  fb_api_req_friendly_name: string;
  doc_id: string;
  variables: string;
  server_timestamps?: "true";
  lsd?: string;
  fb_dtsg?: string;
  jazoest?: string;
};

export type PostLikersOperationBody = {
  doc_id: typeof POST_LIKERS_DOC_ID;
  variables: string;
  lsd?: string;
  fb_dtsg?: string;
  jazoest?: string;
};

export type GraphQlOperationBody = RelayOperationBody | PostLikersOperationBody;

export type TimelinePaginationOperationSeed = {
  docId: string;
  friendlyName: string;
  variables: Record<string, unknown>;
};

export type GraphQlOperationIntent =
  | {
      kind: "noteMutation";
      text: string;
      actorId: string;
      docId?: string;
      tokens?: Pick<InstagramTokens, "lsd" | "fbDtsg" | "jazoest">;
    }
  | {
      kind: "currentNote";
      userId: string;
      tokens?: Pick<InstagramTokens, "lsd" | "fbDtsg" | "jazoest">;
    }
  | { kind: "postPrimary"; shortcode: string; docId?: string }
  | { kind: "postFallback"; shortcode: string; docId?: string }
  | {
      kind: "timelinePage";
      first: number;
      after?: string;
      docId?: string;
      paginationQuery?: TimelinePaginationOperationSeed;
    }
  | {
      kind: "postLikers";
      mediaId: string;
      tokens?: Pick<InstagramTokens, "lsd" | "fbDtsg" | "jazoest">;
    };

export type PreparedGraphQlOperationRequest = {
  endpoint: string;
  method: "POST";
  headers: Record<string, string>;
  body: URLSearchParams;
};

export type PrepareGraphQlOperationRequestInput = {
  operation: GraphQlOperationIntent;
  cookieHeader: string;
  tokens: InstagramTokens;
  userAgent?: string;
};

export function buildGraphQlOperationBody(
  operation: Extract<GraphQlOperationIntent, { kind: "postLikers" }>,
): PostLikersOperationBody;
export function buildGraphQlOperationBody(
  operation: Exclude<GraphQlOperationIntent, { kind: "postLikers" }>,
): RelayOperationBody;
export function buildGraphQlOperationBody(
  operation: GraphQlOperationIntent,
): GraphQlOperationBody;
export function buildGraphQlOperationBody(
  operation: GraphQlOperationIntent,
): GraphQlOperationBody {
  switch (operation.kind) {
    case "noteMutation":
      return withTokenFields(
        {
          fb_api_caller_class: "RelayModern",
          fb_api_req_friendly_name: FRIENDLY_NAME,
          doc_id: operation.docId ?? DEFAULT_DOC_ID,
          variables: buildNoteMutationVariables(
            operation.text,
            operation.actorId,
          ),
        },
        operation.tokens,
      );
    case "currentNote":
      return withTokenFields(
        {
          fb_api_caller_class: "RelayModern",
          fb_api_req_friendly_name: CURRENT_NOTE_FRIENDLY_NAME,
          doc_id: CURRENT_NOTE_DOC_ID,
          variables: JSON.stringify({ user_id: operation.userId }),
          server_timestamps: "true",
        },
        operation.tokens,
      );
    case "postPrimary":
      return {
        fb_api_caller_class: "RelayModern",
        fb_api_req_friendly_name: POST_FRIENDLY_NAME,
        doc_id: operation.docId ?? DEFAULT_POST_DOC_ID,
        variables: JSON.stringify({ shortcode: operation.shortcode }),
      };
    case "postFallback":
      return {
        fb_api_caller_class: "RelayModern",
        fb_api_req_friendly_name: POST_FALLBACK_FRIENDLY_NAME,
        doc_id: operation.docId ?? DEFAULT_POST_FALLBACK_DOC_ID,
        variables: JSON.stringify({
          data: {
            container_module: "clips_tab_desktop_page",
            chaining_media_id: operation.shortcode,
            should_refetch_chaining_media: true,
          },
          first: 2,
          __relay_internal__pv__PolarisAIGMMediaWebLabelEnabledrelayprovider: false,
        }),
      };
    case "timelinePage":
      return buildTimelinePageBody(operation);
    case "postLikers":
      return withTokenFields(
        {
          doc_id: POST_LIKERS_DOC_ID,
          variables: JSON.stringify({ id: operation.mediaId }),
        },
        operation.tokens,
      );
  }
}

export function encodeGraphQlOperationBody(
  body: GraphQlOperationBody,
): URLSearchParams {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(body)) {
    if (value !== undefined) {
      params.set(key, value);
    }
  }
  return params;
}

export function prepareGraphQlOperationRequest(
  input: PrepareGraphQlOperationRequestInput,
): PreparedGraphQlOperationRequest {
  return {
    endpoint: graphQlEndpoint(input.operation.kind),
    method: "POST",
    headers: buildGraphQlOperationHeaders(input),
    body: encodeGraphQlOperationBody(
      buildGraphQlOperationBody(input.operation),
    ),
  };
}

export function buildNoteMutationVariables(
  text: string,
  actorId: string,
): string {
  return JSON.stringify({
    input: {
      actor_id: actorId,
      client_mutation_id: "1",
      additional_params: {
        note_create_params: {
          note_style: 0,
          text,
        },
      },
      audience: 0,
      inbox_tray_item_type: "note",
    },
  });
}

function buildTimelinePageBody(
  operation: Extract<GraphQlOperationIntent, { kind: "timelinePage" }>,
): RelayOperationBody {
  if (operation.paginationQuery === undefined) {
    return {
      fb_api_caller_class: "RelayModern",
      fb_api_req_friendly_name: TIMELINE_FRIENDLY_NAME,
      doc_id: operation.docId ?? DEFAULT_TIMELINE_DOC_ID,
      variables: JSON.stringify({
        before: null,
        first: operation.first,
        last: null,
        variant: "home",
        ...(operation.after === undefined ? {} : { after: operation.after }),
      }),
    };
  }

  return {
    fb_api_caller_class: "RelayModern",
    fb_api_req_friendly_name: operation.paginationQuery.friendlyName,
    doc_id: operation.docId ?? operation.paginationQuery.docId,
    variables: JSON.stringify({
      ...operation.paginationQuery.variables,
      before: null,
      first: operation.first,
      last: null,
      variant: "home",
      ...(operation.after === undefined ? {} : { after: operation.after }),
    }),
  };
}

function buildGraphQlOperationHeaders(
  input: PrepareGraphQlOperationRequestInput,
): Record<string, string> {
  switch (input.operation.kind) {
    case "noteMutation":
      return buildPrivateWebHeaders({
        cookieHeader: input.cookieHeader,
        tokens: input.tokens,
        userAgent: input.userAgent,
        origin: "https://www.instagram.com",
        referer: INSTAGRAM_HOME_URL,
        contentType: "application/x-www-form-urlencoded",
        appId: DEFAULT_IG_APP_ID,
        csrf: "empty-if-missing",
        fbLsd: "empty-if-missing",
      });
    case "currentNote": {
      const headers = buildPrivateWebHeaders({
        cookieHeader: input.cookieHeader,
        tokens: input.tokens,
        userAgent: input.userAgent,
        origin: "https://www.instagram.com",
        referer: INSTAGRAM_HOME_URL,
        accept: "*/*",
        contentType: "application/x-www-form-urlencoded",
        appId: DEFAULT_IG_APP_ID,
        browserHeaders: PRIVATE_WEB_BROWSER_HEADERS,
        requestedWith: true,
      });
      headers["x-fb-friendly-name"] = CURRENT_NOTE_FRIENDLY_NAME;
      return headers;
    }
    case "postLikers":
      return buildPrivateWebHeaders({
        accept: "*/*",
        contentType: "application/x-www-form-urlencoded",
        cookieHeader: input.cookieHeader,
        browserHeaders: PRIVATE_WEB_BROWSER_HEADERS,
        origin: "https://www.instagram.com",
        referer: INSTAGRAM_HOME_URL,
        userAgent: input.userAgent ?? POST_LIKERS_USER_AGENT,
        tokens: input.tokens,
        appId: DEFAULT_IG_APP_ID,
        requestedWith: true,
      });
    case "postPrimary":
    case "postFallback":
      return buildPrivateWebHeaders({
        accept: "*/*",
        contentType: "application/x-www-form-urlencoded",
        cookieHeader: input.cookieHeader,
        origin: "https://www.instagram.com",
        referer: INSTAGRAM_HOME_URL,
        userAgent: input.userAgent ?? POST_USER_AGENT,
        tokens: input.tokens,
        appId: DEFAULT_IG_APP_ID,
        requestedWith: true,
        browserHeaders: {
          ...PRIVATE_WEB_BROWSER_HEADERS,
          "x-fb-friendly-name":
            input.operation.kind === "postFallback"
              ? POST_FALLBACK_FRIENDLY_NAME
              : POST_FRIENDLY_NAME,
          "x-root-field-name":
            input.operation.kind === "postFallback"
              ? POST_FALLBACK_ROOT_FIELD_NAME
              : POST_ROOT_FIELD_NAMES[0],
        },
      });
    case "timelinePage":
      return buildPrivateWebHeaders({
        accept: "*/*",
        contentType: "application/x-www-form-urlencoded",
        cookieHeader: input.cookieHeader,
        origin: "https://www.instagram.com",
        referer: INSTAGRAM_HOME_URL,
        userAgent: input.userAgent ?? TIMELINE_USER_AGENT,
        tokens: input.tokens,
        appId: DEFAULT_IG_APP_ID,
        requestedWith: true,
        browserHeaders: {
          ...PRIVATE_WEB_BROWSER_HEADERS,
          "x-fb-friendly-name": TIMELINE_FRIENDLY_NAME,
          "x-root-field-name": TIMELINE_ROOT_FIELD_NAME,
        },
      });
  }
}

function graphQlEndpoint(kind: GraphQlOperationIntent["kind"]): string {
  return kind === "noteMutation" ||
    kind === "currentNote" ||
    kind === "postLikers"
    ? INSTAGRAM_GRAPHQL_ENDPOINT
    : INSTAGRAM_TIMELINE_GRAPHQL_ENDPOINT;
}

function withTokenFields(
  body: GraphQlOperationBody,
  tokens: Pick<InstagramTokens, "lsd" | "fbDtsg" | "jazoest"> | undefined,
): GraphQlOperationBody {
  return {
    ...body,
    ...(tokens?.lsd === undefined ? {} : { lsd: tokens.lsd }),
    ...(tokens?.fbDtsg === undefined ? {} : { fb_dtsg: tokens.fbDtsg }),
    ...(tokens?.jazoest === undefined ? {} : { jazoest: tokens.jazoest }),
  };
}
