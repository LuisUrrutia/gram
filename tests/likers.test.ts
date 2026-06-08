import { describe, expect, it, vi } from "vitest";
import {
  type PostLikersResult,
  fetchAllPostLikers,
  fetchPostLikers,
  formatPostLikers,
  resolveInstagramPostMediaId,
  resolveInstagramPostReference,
} from "../src/lib/likers.js";

describe("post likers extraction", () => {
  it("fetches post likers through GraphQL variables and browser-like headers", async () => {
    const fetchImpl = vi.fn<typeof fetch>(async () =>
      responseJson({
        data: {
          xdt_api__v1__likes__media_id__likers: {
            count: 1,
            users: [{ id: "111", username: "alice" }],
          },
        },
        follow_ranking_token: "ignored-token",
      }),
    );

    const result = await fetchPostLikers({
      mediaId: "3901202929409902105",
      shortcode: "DYj22UUMMYZ",
      limit: 20,
      cookieHeader: "sessionid=fake-session; csrftoken=fake-csrf",
      tokens: {
        sessionid: "fake-session",
        csrftoken: "fake-csrf",
        lsd: "fake-lsd",
        fbDtsg: "fake-fb-dtsg",
        jazoest: "fake-jazoest",
      },
      userAgent: "Mozilla/5.0 custom-agent",
      fetchImpl,
    });

    expect(result).toEqual({
      mediaId: "3901202929409902105",
      totalCount: 1,
      users: [{ userId: "111", username: "alice" }],
    });
    expect(fetchImpl).toHaveBeenCalledOnce();
    expect(fetchImpl.mock.calls[0]?.[0]).toBe(
      "https://www.instagram.com/api/graphql",
    );
    expect(fetchImpl.mock.calls[0]?.[1]?.method).toBe("POST");
    expect(fetchImpl.mock.calls[0]?.[1]?.headers).toMatchObject({
      accept: "*/*",
      "content-type": "application/x-www-form-urlencoded",
      cookie: "sessionid=fake-session; csrftoken=fake-csrf",
      origin: "https://www.instagram.com",
      referer: "https://www.instagram.com/",
      "user-agent": "Mozilla/5.0 custom-agent",
      "x-csrftoken": "fake-csrf",
      "x-fb-lsd": "fake-lsd",
      "x-ig-app-id": "936619743392459",
      "x-requested-with": "XMLHttpRequest",
    });
    const body = readPostLikersBody(fetchImpl);
    expect(body.get("doc_id")).toBe("24452425501069647");
    expect(body.get("variables")).toBe(
      JSON.stringify({ id: "3901202929409902105" }),
    );
    expect(body.get("lsd")).toBe("fake-lsd");
    expect(body.get("fb_dtsg")).toBe("fake-fb-dtsg");
    expect(body.get("jazoest")).toBe("fake-jazoest");
    expect(body.has("query_hash")).toBe(false);
    expect(body.has("fb_api_caller_class")).toBe(false);
    expect(body.has("fb_api_req_friendly_name")).toBe(false);
    expect(readPostLikersVariables(fetchImpl)).not.toHaveProperty("shortcode");
  });

  it("rejects after before fetching with a sanitized unsupported pagination error", async () => {
    const fetchImpl = vi.fn<typeof fetch>();

    await expect(
      fetchPostLikers({
        mediaId: "3901202929409902105",
        shortcode: "DYj22UUMMYZ",
        limit: 20,
        after: "cursor-2",
        cookieHeader: "sessionid=fake-session",
        tokens: { sessionid: "fake-session" },
        fetchImpl,
      }),
    ).rejects.toThrow(
      "Instagram likers cursor pagination is not supported by the current doc_id transport.",
    );
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("reports non-JSON GraphQL responses without leaking raw HTML or secrets", async () => {
    const fetchImpl = vi.fn<typeof fetch>(async () =>
      responseJsonFailure(
        new SyntaxError(
          "Unexpected token '<', \"<!DOCTYPE \"... is not valid JSON",
        ),
      ),
    );

    let error: unknown;
    try {
      await fetchPostLikers({
        mediaId: "3901202929409902105",
        shortcode: "DYj22UUMMYZ",
        limit: 20,
        cookieHeader: "sessionid=fake-session; csrftoken=fake-csrf",
        tokens: { sessionid: "fake-session", csrftoken: "fake-csrf" },
        fetchImpl,
      });
    } catch (caught) {
      error = caught;
    }

    expect(fetchImpl).toHaveBeenCalledOnce();
    expect(error).toBeInstanceOf(Error);
    const message = error instanceof Error ? error.message : String(error);
    expect(message).toBe(
      "Instagram likers GraphQL response was not valid JSON. Instagram may have returned an HTML login, checkpoint, or rate-limit page.",
    );
    expect(message).not.toContain("Unexpected token");
    expect(message).not.toContain("<!DOCTYPE");
    expect(message).not.toContain("DYj22UUMMYZ");
    expect(message).not.toContain("3901202929409902105");
    expect(message).not.toContain("fake-session");
    expect(message).not.toContain("fake-csrf");
  });

  it("fetches all returned likers with one doc_id request and no local limit slice", async () => {
    const fetchImpl = vi.fn<typeof fetch>(async () =>
      responseJson({
        data: {
          xdt_api__v1__likes__media_id__likers: {
            count: 2,
            users: [
              { id: "111", username: "alice" },
              { id: "222", username: "bob" },
            ],
          },
        },
      }),
    );

    const result = await fetchAllPostLikers({
      mediaId: "3901202929409902105",
      shortcode: "DYj22UUMMYZ",
      limit: 1,
      cookieHeader: "sessionid=fake-session; csrftoken=fake-csrf",
      tokens: { sessionid: "fake-session", csrftoken: "fake-csrf" },
      fetchImpl,
    });

    expect(result).toEqual({
      mediaId: "3901202929409902105",
      totalCount: 2,
      users: [
        { userId: "111", username: "alice" },
        { userId: "222", username: "bob" },
      ],
    });
    expect(fetchImpl).toHaveBeenCalledOnce();
    const body = readPostLikersBody(fetchImpl);
    expect(body.get("doc_id")).toBe("24452425501069647");
    expect(readPostLikersVariables(fetchImpl)).toEqual({
      id: "3901202929409902105",
    });
    expect(body.has("query_hash")).toBe(false);
    expect(body.has("fb_api_caller_class")).toBe(false);
    expect(body.has("fb_api_req_friendly_name")).toBe(false);
    const variables = readPostLikersVariables(fetchImpl);
    expect(variables).not.toHaveProperty("after");
    expect(variables).not.toHaveProperty("max_id");
    expect(variables).not.toHaveProperty("end_cursor");
    expect(variables).not.toHaveProperty("shortcode");
  });

  it("requires a non-empty cookie header and a session cookie before fetching", async () => {
    const fetchImpl = vi.fn<typeof fetch>();

    await expect(
      fetchPostLikers({
        mediaId: "3901202929409902105",
        shortcode: "DYj22UUMMYZ",
        limit: 20,
        cookieHeader: "",
        tokens: { sessionid: "fake-session" },
        fetchImpl,
      }),
    ).rejects.toThrow("requires a Cookie header");
    expect(fetchImpl).not.toHaveBeenCalled();

    await expect(
      fetchPostLikers({
        mediaId: "3901202929409902105",
        shortcode: "DYj22UUMMYZ",
        limit: 20,
        cookieHeader: "csrftoken=fake-csrf",
        tokens: { csrftoken: "fake-csrf" },
        fetchImpl,
      }),
    ).rejects.toThrow("requires cookies containing sessionid");
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it.each(["", "abc123", "ABC_def-123", "12/34", "123.45"])(
    "rejects invalid internal media PKs before fetching: %s",
    async (mediaId) => {
      const fetchImpl = vi.fn<typeof fetch>();

      await expect(
        fetchPostLikers({
          mediaId,
          shortcode: "DYj22UUMMYZ",
          limit: 20,
          cookieHeader: "sessionid=fake-session",
          tokens: { sessionid: "fake-session" },
          fetchImpl,
        }),
      ).rejects.toThrow(/media pk/i);
      expect(fetchImpl).not.toHaveBeenCalled();
    },
  );

  it.each(["123", "3901202929409902105"])(
    "accepts numeric internal media PKs: %s",
    async (mediaId) => {
      const fetchImpl = vi.fn<typeof fetch>(async () =>
        responseJson({
          data: {
            xdt_api__v1__likes__media_id__likers: { users: [] },
          },
        }),
      );

      await fetchPostLikers({
        mediaId,
        shortcode: "DYj22UUMMYZ",
        limit: 1,
        cookieHeader: "sessionid=fake-session",
        tokens: { sessionid: "fake-session" },
        fetchImpl,
      });

      expect(fetchImpl).toHaveBeenCalledOnce();
    },
  );

  it("reports malformed GraphQL response shape without leaking raw payload details", async () => {
    const fetchImpl = vi.fn<typeof fetch>(async () =>
      responseJson({
        data: {
          unexpected_field: {
            users: [{ id: "111", username: "alice" }],
          },
        },
        raw_private_detail: "do-not-print",
      }),
    );

    let error: unknown;
    try {
      await fetchPostLikers({
        mediaId: "3901202929409902105",
        shortcode: "DYj22UUMMYZ",
        limit: 20,
        cookieHeader: "sessionid=fake-session; csrftoken=fake-csrf",
        tokens: { sessionid: "fake-session", csrftoken: "fake-csrf" },
        fetchImpl,
      });
    } catch (caught) {
      error = caught;
    }

    expect(error).toBeInstanceOf(Error);
    const message = error instanceof Error ? error.message : String(error);
    expect(message).toBe(
      "Instagram likers GraphQL response did not include expected likers data.",
    );
    expect(message).not.toContain("unexpected_field");
    expect(message).not.toContain("raw_private_detail");
    expect(message).not.toContain("DYj22UUMMYZ");
    expect(message).not.toContain("3901202929409902105");
    expect(message).not.toContain("fake-session");
    expect(message).not.toContain("fake-csrf");
  });

  it.each([
    ["DYj22UUMMYZ", "3901202929409902105"],
    ["https://www.instagram.com/p/DYj22UUMMYZ/", "3901202929409902105"],
    ["https://instagram.com/reel/DYj22UUMMYZ/?igsh=abc", "3901202929409902105"],
    [
      "https://www.instagram.com/tv/DYj22UUMMYZ/#comments",
      "3901202929409902105",
    ],
    ["/p/DYj22UUMMYZ/", "3901202929409902105"],
    ["/reel/DYj22UUMMYZ/", "3901202929409902105"],
    ["/tv/DYj22UUMMYZ/?utm_source=ig_web_copy_link", "3901202929409902105"],
    [
      "https://www.instagram.com/p/DB7c6O8RXICSAtDpgBzlfzT4YoEZPRA8xCnB_A0/",
      "3493513083031482882",
    ],
  ])("resolves post references locally: %s", (input, mediaId) => {
    expect(resolveInstagramPostMediaId(input)).toBe(mediaId);
  });

  it("resolves post references to shortcode and internal media PK", () => {
    expect(
      resolveInstagramPostReference("https://www.instagram.com/p/DYj22UUMMYZ/"),
    ).toEqual({
      shortcode: "DYj22UUMMYZ",
      mediaId: "3901202929409902105",
    });
  });

  it.each([
    "",
    "   ",
    " DYj22UUMMYZ",
    "DYj22UUMMYZ ",
    "DYj22UUMMYZ/extra",
    "https://example.com/p/DYj22UUMMYZ/",
    "https://www.instagram.com/explore/DYj22UUMMYZ/",
    "https://www.instagram.com/p/",
    "https://www.instagram.com/p/DYj22UUMMYZ/extra/",
    "https://www.instagram.com/p/DYj22UUMMYZ!/",
    "DYj22UUMMYZ!",
  ])("rejects invalid post references before fetching: %s", (input) => {
    expect(() => resolveInstagramPostMediaId(input)).toThrow();
  });

  it("validates limit as an integer from 1 to 100 and slices returned users to the limit", async () => {
    const fetchImpl = vi.fn<typeof fetch>(async () =>
      responseJson({
        data: {
          xdt_api__v1__likes__media_id__likers: {
            users: [
              { pk: "111", username: "alice" },
              { pk_id: "222", username: "bob" },
              { id: "333", username: "carol" },
            ],
          },
        },
      }),
    );

    await expect(
      fetchPostLikers({
        mediaId: "3901202929409902105",
        shortcode: "DYj22UUMMYZ",
        limit: 2,
        cookieHeader: "sessionid=fake-session",
        tokens: { sessionid: "fake-session" },
        fetchImpl,
      }),
    ).resolves.toEqual({
      mediaId: "3901202929409902105",
      users: [
        { userId: "111", username: "alice" },
        { userId: "222", username: "bob" },
      ],
    });
    expect(fetchImpl).toHaveBeenCalledOnce();

    const invalidLimitFetch = vi.fn<typeof fetch>();
    await expect(
      fetchPostLikers({
        mediaId: "3901202929409902105",
        shortcode: "DYj22UUMMYZ",
        limit: 0,
        cookieHeader: "sessionid=fake-session",
        tokens: { sessionid: "fake-session" },
        fetchImpl: invalidLimitFetch,
      }),
    ).rejects.toThrow(/1 to 100/);
    await expect(
      fetchPostLikers({
        mediaId: "3901202929409902105",
        shortcode: "DYj22UUMMYZ",
        limit: 1.5,
        cookieHeader: "sessionid=fake-session",
        tokens: { sessionid: "fake-session" },
        fetchImpl: invalidLimitFetch,
      }),
    ).rejects.toThrow(/1 to 100/);
    await expect(
      fetchPostLikers({
        mediaId: "3901202929409902105",
        shortcode: "DYj22UUMMYZ",
        limit: 101,
        cookieHeader: "sessionid=fake-session",
        tokens: { sessionid: "fake-session" },
        fetchImpl: invalidLimitFetch,
      }),
    ).rejects.toThrow(/1 to 100/);
    expect(invalidLimitFetch).not.toHaveBeenCalled();
  });

  it("parses user ids from pk, pk_id, id, and user_id while skipping malformed entries", async () => {
    const fetchImpl = vi.fn<typeof fetch>(async () =>
      responseJson({
        data: {
          xdt_api__v1__likes__media_id__likers: {
            users: [
              {
                pk: 111,
                username: "alice",
                full_name: "Alice Example",
                is_private: true,
                is_verified: true,
                profile_pic_url: "https://example.com/private.jpg",
                email: "secret@example.com",
                phone_number: "+15555555555",
              },
              {
                pk_id: "222",
                username: "bob",
                full_name: "Bob Example",
                is_private: false,
                is_verified: false,
              },
              { id: "333", username: "carol" },
              { user_id: 444, username: "dave" },
              null,
              [],
              { username: "missing-id" },
              { pk: 555 },
            ],
          },
        },
      }),
    );

    const result = await fetchPostLikers({
      mediaId: "3901202929409902105",
      shortcode: "DYj22UUMMYZ",
      limit: 10,
      cookieHeader: "sessionid=fake-session",
      tokens: { sessionid: "fake-session" },
      fetchImpl,
    });

    expect(result.users).toEqual([
      {
        userId: "111",
        username: "alice",
        fullName: "Alice Example",
        isPrivate: true,
        isVerified: true,
      },
      {
        userId: "222",
        username: "bob",
        fullName: "Bob Example",
        isPrivate: false,
        isVerified: false,
      },
      { userId: "333", username: "carol" },
      { userId: "444", username: "dave" },
    ]);
  });

  it("converts numeric count to a safe totalCount", async () => {
    const fetchImpl = vi.fn<typeof fetch>(async () =>
      responseJson({
        data: {
          xdt_api__v1__likes__media_id__likers: {
            count: 19,
            users: [{ pk: 111, username: "alice" }],
          },
        },
      }),
    );

    const result = await fetchPostLikers({
      mediaId: "3901202929409902105",
      shortcode: "DYj22UUMMYZ",
      limit: 10,
      cookieHeader: "sessionid=fake-session",
      tokens: { sessionid: "fake-session" },
      fetchImpl,
    });

    expect(result.totalCount).toBe(19);
    expect(result.users).toHaveLength(1);
  });

  it("omits totalCount when the xdt count is absent", async () => {
    const fetchImpl = vi.fn<typeof fetch>(async () =>
      responseJson({
        data: {
          xdt_api__v1__likes__media_id__likers: {
            users: [{ pk: 111, username: "alice" }],
          },
        },
      }),
    );

    const result = await fetchPostLikers({
      mediaId: "3901202929409902105",
      shortcode: "DYj22UUMMYZ",
      limit: 10,
      cookieHeader: "sessionid=fake-session",
      tokens: { sessionid: "fake-session" },
      fetchImpl,
    });

    expect(result.totalCount).toBeUndefined();
    expect(result.users).toHaveLength(1);
  });

  it("normalizes long share-style URL segments to their canonical shortcode prefix", () => {
    expect(
      resolveInstagramPostReference(
        "https://www.instagram.com/p/DB7c6O8RXICSAtDpgBzlfzT4YoEZPRA8xCnB_A0/",
      ),
    ).toEqual({
      shortcode: "DB7c6O8RXIC",
      mediaId: "3493513083031482882",
    });
  });

  it("rejects bare long share-style tokens before fetching without echoing them", () => {
    const shareSegment = "DN_lcuSDWyoNLMY0nLcPAswaIeWSAm76nhlfBI0";

    let error: unknown;
    try {
      resolveInstagramPostMediaId(shareSegment);
    } catch (caught) {
      error = caught;
    }

    expect(error).toBeInstanceOf(Error);
    const message = error instanceof Error ? error.message : String(error);
    expect(message).toBe(
      "Instagram post reference must use a canonical post URL or shortcode.",
    );
    expect(message).not.toContain(shareSegment);
  });

  it("formats readable output without raw payload details or unsafe fields", () => {
    const output = formatPostLikers({
      mediaId: "3901202929409902105",
      totalCount: 2,
      users: [
        {
          userId: "111",
          username: "alice",
          fullName: "Alice Example",
          isPrivate: true,
          isVerified: true,
        },
      ],
    } as PostLikersResult);

    expect(() => JSON.parse(output)).toThrow();
    expect(output).toContain(
      "@alice (Alice Example) user_id: 111 [private] [verified]",
    );
    expect(output).not.toContain("sessionid=");
    expect(output).not.toContain("csrftoken=");
    expect(output).not.toContain("x-ig-www-claim");
    expect(output).not.toContain("profile_pic_url");
    expect(output).not.toContain("email");
    expect(output).not.toContain("phone");
    expect(output).not.toContain("follow_ranking_token");
    expect(output).not.toContain("3901202929409902105");
    expect(output).not.toContain("post likers");
    expect(output).not.toContain("To get more likers");
    expect(output).not.toContain("--after");
  });

  it("ignores follow_ranking_token for pagination and output", async () => {
    const fetchImpl = vi.fn<typeof fetch>(async () =>
      responseJson({
        data: {
          xdt_api__v1__likes__media_id__likers: {
            users: [{ pk: 111, username: "alice" }],
          },
        },
        follow_ranking_token: "next-page-token",
      }),
    );

    const result = await fetchPostLikers({
      mediaId: "3901202929409902105",
      shortcode: "DYj22UUMMYZ",
      limit: 10,
      cookieHeader: "sessionid=fake-session",
      tokens: { sessionid: "fake-session" },
      fetchImpl,
    });

    expect(fetchImpl).toHaveBeenCalledOnce();
    expect(result.users).toEqual([{ userId: "111", username: "alice" }]);
    expect(result.pageInfo).toBeUndefined();
    expect(formatPostLikers(result as PostLikersResult)).not.toContain(
      "next-page-token",
    );
  });
});

function readPostLikersVariables(
  fetchImpl: ReturnType<typeof vi.fn>,
  callIndex = 0,
): unknown {
  return JSON.parse(
    String(readPostLikersBody(fetchImpl, callIndex).get("variables")),
  );
}

function readPostLikersBody(
  fetchImpl: ReturnType<typeof vi.fn>,
  callIndex = 0,
): URLSearchParams {
  const body = fetchImpl.mock.calls[callIndex]?.[1]?.body;
  if (!(body instanceof URLSearchParams)) {
    throw new Error("Expected GraphQL body URLSearchParams.");
  }
  return body;
}

function responseJson(body: unknown): Response {
  return {
    ok: true,
    status: 200,
    json: async () => body,
  } as Response;
}

function responseJsonFailure(error: Error): Response {
  return {
    ok: true,
    status: 200,
    json: async () => {
      throw error;
    },
  } as unknown as Response;
}
