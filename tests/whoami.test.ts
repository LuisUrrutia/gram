import { describe, expect, it, vi } from "vitest";
import { fetchWhoami, formatWhoami } from "../src/lib/whoami.js";

describe("whoami account lookup", () => {
  it("formats Bird-style account output", () => {
    expect(
      formatWhoami({
        username: "luisurrutiaf",
        fullName: "Luis Urrutia",
        userId: "12345",
        engine: "web",
        credentials: "chrome",
      }),
    ).toBe(
      [
        "user: @luisurrutiaf (Luis Urrutia)",
        "user_id: 12345",
        "engine: web",
        "credentials: chrome",
      ].join("\n"),
    );
  });

  it("returns the primary current-user response", async () => {
    const fetchImpl = vi.fn<typeof fetch>(async () =>
      responseJson({
        user: {
          pk: 12345,
          username: "luisurrutiaf",
          full_name: "Luis Urrutia",
          email: "secret@example.com",
          phone_number: "+15555555555",
          profile_pic_url: "https://example.com/private.jpg",
        },
      }),
    );

    const result = await fetchWhoami({
      cookieHeader:
        "sessionid=fake-session; ds_user_id=12345; csrftoken=fake-csrf",
      tokens: {
        sessionid: "fake-session",
        dsUserId: "12345",
        csrftoken: "fake-csrf",
      },
      credentials: "--cookie-header",
      fetchImpl,
    });

    expect(result).toEqual({
      username: "luisurrutiaf",
      fullName: "Luis Urrutia",
      userId: "12345",
      engine: "web",
      credentials: "--cookie-header",
    });
    expect(fetchImpl).toHaveBeenCalledOnce();
  });

  it("requires sessionid before fetching", async () => {
    const fetchImpl = vi.fn<typeof fetch>();

    await expect(
      fetchWhoami({
        cookieHeader: "csrftoken=fake-csrf; ds_user_id=12345",
        tokens: { csrftoken: "fake-csrf", dsUserId: "12345" },
        credentials: "--cookie-header",
        fetchImpl,
      }),
    ).rejects.toThrow("sessionid");
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("falls back to user info when current-user is unavailable", async () => {
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(responseJson({}, { ok: false, status: 302 }))
      .mockResolvedValueOnce(
        responseJson({
          user: {
            pk_id: "12345",
            username: "luisurrutiaf",
            full_name: "Luis Urrutia",
          },
        }),
      );

    const result = await fetchWhoami({
      cookieHeader: "sessionid=fake-session; ds_user_id=12345",
      tokens: { sessionid: "fake-session", dsUserId: "12345" },
      credentials: "--cookie-header",
      fetchImpl,
    });

    expect(result.userId).toBe("12345");
    expect(fetchImpl).toHaveBeenCalledTimes(2);
    expect(String(fetchImpl.mock.calls[1]?.[0])).toContain(
      "/api/v1/users/12345/info/",
    );
  });

  it("reports safe status and fallback-skip reasons without cookie values", async () => {
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(responseJson({}, { ok: false, status: 401 }));

    const error = await fetchWhoami({
      cookieHeader: "sessionid=fake-session; csrftoken=fake-csrf",
      tokens: { sessionid: "fake-session", csrftoken: "fake-csrf" },
      credentials: "chrome",
      fetchImpl,
    }).catch((caught: unknown) => caught);

    expect(error).toEqual(
      new Error(
        "Failed to determine current Instagram user. Lookup reasons: current-user HTTP 401; fallback skipped because ds_user_id cookie is missing.",
      ),
    );
    expect(String(error)).not.toMatch(
      /fake-session|fake-csrf|Cookie:|x-csrftoken/i,
    );
    expect(fetchImpl).toHaveBeenCalledOnce();
  });

  it("reports safe parse/account-shape reasons without private response fields", async () => {
    const fetchImpl = vi.fn<typeof fetch>(async () =>
      responseJson({
        account: {
          email: "secret@example.com",
          phone_number: "+15555555555",
          profile_pic_url: "https://example.com/private.jpg",
        },
      }),
    );

    const error = await fetchWhoami({
      cookieHeader: "sessionid=fake-session; ds_user_id=12345",
      tokens: { sessionid: "fake-session", dsUserId: "12345" },
      credentials: "--cookie-header",
      fetchImpl,
    }).catch((caught: unknown) => caught);

    expect(error).toEqual(
      new Error(
        "Failed to determine current Instagram user. Lookup reasons: current-user parse/account-shape failure; fallback parse/account-shape failure.",
      ),
    );
    expect(String(error)).not.toMatch(
      /fake-session|secret@example\.com|\+15555555555|private\.jpg/i,
    );
  });

  it("keeps private fields and token values out of formatted output", async () => {
    const fetchImpl = vi.fn<typeof fetch>(async () =>
      responseJson({
        user: {
          id: "12345",
          username: "luisurrutiaf",
          full_name: "Luis Urrutia",
          email: "secret@example.com",
          phone_number: "+15555555555",
          profile_pic_url: "https://example.com/private.jpg",
        },
      }),
    );

    const result = await fetchWhoami({
      cookieHeader:
        "sessionid=fake-session; ds_user_id=12345; csrftoken=fake-csrf",
      tokens: {
        sessionid: "fake-session",
        dsUserId: "12345",
        csrftoken: "fake-csrf",
        lsd: "fake-lsd",
        fbDtsg: "fake-dtsg",
        jazoest: "fake-jazoest",
      },
      credentials: "--cookie-header",
      fetchImpl,
    });

    const output = formatWhoami(result);
    expect(output).not.toContain("fake-session");
    expect(output).not.toContain("fake-csrf");
    expect(output).not.toContain("fake-lsd");
    expect(output).not.toContain("fake-dtsg");
    expect(output).not.toContain("fake-jazoest");
    expect(output).not.toContain("secret@example.com");
    expect(output).not.toContain("+15555555555");
    expect(output).not.toContain("private.jpg");
  });

  it("sends browser-like safe headers with fake cookies and tokens only", async () => {
    const fetchImpl = vi.fn<typeof fetch>(async () =>
      responseJson({
        user: {
          pk: 12345,
          username: "luisurrutiaf",
        },
      }),
    );

    await fetchWhoami({
      cookieHeader:
        "sessionid=fake-session; ds_user_id=12345; csrftoken=fake-csrf",
      tokens: {
        sessionid: "fake-session",
        dsUserId: "12345",
        csrftoken: "fake-csrf",
      },
      credentials: "--cookie-header",
      fetchImpl,
    });

    const [url, init] = fetchImpl.mock.calls[0] ?? [];
    expect(String(url)).toContain("/api/v1/accounts/current_user/?edit=true");
    expect(init?.method).toBe("GET");

    const headers = new Headers(init?.headers);
    expect(headers.get("accept")).toBe("*/*");
    expect(headers.get("accept-language")).toBe("en-US,en;q=0.9");
    expect(headers.get("cookie")).toBe(
      "sessionid=fake-session; ds_user_id=12345; csrftoken=fake-csrf",
    );
    expect(headers.get("priority")).toBe("u=1, i");
    expect(headers.get("referer")).toBe("https://www.instagram.com/");
    expect(headers.get("origin")).toBeNull();

    expect(headers.get("sec-ch-prefers-color-scheme")).toBe("dark");
    expect(headers.get("sec-ch-ua")).toBe(
      '"Not/A)Brand";v="99", "Chromium";v="148"',
    );
    expect(headers.get("sec-ch-ua-full-version-list")).toBe(
      '"Not/A)Brand";v="99.0.0.0", "Chromium";v="148.0.7778.216"',
    );
    expect(headers.get("sec-ch-ua-mobile")).toBe("?0");
    expect(headers.get("sec-ch-ua-model")).toBe('""');
    expect(headers.get("sec-ch-ua-platform")).toBe('"macOS"');
    expect(headers.get("sec-ch-ua-platform-version")).toBe('"26.5.0"');
    expect(headers.get("sec-fetch-dest")).toBe("empty");
    expect(headers.get("sec-fetch-mode")).toBe("cors");
    expect(headers.get("sec-fetch-site")).toBe("same-origin");
    expect(headers.get("user-agent")).toBe(
      "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/148.0.0.0 Safari/537.36",
    );
    expect(headers.get("x-asbd-id")).toBe("359341");
    expect(headers.get("x-csrftoken")).toBe("fake-csrf");
    expect(headers.get("x-ig-app-id")).toBe("936619743392459");
    expect(headers.get("x-ig-max-touch-points")).toBe("0");
    expect(headers.get("x-ig-www-claim")).toBe("0");
    expect(headers.get("x-requested-with")).toBe("XMLHttpRequest");
  });
});

function responseJson(
  body: unknown,
  init: { ok?: boolean; status?: number } = {},
): Response {
  return {
    ok: init.ok ?? true,
    status: init.status ?? 200,
    json: async () => body,
  } as Response;
}
