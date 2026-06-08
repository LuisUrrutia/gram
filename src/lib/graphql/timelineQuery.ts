import {
  buildGraphQlOperationBody,
  encodeGraphQlOperationBody,
} from "./operations.js";

export type TimelineQueryInput = {
  first: number;
  after?: string;
  docId?: string;
};

export type TimelineQueryBody = {
  fb_api_caller_class: "RelayModern";
  fb_api_req_friendly_name: string;
  doc_id: string;
  variables: string;
};

export function buildTimelineQueryVariables(input: TimelineQueryInput): string {
  return buildGraphQlOperationBody({
    kind: "timelinePage",
    first: input.first,
    ...(input.after === undefined ? {} : { after: input.after }),
    ...(input.docId === undefined ? {} : { docId: input.docId }),
  }).variables;
}

export function buildTimelineQueryBody(
  input: TimelineQueryInput,
): TimelineQueryBody {
  return buildGraphQlOperationBody({
    kind: "timelinePage",
    first: input.first,
    ...(input.after === undefined ? {} : { after: input.after }),
    ...(input.docId === undefined ? {} : { docId: input.docId }),
  });
}

export function encodeTimelineQueryBody(
  body: TimelineQueryBody,
): URLSearchParams {
  return encodeGraphQlOperationBody(body);
}
