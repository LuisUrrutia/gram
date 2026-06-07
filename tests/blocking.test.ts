import { describe, expect, it, vi } from "vitest";
import {
  executeBlockedMutation,
  fetchBlockedAccounts,
  formatBlockedAccounts,
} from "../src/lib/blocking.js";
import {
  DEFAULT_USER_AGENT,
  INSTAGRAM_BLOCKED_ACCOUNTS_APP_ID,
  INSTAGRAM_BLOCKED_ACCOUNTS_CONFIRM_UNBLOCK_APP_ID,
  INSTAGRAM_BLOCKED_ACCOUNTS_PAGE_URL,
  INSTAGRAM_BLOCKED_ACCOUNTS_RELOADER_APP_ID,
  INSTAGRAM_BLOCKED_ACCOUNTS_UNBLOCK_APP_ID,
  INSTAGRAM_WEB_FRIENDSHIPS_ENDPOINT_BASE,
} from "../src/lib/constants.js";

const cookieHeader = "sessionid=fake-session; csrftoken=fake-csrf";

describe("executeBlockedMutation", () => {
  it("posts block mutations to private-web friendships without parsing JSON", async () => {
    const fetchImpl = vi.fn<typeof fetch>(async () =>
      responseWithForbiddenJson(),
    );

    await expect(
      executeBlockedMutation({
        action: "block",
        userId: "12345",
        cookieHeader,
        tokens: { sessionid: "fake-session", csrftoken: "fake-csrf" },
        userAgent: "fake-agent",
        fetchImpl,
      }),
    ).resolves.toBeUndefined();

    expect(fetchImpl).toHaveBeenCalledOnce();
    expect(fetchImpl.mock.calls[0]?.[0]).toBe(
      `${INSTAGRAM_WEB_FRIENDSHIPS_ENDPOINT_BASE}/12345/block/`,
    );
    expect(fetchImpl.mock.calls[0]?.[1]).toMatchObject({
      method: "POST",
      headers: {
        cookie: cookieHeader,
        "x-csrftoken": "fake-csrf",
        "x-ig-app-id": "936619743392459",
        "x-requested-with": "XMLHttpRequest",
        referer: "https://www.instagram.com/",
        origin: "https://www.instagram.com",
        "user-agent": "fake-agent",
      },
    });
  });

  it("unblocks through blocked-list Bloks confirm and action handlers", async () => {
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(responseText(blockedAccountsPageHtml()))
      .mockResolvedValueOnce(responseText(blockedAccountsShellResponse()))
      .mockResolvedValueOnce(
        responseText(blockedAccountsInitialLispyReloaderResponse()),
      )
      .mockResolvedValueOnce(
        responseText(blockedAccountsConfirmUnblockResponse()),
      )
      .mockResolvedValueOnce(responseText(blockedAccountsUnblockResponse()));

    await expect(
      executeBlockedMutation({
        action: "unblock",
        userId: "555",
        cookieHeader,
        tokens: { sessionid: "fake-session", csrftoken: "fake-csrf" },
        userAgent: "fake-agent",
        fetchImpl,
      }),
    ).resolves.toBeUndefined();

    expect(fetchImpl).toHaveBeenCalledTimes(5);
    expect(fetchImpl.mock.calls.map((call) => String(call[0]))).not.toContain(
      `${INSTAGRAM_WEB_FRIENDSHIPS_ENDPOINT_BASE}/555/unblock/`,
    );

    const confirmUrl = new URL(String(fetchImpl.mock.calls[3]?.[0]));
    expect(confirmUrl.pathname).toBe("/async/wbloks/fetch/");
    expect(confirmUrl.searchParams.get("appid")).toBe(
      INSTAGRAM_BLOCKED_ACCOUNTS_CONFIRM_UNBLOCK_APP_ID,
    );
    expect(confirmUrl.searchParams.get("type")).toBe("action");
    expect(confirmUrl.searchParams.get("__bkv")).toBe("runtime-bkv");

    const unblockUrl = new URL(String(fetchImpl.mock.calls[4]?.[0]));
    expect(unblockUrl.pathname).toBe("/async/wbloks/fetch/");
    expect(unblockUrl.searchParams.get("appid")).toBe(
      INSTAGRAM_BLOCKED_ACCOUNTS_UNBLOCK_APP_ID,
    );
    expect(unblockUrl.searchParams.get("type")).toBe("action");
    expect(unblockUrl.searchParams.get("__bkv")).toBe("runtime-bkv");

    const expectedParams = {
      container_id_of_list: 1001,
      container_id_of_rows: 1002,
      username: "eve",
      user_id: "555",
      is_auto_blocked: false,
    };
    for (const callIndex of [3, 4]) {
      expect(fetchImpl.mock.calls[callIndex]?.[1]).toMatchObject({
        method: "POST",
        headers: {
          cookie: cookieHeader,
          referer: INSTAGRAM_BLOCKED_ACCOUNTS_PAGE_URL,
          "user-agent": "fake-agent",
        },
      });
      const body = fetchImpl.mock.calls[callIndex]?.[1]?.body;
      expect(body).toBeInstanceOf(URLSearchParams);
      const form = body as URLSearchParams;
      expect(form.get("__user")).toBe("0");
      expect(form.has("av")).toBe(false);
      expect(JSON.parse(String(form.get("params")))).toEqual(expectedParams);
    }
    expect(
      (fetchImpl.mock.calls[3]?.[1]?.body as URLSearchParams).get("__req"),
    ).toBe("3");
    expect(
      (fetchImpl.mock.calls[4]?.[1]?.body as URLSearchParams).get("__req"),
    ).toBe("4");
  });

  it("fails Bloks unblock safely when confirmation lacks final action", async () => {
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(responseText(blockedAccountsPageHtml()))
      .mockResolvedValueOnce(responseText(blockedAccountsShellResponse()))
      .mockResolvedValueOnce(
        responseText(blockedAccountsInitialLispyReloaderResponse()),
      )
      .mockResolvedValueOnce(responseText(JSON.stringify({ payload: {} })));

    await expect(
      executeBlockedMutation({
        action: "unblock",
        userId: "555",
        cookieHeader,
        tokens: { sessionid: "fake-session", csrftoken: "fake-csrf" },
        fetchImpl,
      }),
    ).rejects.toThrow(
      "Instagram blocked unblock confirmation response did not expose the unblock action.",
    );
    expect(fetchImpl).toHaveBeenCalledTimes(4);
  });

  it("fails Bloks unblock safely on semantic error envelopes", async () => {
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(responseText(blockedAccountsPageHtml()))
      .mockResolvedValueOnce(responseText(blockedAccountsShellResponse()))
      .mockResolvedValueOnce(
        responseText(blockedAccountsInitialLispyReloaderResponse()),
      )
      .mockResolvedValueOnce(
        responseText(
          `for (;;);${JSON.stringify({
            error: 1,
            errorSummary: "raw server summary",
          })}`,
        ),
      );

    await expect(
      executeBlockedMutation({
        action: "unblock",
        userId: "555",
        cookieHeader,
        tokens: { sessionid: "fake-session", csrftoken: "fake-csrf" },
        fetchImpl,
      }),
    ).rejects.toThrow(
      "Instagram blocked unblock confirmation response was an error.",
    );
    expect(fetchImpl).toHaveBeenCalledTimes(4);
  });

  it("validates numeric user id and required cookies before fetch", async () => {
    const fetchImpl = vi.fn<typeof fetch>();

    await expect(
      executeBlockedMutation({
        action: "block",
        userId: "@alice",
        cookieHeader,
        tokens: { sessionid: "fake-session", csrftoken: "fake-csrf" },
        fetchImpl,
      }),
    ).rejects.toThrow("Blocked user id must be numeric.");

    await expect(
      executeBlockedMutation({
        action: "unblock",
        userId: "12345",
        cookieHeader: "csrftoken=fake-csrf",
        tokens: { csrftoken: "fake-csrf" },
        fetchImpl,
      }),
    ).rejects.toThrow(
      "Blocked user mutation requires cookies containing sessionid.",
    );

    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("reports non-ok responses with HTTP status only", async () => {
    const fetchImpl = vi.fn<typeof fetch>(async () =>
      responseJson({ secret: "raw" }, 429),
    );

    await expect(
      executeBlockedMutation({
        action: "block",
        userId: "12345",
        cookieHeader,
        tokens: { sessionid: "fake-session", csrftoken: "fake-csrf" },
        fetchImpl,
      }),
    ).rejects.toThrow("Instagram block POST failed with HTTP 429.");
  });
});

describe("fetchBlockedAccounts", () => {
  it("bootstraps runtime Bloks params and posts the blocked-list request", async () => {
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(responseText(blockedAccountsPageHtml()))
      .mockResolvedValueOnce(
        responseText(
          `for (;;);${JSON.stringify({
            layout: {
              bloks_payload: {
                tree: {
                  users: [
                    {
                      pk: 111,
                      username: "alice",
                      full_name: "Alice Example",
                      is_private: true,
                      is_verified: false,
                      email: "secret@example.com",
                      phone_number: "+15555555555",
                      profile_pic_url: "https://example.com/private.jpg",
                    },
                  ],
                },
              },
            },
          })}`,
        ),
      );

    const result = await fetchBlockedAccounts({
      cookieHeader,
      tokens: {
        sessionid: "fake-session",
        csrftoken: "fake-csrf",
        dsUserId: "12345",
      },
      userAgent: "fake-agent",
      fetchImpl,
    });

    expect(result).toEqual({
      users: [
        {
          userId: "111",
          username: "alice",
          fullName: "Alice Example",
          isPrivate: true,
          isVerified: false,
        },
      ],
    });
    expect(JSON.stringify(result)).not.toContain("secret@example.com");
    expect(JSON.stringify(result)).not.toContain("+15555555555");
    expect(JSON.stringify(result)).not.toContain("private.jpg");

    expect(fetchImpl).toHaveBeenCalledTimes(2);
    expect(fetchImpl.mock.calls[0]?.[0]).toBe(
      INSTAGRAM_BLOCKED_ACCOUNTS_PAGE_URL,
    );
    expect(fetchImpl.mock.calls[0]?.[1]).toMatchObject({
      method: "GET",
      headers: {
        cookie: cookieHeader,
        "x-csrftoken": "fake-csrf",
        "user-agent": "fake-agent",
      },
    });

    const postUrl = new URL(String(fetchImpl.mock.calls[1]?.[0]));
    expect(postUrl.pathname).toBe("/async/wbloks/fetch/");
    expect(postUrl.searchParams.get("appid")).toBe(
      INSTAGRAM_BLOCKED_ACCOUNTS_APP_ID,
    );
    expect(postUrl.searchParams.get("type")).toBe("app");
    expect(postUrl.searchParams.get("__bkv")).toBe("runtime-bkv");
    expect(fetchImpl.mock.calls[1]?.[1]).toMatchObject({
      method: "POST",
      headers: {
        cookie: cookieHeader,
        "content-type": "application/x-www-form-urlencoded;charset=UTF-8",
        referer: INSTAGRAM_BLOCKED_ACCOUNTS_PAGE_URL,
        "x-asbd-id": "359341",
        "x-csrftoken": "fake-csrf",
        "x-fb-lsd": "fake-lsd-token",
        "x-ig-app-id": "936619743392459",
        "x-ig-www-claim": "0",
        "user-agent": "fake-agent",
      },
    });

    const body = fetchImpl.mock.calls[1]?.[1]?.body;
    expect(body).toBeInstanceOf(URLSearchParams);
    const form = body as URLSearchParams;
    expect(form.get("params")).toBe("{}");
    expect(form.get("__user")).toBe("0");
    expect(form.get("__rev")).toBe("987654");
    expect(form.get("__hsi")).toBe("123456789");
    expect(form.get("__spin_r")).toBe("7654321");
    expect(form.get("__spin_b")).toBe("trunk");
    expect(form.get("__spin_t")).toBe("2222222222");
    expect(form.get("__req")).toBe("1");
    expect(form.get("__dyn")).toBe("04ewKw");
    expect(form.get("__csr")).toBe("fAw");
    expect(form.get("__hsdp")).toBe("0960428");
    expect(form.get("__hblp")).toBe("298");
    expect(form.get("__sjsp")).toBe("1m");
    expect(form.get("__crn")).toBe("fake-crn");
    expect(form.get("__hs")).toBe("fake-haste-session");
    expect(form.get("__ccg")).toBe("EXCELLENT");
    expect(form.has("av")).toBe(false);
    expect(form.get("lsd")).toBe("fake-lsd-token");
    expect(form.get("fb_dtsg")).toBe("fake-fb-dtsg-token");
    expect(form.get("jazoest")).toBe("fake-jazoest-token");
    expect([...form.values()].join("&")).not.toContain(":145,1178");
    expect([...form.values()].join("&")).not.toContain(":8,13");
    expect([...form.values()].join("&")).not.toContain(":21");
    expect([...form.values()].join("&")).not.toContain(":3,10,5");
  });

  it("uses the shared default user agent for list bootstrap requests", async () => {
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(responseText(blockedAccountsPageHtml()))
      .mockResolvedValueOnce(responseText(JSON.stringify({ users: [] })));

    await expect(
      fetchBlockedAccounts({
        cookieHeader,
        tokens: {
          sessionid: "fake-session",
          csrftoken: "fake-csrf",
          dsUserId: "12345",
        },
        fetchImpl,
      }),
    ).resolves.toEqual({ users: [] });

    expect(fetchImpl.mock.calls[0]?.[1]).toMatchObject({
      headers: { "user-agent": DEFAULT_USER_AGENT },
    });
    expect(fetchImpl.mock.calls[1]?.[1]).toMatchObject({
      headers: { "user-agent": DEFAULT_USER_AGENT },
    });
  });

  it("normalizes guarded Bloks JSON before parsing blocked accounts", async () => {
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(responseText(blockedAccountsPageHtml()))
      .mockResolvedValueOnce(
        responseText(
          `\n  for ( ; ; );  ${JSON.stringify({
            payload: {
              layout: {
                bloks_payload: {
                  tree: {
                    users: [
                      {
                        id: "777",
                        username: "gina",
                        full_name: "Gina Example",
                        is_private: false,
                        is_verified: true,
                        email: "hidden@example.com",
                      },
                    ],
                  },
                },
              },
            },
          })}`,
        ),
      );

    await expect(
      fetchBlockedAccounts({
        cookieHeader,
        tokens: { sessionid: "fake-session", csrftoken: "fake-csrf" },
        fetchImpl,
      }),
    ).resolves.toEqual({
      users: [
        {
          userId: "777",
          username: "gina",
          fullName: "Gina Example",
          isPrivate: false,
          isVerified: true,
        },
      ],
    });
  });

  it("parses account records embedded in Bloks script strings", async () => {
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(responseText(blockedAccountsPageHtml()))
      .mockResolvedValueOnce(
        responseText(
          JSON.stringify({
            layout: {
              bloks_payload: {
                tree: {
                  props: {
                    on_bind:
                      '(bk.action.array.Make, (bk.action.map.Make, "pk", (bk.action.i32.Const, 222), "username", "bob", "full_name", "Bob Example", "is_private", false, "is_verified", true, "profile_pic_url", "https://example.com/bob.jpg"))',
                  },
                },
              },
            },
          }),
        ),
      );

    await expect(
      fetchBlockedAccounts({
        cookieHeader,
        tokens: {
          sessionid: "fake-session",
          csrftoken: "fake-csrf",
          dsUserId: "12345",
        },
        fetchImpl,
      }),
    ).resolves.toEqual({
      users: [
        {
          userId: "222",
          username: "bob",
          fullName: "Bob Example",
          isPrivate: false,
          isVerified: true,
        },
      ],
    });
  });

  it("uses the shared default user agent for blocked-list reloader requests", async () => {
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(responseText(blockedAccountsPageHtml()))
      .mockResolvedValueOnce(responseText(blockedAccountsShellResponse()))
      .mockResolvedValueOnce(
        responseText(blockedAccountsInitialLispyReloaderResponse()),
      );

    await fetchBlockedAccounts({
      cookieHeader,
      tokens: {
        sessionid: "fake-session",
        csrftoken: "fake-csrf",
        dsUserId: "12345",
      },
      fetchImpl,
    });

    expect(fetchImpl.mock.calls[0]?.[1]?.headers).toMatchObject({
      "user-agent": DEFAULT_USER_AGENT,
    });
    expect(fetchImpl.mock.calls[1]?.[1]?.headers).toMatchObject({
      "user-agent": DEFAULT_USER_AGENT,
    });
    expect(fetchImpl.mock.calls[2]?.[1]?.headers).toMatchObject({
      "user-agent": DEFAULT_USER_AGENT,
    });
  });

  it("follows the blocked-accounts reloader action embedded in the entrypoint shell", async () => {
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(responseText(blockedAccountsPageHtml()))
      .mockResolvedValueOnce(responseText(blockedAccountsShellResponse()))
      .mockResolvedValueOnce(
        responseText(
          JSON.stringify({
            payload: {
              layout: {
                bloks_payload: {
                  tree: {
                    rows: [
                      {
                        pk: 333,
                        username: "carol",
                        full_name: "Carol Example",
                        is_private: false,
                        is_verified: true,
                        email: "secret@example.com",
                        phone_number: "+15555555555",
                        profile_pic_url: "https://example.com/private.jpg",
                      },
                    ],
                  },
                },
              },
            },
          }),
        ),
      );

    await expect(
      fetchBlockedAccounts({
        cookieHeader,
        tokens: {
          sessionid: "fake-session",
          csrftoken: "fake-csrf",
          dsUserId: "12345",
        },
        userAgent: "fake-agent",
        fetchImpl,
      }),
    ).resolves.toEqual({
      users: [
        {
          userId: "333",
          username: "carol",
          fullName: "Carol Example",
          isPrivate: false,
          isVerified: true,
        },
      ],
    });

    expect(fetchImpl).toHaveBeenCalledTimes(3);
    const reloaderUrl = new URL(String(fetchImpl.mock.calls[2]?.[0]));
    expect(reloaderUrl.pathname).toBe("/async/wbloks/fetch/");
    expect(reloaderUrl.searchParams.get("appid")).toBe(
      INSTAGRAM_BLOCKED_ACCOUNTS_RELOADER_APP_ID,
    );
    expect(reloaderUrl.searchParams.get("type")).toBe("action");
    expect(reloaderUrl.searchParams.get("__bkv")).toBe("runtime-bkv");

    const reloaderBody = fetchImpl.mock.calls[2]?.[1]?.body;
    expect(reloaderBody).toBeInstanceOf(URLSearchParams);
    expect(
      JSON.parse(String((reloaderBody as URLSearchParams).get("params"))),
    ).toEqual({
      container_id_of_list: 1001,
      container_id_of_rows: 1002,
    });
    expect((reloaderBody as URLSearchParams).get("__req")).toBe("2");
    expect((reloaderBody as URLSearchParams).get("__user")).toBe("0");
    expect((reloaderBody as URLSearchParams).get("__dyn")).toBe("04ewKw");
    expect((reloaderBody as URLSearchParams).get("__csr")).toBe("fAw");
    expect((reloaderBody as URLSearchParams).get("__hsdp")).toBe("0960428");
    expect((reloaderBody as URLSearchParams).get("__hblp")).toBe("298");
    expect((reloaderBody as URLSearchParams).get("__sjsp")).toBe("1m");
    expect((reloaderBody as URLSearchParams).get("__crn")).toBe("fake-crn");
    expect((reloaderBody as URLSearchParams).has("av")).toBe(false);
    expect(fetchImpl.mock.calls[2]?.[1]).toMatchObject({
      headers: { "user-agent": "fake-agent" },
    });
    expect(
      [...(reloaderBody as URLSearchParams).values()].join("&"),
    ).not.toContain(":145,1178");
    expect(
      [...(reloaderBody as URLSearchParams).values()].join("&"),
    ).not.toContain(":8,13");
    expect(
      [...(reloaderBody as URLSearchParams).values()].join("&"),
    ).not.toContain(":21");
  });

  it("follows the blocked-accounts reloader inside noisy shell Bloks syntax", async () => {
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(responseText(blockedAccountsPageHtml()))
      .mockResolvedValueOnce(responseText(blockedAccountsNoisyShellResponse()))
      .mockResolvedValueOnce(
        responseText(blockedAccountsInitialLispyReloaderResponse()),
      );

    const result = await fetchBlockedAccounts({
      cookieHeader,
      tokens: {
        sessionid: "fake-session",
        csrftoken: "fake-csrf",
        dsUserId: "12345",
      },
      fetchImpl,
    });

    expect(result.users).toHaveLength(2);
    expect(result.users[0]).toMatchObject({
      userId: "555",
      username: "eve",
      fullName: "Eve Example",
    });
    expect(fetchImpl).toHaveBeenCalledTimes(3);
    const reloaderUrl = new URL(String(fetchImpl.mock.calls[2]?.[0]));
    expect(reloaderUrl.searchParams.get("appid")).toBe(
      INSTAGRAM_BLOCKED_ACCOUNTS_RELOADER_APP_ID,
    );
    expect(reloaderUrl.searchParams.get("type")).toBe("action");
  });

  it("posts only scalar params from the blocked-accounts reloader action", async () => {
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(responseText(blockedAccountsPageHtml()))
      .mockResolvedValueOnce(
        responseText(blockedAccountsMixedReloaderParamsShellResponse()),
      )
      .mockResolvedValueOnce(
        responseText(blockedAccountsInitialLispyReloaderResponse()),
      );

    await fetchBlockedAccounts({
      cookieHeader,
      tokens: { sessionid: "fake-session", csrftoken: "fake-csrf" },
      fetchImpl,
    });

    expect(fetchImpl).toHaveBeenCalledTimes(3);
    const reloaderBody = fetchImpl.mock.calls[2]?.[1]?.body;
    expect(reloaderBody).toBeInstanceOf(URLSearchParams);
    const form = reloaderBody as URLSearchParams;
    expect(JSON.parse(String(form.get("params")))).toEqual({
      container_id_of_list: 1001,
      container_id_of_rows: "rows-1002",
      include_suggestions: false,
    });
    expect(form.get("__req")).toBe("2");
    expect(form.get("__user")).toBe("0");
    expect(form.has("av")).toBe(false);
  });

  it("parses blocked account fields split across nested Bloks row components", async () => {
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(responseText(blockedAccountsPageHtml()))
      .mockResolvedValueOnce(responseText(blockedAccountsShellResponse()))
      .mockResolvedValueOnce(
        responseText(
          JSON.stringify({
            payload: {
              layout: {
                bloks_payload: {
                  tree: {
                    children: [
                      {
                        component: "blocked_account_row",
                        data: {
                          profile: {
                            user: {
                              pk_id: "444",
                              is_private: true,
                              is_verified: false,
                              email: "secret@example.com",
                              phone_number: "+15555555555",
                              profile_pic_url:
                                "https://example.com/private.jpg",
                            },
                          },
                          text: {
                            primary: { username: "dora" },
                            secondary: { full_name: "Dora Example" },
                          },
                        },
                      },
                    ],
                  },
                },
              },
            },
          }),
        ),
      );

    await expect(
      fetchBlockedAccounts({
        cookieHeader,
        tokens: { sessionid: "fake-session", csrftoken: "fake-csrf" },
        fetchImpl,
      }),
    ).resolves.toEqual({
      users: [
        {
          userId: "444",
          username: "dora",
          fullName: "Dora Example",
          isPrivate: true,
          isVerified: false,
        },
      ],
    });
  });

  it("parses blocked account rows from reloader initial_lispy maps", async () => {
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(responseText(blockedAccountsPageHtml()))
      .mockResolvedValueOnce(responseText(blockedAccountsShellResponse()))
      .mockResolvedValueOnce(
        responseText(blockedAccountsInitialLispyReloaderResponse()),
      );

    const result = await fetchBlockedAccounts({
      cookieHeader,
      tokens: { sessionid: "fake-session", csrftoken: "fake-csrf" },
      fetchImpl,
    });

    expect(result).toEqual({
      users: [
        {
          userId: "555",
          username: "eve",
          fullName: "Eve Example",
          isVerified: true,
        },
        {
          userId: "666",
          username: "frank",
          fullName: "Frank Example",
          isVerified: false,
        },
      ],
    });
    expect(JSON.stringify(result)).not.toContain("eve-private.jpg");
    expect(JSON.stringify(result)).not.toContain("frank-private.jpg");
    expect(JSON.stringify(result)).not.toContain("is_auto_blocked");
  });

  it("validates required cookies and runtime Bloks version before the list POST", async () => {
    const fetchImpl = vi.fn<typeof fetch>();

    await expect(
      fetchBlockedAccounts({
        cookieHeader: "csrftoken=fake-csrf",
        tokens: { csrftoken: "fake-csrf" },
        fetchImpl,
      }),
    ).rejects.toThrow("Blocked list requires cookies containing sessionid.");

    await expect(
      fetchBlockedAccounts({
        cookieHeader: "sessionid=fake-session",
        tokens: { sessionid: "fake-session" },
        fetchImpl,
      }),
    ).rejects.toThrow("Blocked list requires cookies containing csrftoken.");
    expect(fetchImpl).not.toHaveBeenCalled();

    const pageOnlyFetch = vi.fn<typeof fetch>(async () =>
      responseText("<html></html>"),
    );
    await expect(
      fetchBlockedAccounts({
        cookieHeader,
        tokens: { sessionid: "fake-session", csrftoken: "fake-csrf" },
        fetchImpl: pageOnlyFetch,
      }),
    ).rejects.toThrow(
      "Instagram blocked accounts page did not expose a WebBloks version id.",
    );
    expect(pageOnlyFetch).toHaveBeenCalledOnce();
  });

  it("reports blocked-list HTTP and JSON failures without response bodies", async () => {
    const getFailureFetch = vi.fn<typeof fetch>(async () =>
      responseText("raw-secret", 403),
    );
    await expect(
      fetchBlockedAccounts({
        cookieHeader,
        tokens: { sessionid: "fake-session", csrftoken: "fake-csrf" },
        fetchImpl: getFailureFetch,
      }),
    ).rejects.toThrow(
      "Instagram blocked accounts page GET failed with HTTP 403.",
    );

    const postFailureFetch = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(responseText(blockedAccountsPageHtml()))
      .mockResolvedValueOnce(responseText("raw-response-secret", 429));
    await expect(
      fetchBlockedAccounts({
        cookieHeader,
        tokens: { sessionid: "fake-session", csrftoken: "fake-csrf" },
        fetchImpl: postFailureFetch,
      }),
    ).rejects.toThrow("Instagram blocked list POST failed with HTTP 429.");

    const jsonFailureFetch = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(responseText(blockedAccountsPageHtml()))
      .mockResolvedValueOnce(responseText("not-json-secret"));
    await expect(
      fetchBlockedAccounts({
        cookieHeader,
        tokens: { sessionid: "fake-session", csrftoken: "fake-csrf" },
        fetchImpl: jsonFailureFetch,
      }),
    ).rejects.toThrow("Instagram blocked list response was not valid JSON.");

    const errorEnvelopeFetch = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(responseText(blockedAccountsPageHtml()))
      .mockResolvedValueOnce(
        responseText(
          `for (;;);${JSON.stringify({
            error: 1,
            errorSummary: "raw server summary",
            errorDescription: "raw server description",
          })}`,
        ),
      );
    let errorEnvelopeError: unknown;
    try {
      await fetchBlockedAccounts({
        cookieHeader,
        tokens: { sessionid: "fake-session", csrftoken: "fake-csrf" },
        fetchImpl: errorEnvelopeFetch,
      });
    } catch (error) {
      errorEnvelopeError = error;
    }
    expect(errorEnvelopeError).toBeInstanceOf(Error);
    expect((errorEnvelopeError as Error).message).toBe(
      "Instagram blocked list response was an error.",
    );
    expect((errorEnvelopeError as Error).message).not.toContain("raw server");
  });
});

describe("formatBlockedAccounts", () => {
  it("prints relationship-style blocked output", () => {
    expect(
      formatBlockedAccounts({
        users: [
          {
            userId: "111",
            username: "alice",
            fullName: "Alice Example",
            isPrivate: true,
            isVerified: true,
          },
        ],
      }),
    ).toBe(
      "blocked for current user\ncount: 1\n1. @alice (Alice Example) user_id: 111 [private] [verified]",
    );

    expect(formatBlockedAccounts({ users: [] })).toBe(
      "blocked for current user\ncount: 0\nNo blocked accounts found.",
    );
  });
});

function responseJson(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
  });
}

