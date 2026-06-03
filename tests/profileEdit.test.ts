import { describe, expect, it, vi } from "vitest";
import {
  INSTAGRAM_PROFILE_EDIT_FORM_DATA_ENDPOINT,
  INSTAGRAM_WEB_ACCOUNT_EDIT_ENDPOINT,
} from "../src/lib/constants.js";
import { updateProfileBio } from "../src/lib/profileEdit.js";

const cookieHeader = "sessionid=fake-session; csrftoken=fake-csrf";

describe("updateProfileBio", () => {
  it("gets edit form data and posts only the biography change with browser-like headers", async () => {
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        responseJson({
          form_data: {
            biography: "old bio",
            username: "alice",
            first_name: "Alice Example",
            email: "secret@example.com",
            phone_number: "+15555555555",
            external_url: "https://example.com",
          },
        }),
      )
      .mockResolvedValueOnce(responseWithForbiddenJson());

    await expect(
      updateProfileBio({
        text: "new bio",
        cookieHeader,
        tokens: { sessionid: "fake-session", csrftoken: "fake-csrf" },
        userAgent: "fake-agent",
        fetchImpl,
      }),
    ).resolves.toBeUndefined();

    expect(fetchImpl).toHaveBeenCalledTimes(2);
    expect(fetchImpl.mock.calls[0]?.[0]).toBe(
      INSTAGRAM_PROFILE_EDIT_FORM_DATA_ENDPOINT,
    );
    expect(fetchImpl.mock.calls[0]?.[1]?.method).toBe("GET");
    expect(fetchImpl.mock.calls[1]?.[0]).toBe(
      INSTAGRAM_WEB_ACCOUNT_EDIT_ENDPOINT,
    );
    expect(fetchImpl.mock.calls[1]?.[1]?.method).toBe("POST");

    const getHeaders = fetchImpl.mock.calls[0]?.[1]?.headers;
    expect(getHeaders).toMatchObject({
      cookie: cookieHeader,
      "x-csrftoken": "fake-csrf",
      "x-ig-app-id": "936619743392459",
      "x-requested-with": "XMLHttpRequest",
      referer: "https://www.instagram.com/accounts/edit/",
      origin: "https://www.instagram.com",
      "user-agent": "fake-agent",
    });

    const postInit = fetchImpl.mock.calls[1]?.[1];
    expect(postInit?.headers).toMatchObject({
      "content-type": "application/x-www-form-urlencoded",
      cookie: cookieHeader,
      "x-csrftoken": "fake-csrf",
    });
    expect(postInit?.body).toBeInstanceOf(URLSearchParams);
    const body = postInit?.body as URLSearchParams;
    expect(body.get("biography")).toBe("new bio");
    expect(body.get("username")).toBe("alice");
    expect(body.get("first_name")).toBe("Alice Example");
    expect(body.get("email")).toBe("secret@example.com");
    expect(body.get("phone_number")).toBe("+15555555555");
    expect(body.get("external_url")).toBe("https://example.com");
  });

  it("validates required inputs before fetch", async () => {
    const fetchImpl = vi.fn<typeof fetch>();

    await expect(
      updateProfileBio({
        text: " ",
        cookieHeader,
        tokens: { sessionid: "fake-session", csrftoken: "fake-csrf" },
        fetchImpl,
      }),
    ).rejects.toThrow("Profile bio text cannot be empty.");

    await expect(
      updateProfileBio({
        text: "new bio",
        cookieHeader: "sessionid=fake-session",
        tokens: { sessionid: "fake-session" },
        fetchImpl,
      }),
    ).rejects.toThrow(
      "Profile bio update requires cookies containing csrftoken.",
    );

    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("reports post failures with HTTP status only", async () => {
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        responseJson({ form_data: { biography: "old bio" } }),
      )
      .mockResolvedValueOnce(responseJson({ secret: "raw-response" }, 403));

    await expect(
      updateProfileBio({
        text: "new bio",
        cookieHeader,
        tokens: { sessionid: "fake-session", csrftoken: "fake-csrf" },
        fetchImpl,
      }),
    ).rejects.toThrow("Instagram profile bio POST failed with HTTP 403.");
  });
});

function responseJson(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
  });
}

function responseWithForbiddenJson(): Response {
  return new Response("", { status: 200 });
}
