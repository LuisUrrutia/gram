import { describe, expect, it, vi } from "vitest";
import { fetchUserIdByUsername } from "../src/lib/instagramUsers.js";
import {
  fetchRelationships,
  formatRelationships,
  type RelationshipResult,
} from "../src/lib/relationships.js";

describe("relationship lookup", () => {
  it("resolves an Instagram username to safe profile metadata with a safe GET", async () => {
    const fetchImpl = vi.fn<typeof fetch>(async () =>
      responseJson({
        data: {
          user: {
            id: "295964535",
            username: "dpoblete.c",
            is_private: true,
            edge_followed_by: { count: 417 },
            edge_follow: { count: 918 },
          },
        },
      }),
    );

    const profile = await fetchUserIdByUsername({
      username: "dpoblete.c",
      cookieHeader:
        "sessionid=fake-session; ds_user_id=12345678; csrftoken=fake-csrf",
      tokens: {
        sessionid: "fake-session",
        dsUserId: "12345678",
        csrftoken: "fake-csrf",
      },
      fetchImpl,
    });

    expect(profile).toEqual({
      userId: "295964535",
      username: "dpoblete.c",
      isPrivate: true,
      followersCount: 417,
      followingCount: 918,
    });
    expect(fetchImpl).toHaveBeenCalledOnce();
    expect(fetchImpl.mock.calls[0]?.[0]).toBe(
      "https://www.instagram.com/api/v1/users/web_profile_info/?username=dpoblete.c",
    );
    expect(fetchImpl.mock.calls[0]?.[1]?.method).toBe("GET");
    expect(fetchImpl.mock.calls[0]?.[1]?.headers).toMatchObject({
      accept: "*/*",
      cookie:
        "sessionid=fake-session; ds_user_id=12345678; csrftoken=fake-csrf",
      referer: "https://www.instagram.com/",
      "user-agent":
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/148.0.0.0 Safari/537.36",
      "x-csrftoken": "fake-csrf",
      "x-ig-app-id": "936619743392459",
      "x-requested-with": "XMLHttpRequest",
    });
  });

  it("returns an access-limited profile result when Instagram omits a usable id", async () => {
    const fetchImpl = vi.fn<typeof fetch>(async () =>
      responseJson({
        data: {
          user: {
            username: "dpoblete.c",
            is_private: true,
            edge_followed_by: { count: 417 },
            edge_follow: { count: 918 },
          },
        },
      }),
    );

    const profile = await fetchUserIdByUsername({
      username: "dpoblete.c",
      cookieHeader: "sessionid=fake-session; csrftoken=fake-csrf",
      tokens: { sessionid: "fake-session", csrftoken: "fake-csrf" },
      fetchImpl,
    });

    expect(profile).toEqual({
      kind: "access-limited",
      username: "dpoblete.c",
    });
  });

  it("keeps HTTP 404 username resolution failures as HTTP-aware errors", async () => {
    const fetchImpl = vi.fn<typeof fetch>(
      async () =>
        ({
          ok: false,
          status: 404,
          json: async () => ({}),
        }) as Response,
    );

    await expect(
      fetchUserIdByUsername({
        username: "dpobletexxx",
        cookieHeader: "sessionid=fake-session; csrftoken=fake-csrf",
        tokens: { sessionid: "fake-session", csrftoken: "fake-csrf" },
        fetchImpl,
      }),
    ).rejects.toThrow(
      "Could not resolve Instagram username: dpobletexxx (HTTP 404).",
    );
  });

  it("reports non-404 unresolved username responses as blocked by target", async () => {
    const fetchImpl = vi.fn<typeof fetch>(async () =>
      responseJson({ data: { user: { username: "luisurrutiaf" } } }),
    );

    await expect(
      fetchUserIdByUsername({
        username: "luisurrutiaf",
        cookieHeader: "sessionid=fake-session; csrftoken=fake-csrf",
        tokens: { sessionid: "fake-session", csrftoken: "fake-csrf" },
        fetchImpl,
      }),
    ).rejects.toThrow(
      "Could not resolve Instagram username: luisurrutiaf. This profile has blocked the account querying this data.",
    );

    await expect(
      fetchUserIdByUsername({
        username: "luisurrutiaf",
        cookieHeader: "sessionid=fake-session; csrftoken=fake-csrf",
        tokens: { sessionid: "fake-session", csrftoken: "fake-csrf" },
        fetchImpl,
      }),
    ).rejects.not.toThrow("fake-session");
  });

  it("fetches following with the expected GET URL and headers", async () => {
    const fetchImpl = vi.fn<typeof fetch>(async () =>
      responseJson({
        users: [{ pk: 111, username: "alice", full_name: "Alice Example" }],
      }),
    );

    const result = await fetchRelationships({
      kind: "following",
      userId: "12345678",
      limit: 20,
      cookieHeader:
        "sessionid=fake-session; ds_user_id=12345678; csrftoken=fake-csrf",
      tokens: {
        sessionid: "fake-session",
        dsUserId: "12345678",
        csrftoken: "fake-csrf",
      },
      fetchImpl,
    });

    expect(result).toEqual({
      kind: "following",
      userId: "12345678",
      users: [{ userId: "111", username: "alice", fullName: "Alice Example" }],
    });
    expect(fetchImpl).toHaveBeenCalledOnce();
    expect(fetchImpl.mock.calls[0]?.[0]).toBe(
      "https://www.instagram.com/api/v1/friendships/12345678/following/?count=12",
    );
    expect(fetchImpl.mock.calls[0]?.[1]?.method).toBe("GET");
    expect(fetchImpl.mock.calls[0]?.[1]?.headers).toMatchObject({
      accept: "*/*",
      "accept-language": "en-US,en;q=0.9",
      cookie:
        "sessionid=fake-session; ds_user_id=12345678; csrftoken=fake-csrf",
      priority: "u=1, i",
      referer: "https://www.instagram.com/",
      "sec-ch-prefers-color-scheme": "dark",
      "sec-ch-ua": '"Not/A)Brand";v="99", "Chromium";v="148"',
      "sec-ch-ua-full-version-list":
        '"Not/A)Brand";v="99.0.0.0", "Chromium";v="148.0.7778.216"',
      "sec-ch-ua-mobile": "?0",
      "sec-ch-ua-model": '""',
      "sec-ch-ua-platform": '"macOS"',
      "sec-ch-ua-platform-version": '"26.5.0"',
      "sec-fetch-dest": "empty",
      "sec-fetch-mode": "cors",
      "sec-fetch-site": "same-origin",
      "user-agent":
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/148.0.0.0 Safari/537.36",
      "x-asbd-id": "359341",
      "x-csrftoken": "fake-csrf",
      "x-ig-app-id": "936619743392459",
      "x-ig-max-touch-points": "0",
      "x-ig-www-claim": "0",
      "x-requested-with": "XMLHttpRequest",
    });
  });

  it("paginates followers with max_id until the requested limit", async () => {
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        responseJson({
          users: [
            { pk_id: "111", username: "alice" },
            { id: "222", username: "bob" },
          ],
          next_max_id: "cursor-2",
        }),
      )
      .mockResolvedValueOnce(
        responseJson({
          users: [
            { user_id: "333", username: "carol" },
            { pk: 444, username: "dave" },
          ],
        }),
      );

    const result = await fetchRelationships({
      kind: "followers",
      userId: "12345678",
      limit: 3,
      cookieHeader: "sessionid=fake-session",
      tokens: { sessionid: "fake-session" },
      fetchImpl,
    });

    expect(result.users.map((user) => user.username)).toEqual([
      "alice",
      "bob",
      "carol",
    ]);
    expect(fetchImpl).toHaveBeenCalledTimes(2);
    expect(fetchImpl.mock.calls[0]?.[0]).toBe(
      "https://www.instagram.com/api/v1/friendships/12345678/followers/?count=12&search_surface=follow_list_page",
    );
    expect(fetchImpl.mock.calls[1]?.[0]).toBe(
      "https://www.instagram.com/api/v1/friendships/12345678/followers/?count=12&max_id=cursor-2&search_surface=follow_list_page",
    );
  });

  it("stops pagination when Instagram returns no next page", async () => {
    const fetchImpl = vi.fn<typeof fetch>(async () =>
      responseJson({ users: [{ pk: 111, username: "alice" }] }),
    );

    const result = await fetchRelationships({
      kind: "following",
      userId: "12345678",
      limit: 5,
      cookieHeader: "sessionid=fake-session",
      tokens: { sessionid: "fake-session" },
      fetchImpl,
    });

    expect(result.users).toHaveLength(1);
    expect(fetchImpl).toHaveBeenCalledOnce();
  });

  it("safely parses supported identity fields and skips unsafe entries", async () => {
    const fetchImpl = vi.fn<typeof fetch>(async () =>
      responseJson({
        users: [
          {
            pk_id: "111",
            username: "alice",
            full_name: "Alice Example",
            is_private: true,
            is_verified: true,
            email: "secret@example.com",
            phone_number: "+15555555555",
            profile_pic_url: "https://example.com/private.jpg",
          },
          { username: "missing-id" },
          { pk: 222 },
        ],
      }),
    );

    const result = await fetchRelationships({
      kind: "followers",
      userId: "12345678",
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
    ]);
  });

  it("requires a session cookie before fetching", async () => {
    const fetchImpl = vi.fn<typeof fetch>();

    await expect(
      fetchRelationships({
        kind: "following",
        userId: "12345678",
        limit: 20,
        cookieHeader: "ds_user_id=12345678",
        tokens: { dsUserId: "12345678" },
        fetchImpl,
      }),
    ).rejects.toThrow(
      "Relationship lookup requires cookies containing sessionid.",
    );
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("formats concise human-readable output without unsafe fields", () => {
    const output = formatRelationships({
      kind: "followers",
      userId: "12345678",
      users: [
        {
          userId: "111",
          username: "alice",
          fullName: "Alice Example",
          isPrivate: true,
          isVerified: true,
        },
      ],
    });

    expect(() => JSON.parse(output)).toThrow();
    expect(output).toBe(
      [
        "followers for user_id: 12345678",
        "count: 1",
        "1. @alice (Alice Example) user_id: 111 [private] [verified]",
      ].join("\n"),
    );
    expect(output).not.toContain("fake-session");
    expect(output).not.toContain("fake-csrf");
    expect(output).not.toContain("secret@example.com");
    expect(output).not.toContain("+15555555555");
    expect(output).not.toContain("private.jpg");
    expect(output).not.toContain("profile_pic_url");
  });

  it("formats known totals separately from retrieved relationship users", () => {
    const users = Array.from({ length: 10 }, (_, index) => ({
      userId: String(index + 1),
      username: `user${index + 1}`,
    }));

    const output = formatRelationships({
      kind: "following",
      userId: "73306530856",
      totalCount: 19,
      users,
    });

    expect(output).toContain("following for user_id: 73306530856");
    expect(output).toContain("total: 19");
    expect(output).toContain("retrieved: 10");
    expect(output).toContain("10. @user10 user_id: 10");
    expect(output).not.toContain("count: 10");
  });

  it("formats inaccessible following output with profile counts and no empty-list fallback", () => {
    const result: RelationshipResult = {
      access: "inaccessible",
      kind: "following",
      target: {
        userId: "295964535",
        username: "dpoblete.c",
        followersCount: 417,
        followingCount: 918,
      },
    };

    const output = formatRelationships(result);

    expect(output).toBe(
      [
        "following for user_id: 295964535",
        "count: 918",
        "details unavailable: profile may be private, blocked, or inaccessible.",
      ].join("\n"),
    );
    expect(output).not.toContain("followers: 417");
    expect(output).not.toContain("count: 0");
    expect(output).not.toContain("No following found.");
  });

  it("formats inaccessible following output without a user id when none is available", () => {
    const result: RelationshipResult = {
      access: "inaccessible",
      kind: "following",
      target: {
        username: "luisurrutiaf.old",
      },
    };

    const output = formatRelationships(result);

    expect(output).toBe(
      [
        "following for @luisurrutiaf.old",
        "details unavailable: profile may be private, blocked, or inaccessible.",
      ].join("\n"),
    );
  });

  it("formats empty relationship lists clearly", () => {
    expect(
      formatRelationships({ kind: "following", userId: "12345678", users: [] }),
    ).toBe(
      [
        "following for user_id: 12345678",
        "count: 0",
        "No following found.",
      ].join("\n"),
    );
  });
});

function responseJson(body: unknown): Response {
  return {
    ok: true,
    status: 200,
    json: async () => body,
  } as Response;
}