function responseText(body: string, status = 200): Response {
  return new Response(body, { status });
}

function responseWithForbiddenJson(): Response {
  return new Response("", { status: 200 });
}

function blockedAccountsPageHtml(): string {
  const scheduledServerJsPayload = {
    require: [
      [
        "ScheduledServerJS",
        "handle",
        null,
        [
          {
            __bbox: {
              define: [
                ["SiteData", [], {}, 317],
                ["CurrentUserInitialData", [], {}, 270],
                ["NoIndex", [], {}, -1],
              ],
            },
          },
        ],
      ],
    ],
  };
  const bootloaderPayload = {
    require: [
      [
        "Bootloader",
        "handlePayload",
        null,
        [
          {
            rsrcMap: {
              hashA: { type: "css", c: 1, p: ":3,10,5" },
              hashB: { type: "js", c: 0, p: ":7,9" },
            },
            indexUpgrades: {
              __hsdp: ":145,1178",
              __hblp: ":8,13",
              __sjsp: ":21",
            },
          },
        ],
      ],
    ],
  };

  return `
    <script>["LSD", [], {"token": "fake-lsd-token"}]</script>
    <script>["DTSGInitialData", [], {"token": "fake-fb-dtsg-token"}]</script>
    <script src="/async/example/?jazoest=fake-jazoest-token"></script>
    <script>["WebBloksVersioningID", [], {"versioningID": "runtime-bkv"}]</script>
    <script>{"client_revision": 987654, "hsi": "123456789", "__spin_r": 7654321, "__spin_b": "trunk", "__spin_t": 2222222222, "__crn": "fake-crn", "haste_session": "fake-haste-session", "connectionClass": "EXCELLENT"}</script>
    <script type="application/json" data-sjs>${JSON.stringify(scheduledServerJsPayload)}</script>
    <script type="application/json" data-sjs>${JSON.stringify(bootloaderPayload)}</script>
  `;
}

