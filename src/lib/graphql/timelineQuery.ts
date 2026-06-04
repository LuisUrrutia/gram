import {
  DEFAULT_TIMELINE_DOC_ID,
  TIMELINE_FRIENDLY_NAME,
} from "../constants.js";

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
  return JSON.stringify({
    before: null,
    first: input.first,
    last: null,
    variant: "home",
    ...(input.after === undefined ? {} : { after: input.after }),
  });
}

export function buildTimelineQueryBody(
  input: TimelineQueryInput,
): TimelineQueryBody {
  return {
    fb_api_caller_class: "RelayModern",
    fb_api_req_friendly_name: TIMELINE_FRIENDLY_NAME,
    doc_id: input.docId ?? DEFAULT_TIMELINE_DOC_ID,
    variables: buildTimelineQueryVariables(input),
  };
}

export function encodeTimelineQueryBody(
  body: TimelineQueryBody,
): URLSearchParams {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(body)) {
    params.set(key, value);
  }
  return params;
}
