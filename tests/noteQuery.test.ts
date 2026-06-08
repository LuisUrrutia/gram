import { describe, expect, it, vi } from "vitest";
import {
  buildCurrentNoteQueryBody,
  encodeCurrentNoteQueryBody,
  fetchCurrentNote,
  formatCurrentNote,
  parseCurrentNote,
} from "../src/lib/graphql/noteQuery.js";

describe("current note query parsing", () => {
  it("builds the safe current note GraphQL request metadata", () => {
    const body = buildCurrentNoteQueryBody({ userId: "12345" });

    expect(body).toEqual({
      fb_api_caller_class: "RelayModern",
      fb_api_req_friendly_name: "PolarisProfileNoteBubbleQuery",
      doc_id: "35764301849850753",
      variables: JSON.stringify({ user_id: "12345" }),
      server_timestamps: "true",
    });

    const params = encodeCurrentNoteQueryBody(body);
    expect(params.get("fb_api_caller_class")).toBe("RelayModern");
    expect(params.get("fb_api_req_friendly_name")).toBe(
      "PolarisProfileNoteBubbleQuery",
    );
    expect(params.get("doc_id")).toBe("35764301849850753");
    expect(params.get("variables")).toBe(JSON.stringify({ user_id: "12345" }));
    expect(params.get("server_timestamps")).toBe("true");
  });

  it("includes web tokens in the current note GraphQL request when present", async () => {
    const fetchImpl = vi.fn<typeof fetch>(async () =>
      responseJson({
        data: {
          xdt_get_inbox_tray_items: {
            inbox_tray_items: [],
          },
        },
      }),
    );

    await expect(
      fetchCurrentNote({
        cookieHeader:
          "csrftoken=fake-csrf; ds_user_id=12345; sessionid=fake-session",
        tokens: {
          csrftoken: "fake-csrf",
          dsUserId: "12345",
          sessionid: "fake-session",
          lsd: "fake-lsd-token",
          fbDtsg: "fake-fb-dtsg-token",
          jazoest: "fake-jazoest-token",
        },
        userAgent: "fake-agent",
        fetchImpl,
      }),
    ).resolves.toBeUndefined();

    expect(fetchImpl).toHaveBeenCalledOnce();
    expect(fetchImpl.mock.calls[0]?.[0]).toBe(
      "https://www.instagram.com/api/graphql",
    );
    const init = fetchImpl.mock.calls[0]?.[1];
    expect(init?.method).toBe("POST");
    expect(init?.headers).toMatchObject({
      cookie: "csrftoken=fake-csrf; ds_user_id=12345; sessionid=fake-session",
      "x-csrftoken": "fake-csrf",
      "x-fb-lsd": "fake-lsd-token",
      "x-fb-friendly-name": "PolarisProfileNoteBubbleQuery",
      "content-type": "application/x-www-form-urlencoded",
      "user-agent": "fake-agent",
    });

    const body = init?.body;
    if (!(body instanceof URLSearchParams)) {
      throw new Error("Expected current note request body.");
    }
    expect(body.get("lsd")).toBe("fake-lsd-token");
    expect(body.get("fb_dtsg")).toBe("fake-fb-dtsg-token");
    expect(body.get("jazoest")).toBe("fake-jazoest-token");
  });

  it("reads only note text and created_at from the safe inbox tray shape", () => {
    const note = parseCurrentNote({
      data: {
        xdt_get_inbox_tray_items: {
          inbox_tray_items: [
            {
              note_dict: {
                text: "synthetic note",
                created_at: 1790000000,
                profile_pic_url: "https://cdn.example/secret.jpg",
              },
              unrelated: "do-not-print",
            },
          ],
        },
      },
    });

    expect(note).toEqual({
      text: "synthetic note",
      createdAt: "1790000000",
    });
    const output = formatCurrentNote(note);
    expect(output).toContain("note: synthetic note");
    expect(output).toContain("created_at: 1790000000");
    expect(output).not.toContain("profile_pic_url");
    expect(output).not.toContain("cdn.example");
    expect(output).not.toContain("do-not-print");
  });

  it("prints a safe empty-state message when the current note is absent", () => {
    expect(
      formatCurrentNote(
        parseCurrentNote({
          data: {
            xdt_get_inbox_tray_items: {
              inbox_tray_items: [{ note_dict: {} }],
            },
          },
        }),
      ),
    ).toBe("No current Instagram Note found.");
  });
});

function responseJson(body: unknown): Response {
  return {
    ok: true,
    status: 200,
    json: async () => body,
  } as Response;
}