function blockedAccountsShellResponse(): string {
  return `for (;;);${JSON.stringify({
    payload: {
      layout: {
        bloks_payload: {
          tree: {
            extensions: [
              {
                "bk.components.VisibilityExtension": {
                  on_appear:
                    '(bk.action.bloks.AsyncActionWithDataManifest, "com.instagram.portable_settings.blocked_accounts.blocked_accounts_reloader", (bk.action.map.Make, (bk.action.array.Make, "container_id_of_list", "container_id_of_rows"), (bk.action.array.Make, (bk.action.i32.Const, 1001), (bk.action.i32.Const, 1002))), (bk.action.core.FuncConst, null))',
                },
              },
            ],
          },
        },
      },
    },
  })}`;
}

function blockedAccountsNoisyShellResponse(): string {
  return `for (;;);${JSON.stringify({
    payload: {
      layout: {
        bloks_payload: {
          tree: {
            extensions: [
              {
                "bk.components.VisibilityExtension": {
                  on_appear: [
                    "(bk.action.unsupported.Before, @bad,",
                    '(bk.action.bloks.AsyncActionWithDataManifest, "com.instagram.portable_settings.blocked_accounts.blocked_accounts_reloader", (bk.action.map.Make, (bk.action.array.Make, "container_id_of_list", "container_id_of_rows"), (bk.action.array.Make, (bk.action.i32.Const, 1001), (bk.action.i32.Const, 1002))), (bk.action.core.FuncConst, null))',
                    ",(bk.action.unsupported.After, @bad",
                  ].join(" "),
                },
              },
            ],
          },
        },
      },
    },
  })}`;
}

