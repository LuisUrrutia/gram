import { describe, expect, it } from "vitest";
import { DEFAULT_DOC_ID, FRIENDLY_NAME } from "../src/lib/constants.js";
import {
  buildNoteMutationBody,
  encodeMutationBody,
} from "../src/lib/graphql/noteMutation.js";

describe("note mutation body", () => {
  it("builds the exact Instagram Note Relay mutation variables", () => {
    const body = buildNoteMutationBody({
      actorId: "12345",
      text: "hello note",
    });

    expect(body.fb_api_caller_class).toBe("RelayModern");
    expect(body.fb_api_req_friendly_name).toBe(FRIENDLY_NAME);
    expect(body.doc_id).toBe(DEFAULT_DOC_ID);
    expect(JSON.parse(body.variables)).toEqual({
      input: {
        actor_id: "12345",
        client_mutation_id: "1",
        additional_params: {
          note_create_params: {
            note_style: 0,
            text: "hello note",
          },
        },
        audience: 0,
        inbox_tray_item_type: "note",
      },
    });
  });

  it("includes optional web tokens as top-level form fields", () => {
    const body = buildNoteMutationBody({
      actorId: "12345",
      text: "hello note",
      lsd: "fake-lsd",
      fbDtsg: "fake-dtsg",
      jazoest: "fake-jazoest",
    });
    const params = encodeMutationBody(body);

    expect(params.get("lsd")).toBe("fake-lsd");
    expect(params.get("fb_dtsg")).toBe("fake-dtsg");
    expect(params.get("jazoest")).toBe("fake-jazoest");
  });
});
