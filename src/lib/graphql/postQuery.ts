import {
  DEFAULT_POST_DOC_ID,
  DEFAULT_POST_FALLBACK_DOC_ID,
  POST_FALLBACK_FRIENDLY_NAME,
  POST_FRIENDLY_NAME,
} from "../constants.js";

export type PostQueryInput = {
  shortcode: string;
  docId?: string;
};

export type PostFallbackQueryInput = {
  shortcode: string;
  docId?: string;
};

export type PostQueryBody = {
  fb_api_caller_class: "RelayModern";
  fb_api_req_friendly_name: string;
  doc_id: string;
  variables: string;
};

export function buildPostQueryVariables(input: PostQueryInput): string {
  return JSON.stringify({ shortcode: input.shortcode });
}

export function buildPostQueryBody(input: PostQueryInput): PostQueryBody {
  return {
    fb_api_caller_class: "RelayModern",
    fb_api_req_friendly_name: POST_FRIENDLY_NAME,
    doc_id: input.docId ?? DEFAULT_POST_DOC_ID,
    variables: buildPostQueryVariables(input),
  };
}

export function buildPostFallbackQueryVariables(
  input: PostFallbackQueryInput,
): string {
  return JSON.stringify({
    data: {
      container_module: "clips_tab_desktop_page",
      chaining_media_id: input.shortcode,
      should_refetch_chaining_media: true,
    },
    first: 2,
    __relay_internal__pv__PolarisAIGMMediaWebLabelEnabledrelayprovider: false,
  });
}

export function buildPostFallbackQueryBody(
  input: PostFallbackQueryInput,
): PostQueryBody {
  return {
    fb_api_caller_class: "RelayModern",
    fb_api_req_friendly_name: POST_FALLBACK_FRIENDLY_NAME,
    doc_id: input.docId ?? DEFAULT_POST_FALLBACK_DOC_ID,
    variables: buildPostFallbackQueryVariables(input),
  };
}

export function encodePostQueryBody(body: PostQueryBody): URLSearchParams {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(body)) {
    params.set(key, value);
  }
  return params;
}