function blockedAccountsMixedReloaderParamsShellResponse(): string {
  return `for (;;);${JSON.stringify({
    payload: {
      layout: {
        bloks_payload: {
          tree: {
            extensions: [
              {
                "bk.components.VisibilityExtension": {
                  on_appear:
                    '(bk.action.bloks.AsyncActionWithDataManifest, "com.instagram.portable_settings.blocked_accounts.blocked_accounts_reloader", (bk.action.map.Make, (bk.action.array.Make, "container_id_of_list", "container_id_of_rows", "include_suggestions", "ignored_array", "ignored_object", "ignored_null"), (bk.action.array.Make, (bk.action.i32.Const, 1001), "rows-1002", (bk.action.bool.Const, false), (bk.action.array.Make, "nested"), (bk.action.map.Make, "nested", "value"), (bk.action.core.FuncConst, null))), (bk.action.core.FuncConst, null))',
                },
              },
            ],
          },
        },
      },
    },
  })}`;
}

function blockedAccountsInitialLispyReloaderResponse(): string {
  const initialLispy = [
    "(bk.action.array.Make",
    '(bk.action.map.Make, (bk.action.array.Make, "user_id", "username", "secondary_text", "is_verified", "profile_pic_url", "is_auto_blocked"), (bk.action.array.Make, "555", "eve", "Eve Example", (bk.action.bool.Const, true), "https://example.com/eve-private.jpg", (bk.action.bool.Const, false)))',
    '(bk.action.map.Make, (bk.action.array.Make, "user_id", "username", "secondary_text", "is_verified", "profile_pic_url", "is_auto_blocked"), (bk.action.array.Make, "666", "frank", "Frank Example", (bk.action.bool.Const, false), "https://example.com/frank-private.jpg", (bk.action.bool.Const, true)))',
    "(bk.action.unsupported.Make, @unsupported",
  ].join(", ");

  return JSON.stringify({
    payload: {
      layout: {
        bloks_payload: {
          data: [
            {
              data: {
                initial_lispy: initialLispy,
              },
            },
          ],
        },
      },
    },
  });
}

