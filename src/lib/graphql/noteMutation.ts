import { FRIENDLY_NAME } from "../constants.js";
import {
  buildGraphQlOperationBody,
  buildNoteMutationVariables as buildOperationNoteMutationVariables,
  encodeGraphQlOperationBody,
} from "./operations.js";

export type NoteMutationInput = {
  text: string;
  actorId: string;
  docId?: string;
  lsd?: string;
  fbDtsg?: string;
  jazoest?: string;
};

export type NoteMutationBody = {
  fb_api_caller_class: "RelayModern";
  fb_api_req_friendly_name: typeof FRIENDLY_NAME;
  doc_id: string;
  variables: string;
  lsd?: string;
  fb_dtsg?: string;
  jazoest?: string;
};

export function buildNoteMutationVariables(
  text: string,
  actorId: string,
): string {
  return buildOperationNoteMutationVariables(text, actorId);
}

export function buildNoteMutationBody(
  input: NoteMutationInput,
): NoteMutationBody {
  const body = buildGraphQlOperationBody({
    kind: "noteMutation",
    text: input.text,
    actorId: input.actorId,
    ...(input.docId === undefined ? {} : { docId: input.docId }),
    tokens: {
      ...(input.lsd === undefined ? {} : { lsd: input.lsd }),
      ...(input.fbDtsg === undefined ? {} : { fbDtsg: input.fbDtsg }),
      ...(input.jazoest === undefined ? {} : { jazoest: input.jazoest }),
    },
  });
  return {
    ...body,
    fb_api_req_friendly_name: FRIENDLY_NAME,
  };
}

export function encodeMutationBody(body: NoteMutationBody): URLSearchParams {
  return encodeGraphQlOperationBody(body);
}
