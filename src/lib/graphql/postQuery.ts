import {
  buildGraphQlOperationBody,
  encodeGraphQlOperationBody,
} from "./operations.js";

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
  return buildGraphQlOperationBody({
    kind: "postPrimary",
    shortcode: input.shortcode,
    ...(input.docId === undefined ? {} : { docId: input.docId }),
  }).variables;
}

export function buildPostQueryBody(input: PostQueryInput): PostQueryBody {
  return buildGraphQlOperationBody({
    kind: "postPrimary",
    shortcode: input.shortcode,
    ...(input.docId === undefined ? {} : { docId: input.docId }),
  });
}

export function buildPostFallbackQueryVariables(
  input: PostFallbackQueryInput,
): string {
  return buildGraphQlOperationBody({
    kind: "postFallback",
    shortcode: input.shortcode,
    ...(input.docId === undefined ? {} : { docId: input.docId }),
  }).variables;
}

export function buildPostFallbackQueryBody(
  input: PostFallbackQueryInput,
): PostQueryBody {
  return buildGraphQlOperationBody({
    kind: "postFallback",
    shortcode: input.shortcode,
    ...(input.docId === undefined ? {} : { docId: input.docId }),
  });
}

export function encodePostQueryBody(body: PostQueryBody): URLSearchParams {
  return encodeGraphQlOperationBody(body);
}