function blockedAccountsConfirmUnblockResponse(): string {
  return `for (;;);${JSON.stringify({
    payload: {
      layout: {
        bloks_payload: {
          tree: {
            "bk.components.internal.Action": {
              handler:
                '(bk.action.bloks.AsyncActionWithDataManifest, "com.instagram.portable_settings.blocked_accounts.unblock_action_handler", (bk.action.map.Make, (bk.action.array.Make, "container_id_of_list", "container_id_of_rows", "username", "user_id", "is_auto_blocked"), (bk.action.array.Make, (bk.action.i32.Const, 1001), (bk.action.i32.Const, 1002), "eve", (bk.action.i64.Const, 555), (bk.action.bool.Const, false))), (bk.action.core.FuncConst, null))',
            },
          },
        },
      },
    },
  })}`;
}

function blockedAccountsUnblockResponse(): string {
  return `for (;;);${JSON.stringify({
    payload: {
      layout: {
        bloks_payload: {
          tree: {
            "bk.components.internal.Action": {
              handler:
                '(bk.action.bloks.AsyncActionWithDataManifest, "com.instagram.portable_settings.blocked_accounts.blocked_accounts_reloader", (bk.action.map.Make, (bk.action.array.Make, "container_id_of_list", "container_id_of_rows"), (bk.action.array.Make, (bk.action.i32.Const, 1001), (bk.action.i32.Const, 1002))), (bk.action.core.FuncConst, null))',
            },
          },
        },
      },
    },
  })}`;
}
