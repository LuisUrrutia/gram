import { DEFAULT_DOC_ID, FRIENDLY_NAME } from "../constants.js";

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

export function buildNoteMutationBody(
  input: NoteMutationInput,
): NoteMutationBody {
  return {
    fb_api_caller_class: "RelayModern",
    fb_api_req_friendly_name: FRIENDLY_NAME,
    doc_id: input.docId ?? DEFAULT_DOC_ID,
    variables: buildNoteMutationVariables(input.text, input.actorId),
    ...(input.lsd === undefined ? {} : { lsd: input.lsd }),
    ...(input.fbDtsg === undefined ? {} : { fb_dtsg: input.fbDtsg }),
    ...(input.jazoest === undefined ? {} : { jazoest: input.jazoest }),
  };
}

export function encodeMutationBody(body: NoteMutationBody): URLSearchParams {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(body)) {
    if (value !== undefined) {
      params.set(key, value);
    }
  }
  return params;
}
