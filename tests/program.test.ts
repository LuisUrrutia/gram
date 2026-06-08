import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it, vi } from "vitest";
import { run } from "../src/cli/program.js";

const fixturesDir = join(dirname(fileURLToPath(import.meta.url)), "fixtures");

describe("program whoami command", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("prints command-specific whoami help", async () => {
    const log = vi.spyOn(console, "log").mockImplementation(() => undefined);

    await expect(run(["help", "whoami"], {})).resolves.toBe(0);

    expect(log).toHaveBeenCalledOnce();
    expect(log.mock.calls[0]?.[0]).toContain("gram whoami");
    expect(log.mock.calls[0]?.[0]).toContain("non-mutating GET");
  });

  it("prints whoami output without secrets", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn<typeof fetch>(async () =>
        responseJson({
          user: {
            pk: 12345,
            username: "luisurrutiaf",
            full_name: "Luis Urrutia",
            email: "secret@example.com",
            phone_number: "+15555555555",
          },
        }),
      ),
    );
    const log = vi.spyOn(console, "log").mockImplementation(() => undefined);

    await expect(
      run([
        "whoami",
        "--cookie-header",
        "sessionid=fake-session; ds_user_id=12345; csrftoken=fake-csrf",
      ]),
    ).resolves.toBe(0);

    const output = String(log.mock.calls[0]?.[0]);
    expect(output).toContain("user: @luisurrutiaf (Luis Urrutia)");
    expect(output).toContain("user_id: 12345");
    expect(output).toContain("engine: web");
    expect(output).toContain("credentials: --cookie-header");
    expect(output).not.toContain("fake-session");
    expect(output).not.toContain("fake-csrf");
    expect(output).not.toContain("secret@example.com");
    expect(output).not.toContain("+15555555555");
  });

  it("fails before network when whoami cookies lack sessionid", async () => {
    const fetchImpl = vi.fn<typeof fetch>();
    vi.stubGlobal("fetch", fetchImpl);
    const error = vi
      .spyOn(console, "error")
      .mockImplementation(() => undefined);

    await expect(
      run([
        "whoami",
        "--cookie-header",
        "csrftoken=fake-csrf; ds_user_id=12345",
      ]),
    ).resolves.toBe(1);

    expect(fetchImpl).not.toHaveBeenCalled();
    const output = String(error.mock.calls[0]?.[0]);
    expect(output).toContain("Whoami requires cookies containing sessionid.");
    expect(output).not.toContain("Explanation:");
    expect(output).toContain("gram help whoami");
  });
});

describe("program timeline command", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("prints mocked timeline output without secrets", async () => {
    const fetchImpl = vi.fn<typeof fetch>(async () =>
      responseText(timelineHomePageHtml()),
    );
    vi.stubGlobal("fetch", fetchImpl);
    const log = vi.spyOn(console, "log").mockImplementation(() => undefined);

    await expect(
      run([
        "timeline",
        "--limit",
        "1",
        "--cookie-header",
        "sessionid=fake-session; csrftoken=fake-csrf",
      ]),
    ).resolves.toBe(0);

    expect(fetchImpl).toHaveBeenCalledOnce();
    expect(fetchImpl.mock.calls[0]?.[0]).toBe("https://www.instagram.com/");
    expect(fetchImpl.mock.calls[0]?.[1]?.method).toBe("GET");
    const output = String(log.mock.calls[0]?.[0]);
    expect(output).toContain("timeline for current user");
    expect(output).toContain("@alice (Alice Example)");
    expect(output).toContain("link: https://www.instagram.com/p/ABC123/");
    expect(output).toContain("feed | likes: 10 | comments: 2");
    expect(output).toContain("To get more timeline posts, run:");
    expect(output).toContain("  gram timeline --after 'cursor-2'");
    expect(output).not.toContain("code: ABC123");
    expect(output).not.toContain("id: media-1");
    expect(output).not.toContain("source: media");
    expect(output).not.toContain("end_cursor");
    expect(output).not.toContain("has_next_page");
    expect(output).not.toContain("fake-session");
    expect(output).not.toContain("fake-csrf");
    expect(output).not.toContain("secret@example.com");
    expect(output).not.toContain("+15555555555");
    expect(output).not.toContain("private.jpg");
    expect(output).not.toContain("cdn.example.com");
  });

  it("loads one cursor page after the homepage by default", async () => {
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(responseText(timelineHomePageHtml()))
      .mockResolvedValueOnce(responseJson(timelineCursorPageJson()));
    vi.stubGlobal("fetch", fetchImpl);
    const log = vi.spyOn(console, "log").mockImplementation(() => undefined);

    await expect(
      run([
        "timeline",
        "--cookie-header",
        "sessionid=fake-session; csrftoken=fake-csrf",
      ]),
    ).resolves.toBe(0);

    expect(fetchImpl).toHaveBeenCalledTimes(2);
    expect(fetchImpl.mock.calls[0]?.[0]).toBe("https://www.instagram.com/");
    expect(fetchImpl.mock.calls[1]?.[0]).toBe(
      "https://www.instagram.com/graphql/query/",
    );
    const secondBody = fetchImpl.mock.calls[1]?.[1]?.body;
    if (!(secondBody instanceof URLSearchParams)) {
      throw new Error("Expected second timeline request body.");
    }
    expect(secondBody.get("fb_api_req_friendly_name")).toBe(
      "PolarisFeedTimelineRootV2Query",
    );
    expect(JSON.parse(String(secondBody.get("variables")))).toMatchObject({
      after: "cursor-2",
      first: 12,
      variant: "home",
      data: { device_id: "fake-device-id" },
    });
    const output = String(log.mock.calls[0]?.[0]);
    expect(output).toContain("@alice (Alice Example)");
    expect(output).toContain("@bob (Bob Example)");
    expect(output).toContain("link: https://www.instagram.com/p/DEF456/");
    expect(output).toContain("  gram timeline --after 'cursor-3'");
    expect(output).not.toContain("cursor-2");
    expect(output).not.toContain("fake-session");
    expect(output).not.toContain("fake-csrf");
  });

  it("prints best media URLs only with the media-links flag", async () => {
    const fetchImpl = vi.fn<typeof fetch>(async () =>
      responseText(timelineHomePageHtml()),
    );
    vi.stubGlobal("fetch", fetchImpl);
    const log = vi.spyOn(console, "log").mockImplementation(() => undefined);

    await expect(
      run([
        "timeline",
        "--limit",
        "1",
        "--media-links",
        "--cookie-header",
        "sessionid=fake-session; csrftoken=fake-csrf",
      ]),
    ).resolves.toBe(0);

    const output = String(log.mock.calls[0]?.[0]);
    expect(output).toContain(
      "media image: https://cdn.example.com/photo-large.jpg",
    );
    expect(output).toContain(
      "media video: https://cdn.example.com/video-large.mp4",
    );
    expect(output).not.toContain("photo-small.jpg");
    expect(output).not.toContain("video-small.mp4");
    expect(output).not.toContain("fake-session");
    expect(output).not.toContain("fake-csrf");
  });

  it("fails before network when timeline cookies lack sessionid", async () => {
    const fetchImpl = vi.fn<typeof fetch>();
    vi.stubGlobal("fetch", fetchImpl);
    const error = vi
      .spyOn(console, "error")
      .mockImplementation(() => undefined);

    await expect(
      run(["timeline", "--cookie-header", "csrftoken=fake-csrf"]),
    ).resolves.toBe(1);

    expect(fetchImpl).not.toHaveBeenCalled();
    const output = String(error.mock.calls[0]?.[0]);
    expect(output).toContain(
      "Timeline lookup requires cookies containing sessionid.",
    );
    expect(output).toContain("gram help timeline");
    expect(output).not.toContain("fake-csrf");
  });
});

describe("program post command", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("prints mocked post output without secrets or media URLs by default", async () => {
    const fetchImpl = vi.fn<typeof fetch>(async () =>
      responseJson({
        data: {
          xdt_shortcode_media: {
            id: "post-media-1",
            shortcode: "ABC123",
            taken_at_timestamp: 1710000000,
            __typename: "GraphImage",
            edge_media_preview_like: { count: 10 },
            edge_media_to_comment: { count: 2 },
            edge_media_to_caption: {
              edges: [{ node: { text: "safe post caption" } }],
            },
            owner: {
              id: "user-1",
              username: "alice",
              full_name: "Alice Example",
              email: "secret@example.com",
              phone_number: "+15555555555",
              profile_pic_url: "https://example.com/private.jpg",
            },
            display_url: "https://cdn.example.com/post.jpg",
          },
        },
      }),
    );
    vi.stubGlobal("fetch", fetchImpl);
    const log = vi.spyOn(console, "log").mockImplementation(() => undefined);

    await expect(
      run([
        "post",
        "https://www.instagram.com/reel/ABC123/?utm_source=fake#frag",
        "--cookie-header",
        "sessionid=fake-session; csrftoken=fake-csrf",
      ]),
    ).resolves.toBe(0);

    expect(fetchImpl).toHaveBeenCalledOnce();
    expect(fetchImpl.mock.calls[0]?.[0]).toBe(
      "https://www.instagram.com/graphql/query/",
    );
    const body = fetchImpl.mock.calls[0]?.[1]?.body;
    if (!(body instanceof URLSearchParams)) {
      throw new Error("Expected post request body.");
    }
    expect(body.get("fb_api_req_friendly_name")).toBe(
      "PolarisPostActionLoadPostQueryQuery",
    );
    expect(JSON.parse(String(body.get("variables")))).toEqual({
      shortcode: "ABC123",
    });

    const output = String(log.mock.calls[0]?.[0]);
    expect(output).not.toContain("post details");
    expect(output).not.toContain("post details - 1 post");
    expect(output).not.toContain("1. @alice");
    expect(output.startsWith("@alice")).toBe(true);
    expect(output).toContain("@alice (Alice Example)");
    expect(output).toContain("caption: safe post caption");
    expect(output).toContain("link: https://www.instagram.com/p/ABC123/");
    expect(output).toContain("likes: 10 | comments: 2");
    expect(output).not.toContain("post-media-1");
    expect(output).not.toContain("cdn.example.com");
    expect(output).not.toContain("fake-session");
    expect(output).not.toContain("fake-csrf");
    expect(output).not.toContain("secret@example.com");
    expect(output).not.toContain("+15555555555");
    expect(output).not.toContain("private.jpg");
  });

  it("prints media URLs and raw ids only with explicit post flags", async () => {
    const fetchImpl = vi.fn<typeof fetch>(async () =>
      responseJson({
        data: {
          shortcode_media: {
            id: "api-media-1",
            code: "MEDIA1",
            user: { id: "user-media", username: "media_author" },
            image_versions2: {
              candidates: [
                {
                  url: "https://cdn.example.com/photo-small.jpg",
                  width: 640,
                  height: 800,
                },
                {
                  url: "https://cdn.example.com/photo-large.jpg",
                  width: 1440,
                  height: 1800,
                },
              ],
            },
          },
        },
      }),
    );
    vi.stubGlobal("fetch", fetchImpl);
    const log = vi.spyOn(console, "log").mockImplementation(() => undefined);

    await expect(
      run([
        "post",
        "MEDIA1",
        "--media-links",
        "--verbose",
        "--cookie-header",
        "sessionid=fake-session; csrftoken=fake-csrf",
      ]),
    ).resolves.toBe(0);

    const output = String(log.mock.calls[0]?.[0]);
    expect(output).toContain(
      "media image: https://cdn.example.com/photo-large.jpg",
    );
    expect(output).toContain("raw: id: api-media-1 | code: MEDIA1");
    expect(output).not.toContain("photo-small.jpg");
    expect(output).not.toContain("fake-session");
    expect(output).not.toContain("fake-csrf");
  });

  it("fails before network when post cookies lack sessionid", async () => {
    const fetchImpl = vi.fn<typeof fetch>();
    vi.stubGlobal("fetch", fetchImpl);
    const error = vi
      .spyOn(console, "error")
      .mockImplementation(() => undefined);

    await expect(
      run(["post", "ABC123", "--cookie-header", "csrftoken=fake-csrf"]),
    ).resolves.toBe(1);

    expect(fetchImpl).not.toHaveBeenCalled();
    const output = String(error.mock.calls[0]?.[0]);
    expect(output).toContain(
      "Post lookup requires cookies containing sessionid.",
    );
    expect(output).toContain("gram help post");
    expect(output).not.toContain("fake-csrf");
  });
});

describe("program likers command", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("prints command-specific likers help", async () => {
    const log = vi.spyOn(console, "log").mockImplementation(() => undefined);

    await expect(run(["help", "likers"], {})).resolves.toBe(0);

    expect(log).toHaveBeenCalledOnce();
    expect(log.mock.calls[0]?.[0]).toContain("gram likers");
    expect(log.mock.calls[0]?.[0]).toContain("<post-url-or-shortcode>");
    expect(log.mock.calls[0]?.[0]).toContain("-n, --limit <count>");
    expect(log.mock.calls[0]?.[0]).toContain("--after <cursor>");
    expect(log.mock.calls[0]?.[0]).toContain("--all");
    expect(log.mock.calls[0]?.[0]).toContain(
      "prints every parsed liker it returns",
    );
    expect(log.mock.calls[0]?.[0]).toContain(
      "--after remains unsupported because this doc_id has no verified cursor",
    );
  });

  it("prints likers help from the command flag", async () => {
    const log = vi.spyOn(console, "log").mockImplementation(() => undefined);

    await expect(run(["likers", "--help"], {})).resolves.toBe(0);

    expect(log).toHaveBeenCalledOnce();
    expect(log.mock.calls[0]?.[0]).toContain("gram likers");
    expect(log.mock.calls[0]?.[0]).toContain("<post-url-or-shortcode>");
  });

  it("bootstraps web tokens, posts likers doc_id, and keeps the output safe", async () => {
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(responseText(likersHomePageHtml()))
      .mockResolvedValueOnce(
        responseJson({
          data: {
            xdt_api__v1__likes__media_id__likers: {
              count: 2,
              users: [
                {
                  id: 12345,
                  username: "alice",
                  full_name: "Alice Example",
                  is_private: false,
                  is_verified: true,
                  profile_pic_url: "https://example.com/private.jpg",
                },
              ],
            },
          },
          follow_ranking_token: "ignored-token",
        }),
      );
    vi.stubGlobal("fetch", fetchImpl);
    const log = vi.spyOn(console, "log").mockImplementation(() => undefined);

    await expect(
      run([
        "likers",
        "https://www.instagram.com/p/DYj22UUMMYZ/",
        "--limit",
        "1",
        "--cookie-header",
        "sessionid=fake-session; csrftoken=fake-csrf",
      ]),
    ).resolves.toBe(0);

    expect(fetchImpl).toHaveBeenCalledTimes(2);
    expect(fetchImpl.mock.calls[0]?.[0]).toBe("https://www.instagram.com/");
    expect(fetchImpl.mock.calls[0]?.[1]?.method).toBe("GET");
    expect(fetchImpl.mock.calls[1]?.[0]).toBe(
      "https://www.instagram.com/api/graphql",
    );
    const body = readGraphQlBody(fetchImpl, 1);
    expect(body.get("doc_id")).toBe("24452425501069647");
    expect(body.get("variables")).toBe(
      JSON.stringify({ id: "3901202929409902105" }),
    );
    expect(body.get("lsd")).toBe("fake-lsd");
    expect(body.get("fb_dtsg")).toBe("fake-fb-dtsg");
    expect(body.get("jazoest")).toBe("fake-jazoest");
    expect(body.has("query_hash")).toBe(false);
    expect(readGraphQlVariables(fetchImpl, 1)).not.toHaveProperty("shortcode");
    expect(fetchImpl.mock.calls[1]?.[1]?.headers).toMatchObject({
      "x-fb-lsd": "fake-lsd",
    });
    const output = String(log.mock.calls[0]?.[0]);
    expect(output).toContain(
      "@alice (Alice Example) user_id: 12345 [verified]",
    );
    expect(output).not.toContain("To get more likers");
    expect(output).not.toContain("--after");
    expect(output).not.toContain("fake-session");
    expect(output).not.toContain("fake-csrf");
    expect(output).not.toContain("private.jpg");
    expect(output).not.toContain("ignored-token");
    expect(output).not.toContain("https://www.instagram.com/p/DYj22UUMMYZ/");
    expect(output).not.toContain("DYj22UUMMYZ");
    expect(output).not.toContain("3901202929409902105");
    expect(output).not.toContain("post likers");
  });

  it("rejects likers --after before token bootstrap or GraphQL POST", async () => {
    const fetchImpl = vi.fn<typeof fetch>();
    vi.stubGlobal("fetch", fetchImpl);
    const error = vi
      .spyOn(console, "error")
      .mockImplementation(() => undefined);

    await expect(
      run([
        "likers",
        "DYj22UUMMYZ",
        "--after",
        "cursor-2",
        "--cookie-header",
        "sessionid=fake-session; csrftoken=fake-csrf",
      ]),
    ).resolves.toBe(1);

    expect(fetchImpl).not.toHaveBeenCalled();
    const output = String(error.mock.calls[0]?.[0]);
    expect(output).toContain(
      "Instagram likers cursor pagination is not supported by the current doc_id transport.",
    );
    expect(output).not.toContain("cursor-2");
    expect(output).not.toContain("fake-session");
    expect(output).not.toContain("fake-csrf");
    expect(output).not.toContain("DYj22UUMMYZ");
  });

  it("prints all likers from one doc_id response even when a lower limit is passed", async () => {
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(responseText(likersHomePageHtml()))
      .mockResolvedValueOnce(
        responseJson({
          data: {
            xdt_api__v1__likes__media_id__likers: {
              count: 2,
              users: [
                {
                  id: 12345,
                  username: "alice",
                  full_name: "Alice Example",
                  is_private: false,
                  is_verified: true,
                  profile_pic_url: "https://example.com/private.jpg",
                  email: "secret@example.com",
                  phone_number: "+15555555555",
                },
                {
                  id: 67890,
                  username: "bob",
                  full_name: "Bob Example",
                  profile_pic_url: "https://example.com/bob.jpg",
                },
              ],
            },
          },
          follow_ranking_token: "ignored-token",
          raw_private_detail: "raw-field",
        }),
      );
    vi.stubGlobal("fetch", fetchImpl);
    const log = vi.spyOn(console, "log").mockImplementation(() => undefined);

    await expect(
      run([
        "likers",
        "DYj22UUMMYZ",
        "--all",
        "--limit",
        "1",
        "--cookie-header",
        "sessionid=fake-session; csrftoken=fake-csrf",
      ]),
    ).resolves.toBe(0);

    expect(fetchImpl).toHaveBeenCalledTimes(2);
    expect(fetchImpl.mock.calls[0]?.[0]).toBe("https://www.instagram.com/");
    expect(fetchImpl.mock.calls[0]?.[1]?.method).toBe("GET");
    expect(fetchImpl.mock.calls[1]?.[0]).toBe(
      "https://www.instagram.com/api/graphql",
    );
    const body = readGraphQlBody(fetchImpl, 1);
    expect(body.get("doc_id")).toBe("24452425501069647");
    expect(readGraphQlVariables(fetchImpl, 1)).toEqual({
      id: "3901202929409902105",
    });
    expect(body.has("query_hash")).toBe(false);
    const variables = readGraphQlVariables(fetchImpl, 1);
    expect(variables).not.toHaveProperty("after");
    expect(variables).not.toHaveProperty("max_id");
    expect(variables).not.toHaveProperty("end_cursor");
    expect(variables).not.toHaveProperty("shortcode");
    const output = String(log.mock.calls[0]?.[0]);
    expect(output).toContain(
      "@alice (Alice Example) user_id: 12345 [verified]",
    );
    expect(output).toContain("@bob (Bob Example) user_id: 67890");
    expect(output).not.toContain("To get more likers");
    expect(output).not.toContain("--after");
    expect(output).not.toContain("fake-session");
    expect(output).not.toContain("fake-csrf");
    expect(output).not.toContain("fake-lsd");
    expect(output).not.toContain("fake-fb-dtsg");
    expect(output).not.toContain("fake-jazoest");
    expect(output).not.toContain("private.jpg");
    expect(output).not.toContain("bob.jpg");
    expect(output).not.toContain("secret@example.com");
    expect(output).not.toContain("+15555555555");
    expect(output).not.toContain("ignored-token");
    expect(output).not.toContain("follow_ranking_token");
    expect(output).not.toContain("raw-field");
    expect(output).not.toContain("https://www.instagram.com/p/DYj22UUMMYZ/");
    expect(output).not.toContain("DYj22UUMMYZ");
    expect(output).not.toContain("3901202929409902105");
  });

  it("fails before network when likers cookies lack sessionid and points to gram help likers", async () => {
    const fetchImpl = vi.fn<typeof fetch>();
    vi.stubGlobal("fetch", fetchImpl);
    const error = vi
      .spyOn(console, "error")
      .mockImplementation(() => undefined);

    await expect(
      run(["likers", "DYj22UUMMYZ", "--cookie-header", "csrftoken=fake-csrf"]),
    ).resolves.toBe(1);

    expect(fetchImpl).not.toHaveBeenCalled();
    const output = String(error.mock.calls[0]?.[0]);
    expect(output).toContain("Likers requires cookies containing sessionid.");
    expect(output).toContain("gram help likers");
    expect(output).not.toContain("fake-csrf");
    expect(output).not.toContain("DYj22UUMMYZ");
  });

  it("fails before network for invalid likers post input without echoing it", async () => {
    const fetchImpl = vi.fn<typeof fetch>();
    vi.stubGlobal("fetch", fetchImpl);
    const error = vi
      .spyOn(console, "error")
      .mockImplementation(() => undefined);

    await expect(
      run([
        "likers",
        "https://example.com/p/DYj22UUMMYZ/",
        "--cookie-header",
        "sessionid=fake-session",
      ]),
    ).resolves.toBe(1);

    expect(fetchImpl).not.toHaveBeenCalled();
    const output = String(error.mock.calls[0]?.[0]);
    expect(output).toContain("Instagram post URL host must be instagram.com.");
    expect(output).toContain("gram help likers");
    expect(output).not.toContain("https://example.com/p/DYj22UUMMYZ/");
    expect(output).not.toContain("DYj22UUMMYZ");
    expect(output).not.toContain("fake-session");
  });

  it("normalizes long share-style likers URLs before the doc_id request", async () => {
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(responseText(likersHomePageHtml()))
      .mockResolvedValueOnce(
        responseJson({
          data: {
            xdt_api__v1__likes__media_id__likers: {
              count: 1,
              users: [{ id: 12345, username: "alice" }],
            },
          },
        }),
      );
    vi.stubGlobal("fetch", fetchImpl);
    const log = vi.spyOn(console, "log").mockImplementation(() => undefined);
    const shareSegment = "DB7c6O8RXICSAtDpgBzlfzT4YoEZPRA8xCnB_A0";
    const fullUrl = `https://www.instagram.com/p/${shareSegment}/`;

    await expect(
      run(["likers", fullUrl, "--cookie-header", "sessionid=fake-session"]),
    ).resolves.toBe(0);

    expect(fetchImpl).toHaveBeenCalledTimes(2);
    const body = readGraphQlBody(fetchImpl, 1);
    expect(body.get("doc_id")).toBe("24452425501069647");
    expect(body.get("variables")).toBe(
      JSON.stringify({ id: "3493513083031482882" }),
    );
    const output = String(log.mock.calls[0]?.[0]);
    expect(output).toContain("@alice user_id: 12345");
    expect(output).not.toContain(shareSegment);
    expect(output).not.toContain(fullUrl);
    expect(output).not.toContain("DB7c6O8RXIC");
    expect(output).not.toContain("3493513083031482882");
    expect(output).not.toContain("fake-session");
  });
});

describe("program comments command", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("prints mocked comments output without secrets", async () => {
    const fetchImpl = vi.fn<typeof fetch>(async () =>
      responseJson(commentsPageJson()),
    );
    vi.stubGlobal("fetch", fetchImpl);
    const log = vi.spyOn(console, "log").mockImplementation(() => undefined);

    await expect(
      run([
        "comments",
        "123456789",
        "--limit",
        "1",
        "--min-id",
        "min-1",
        "--cookie-header",
        "sessionid=fake-session; csrftoken=fake-csrf",
      ]),
    ).resolves.toBe(0);

    expect(fetchImpl).toHaveBeenCalledOnce();
    const requestUrl = new URL(String(fetchImpl.mock.calls[0]?.[0]));
    expect(requestUrl.pathname).toBe("/api/v1/media/123456789/comments/");
    expect(requestUrl.searchParams.get("can_support_threading")).toBe("true");
    expect(requestUrl.searchParams.get("permalink_enabled")).toBe("false");
    expect(requestUrl.searchParams.get("min_id")).toBe("min-1");
    expect(fetchImpl.mock.calls[0]?.[1]?.method).toBe("GET");
    expect(fetchImpl.mock.calls[0]?.[1]?.headers).toMatchObject({
      "x-csrftoken": "fake-csrf",
      "x-ig-app-id": "936619743392459",
      "x-requested-with": "XMLHttpRequest",
    });

    const output = String(log.mock.calls[0]?.[0]);
    expect(() => JSON.parse(output)).toThrow();
    expect(output).toContain("comments for media_id: 123456789");
    expect(output).toContain("caption: safe caption");
    expect(output).toContain("1. @alice (Alice Example) [verified]");
    expect(output).toContain("comment: safe comment");
    expect(output).toContain("comment_id: comment-1");
    expect(output).toContain("  gram comments 123456789 --min-id 'min-2'");
    expect(output).not.toContain("fake-session");
    expect(output).not.toContain("fake-csrf");
    expect(output).not.toContain("secret@example.com");
    expect(output).not.toContain("+15555555555");
    expect(output).not.toContain("private.jpg");
    expect(output).not.toContain("profile_pic_url");
    expect(output).not.toContain("next_min_id");
    expect(output).not.toContain("responseSecret");
  });

  it("prints all comments with larger pagination and follows cursors until exhausted", async () => {
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        responseJson(
          commentsPageJson({
            nextMinId: "min-2",
            hasMoreHeadloadComments: true,
          }),
        ),
      )
      .mockResolvedValueOnce(
        responseJson(
          commentsPageJson({
            commentId: "comment-2",
            username: "bob",
            hasMoreComments: false,
            hasMoreHeadloadComments: false,
            nextMinId: undefined,
          }),
        ),
      );
    vi.stubGlobal("fetch", fetchImpl);
    const log = vi.spyOn(console, "log").mockImplementation(() => undefined);

    await expect(
      run([
        "comments",
        "123456789",
        "--all",
        "--page-size",
        "50",
        "--limit",
        "1",
        "--cookie-header",
        "sessionid=fake-session; csrftoken=fake-csrf",
      ]),
    ).resolves.toBe(0);

    expect(fetchImpl).toHaveBeenCalledTimes(2);
    const firstUrl = new URL(String(fetchImpl.mock.calls[0]?.[0]));
    const secondUrl = new URL(String(fetchImpl.mock.calls[1]?.[0]));
    expect(firstUrl.searchParams.get("count")).toBe("50");
    expect(secondUrl.searchParams.get("min_id")).toBe("min-2");
    const output = String(log.mock.calls[0]?.[0]);
    expect(output).toContain("retrieved: 2");
    expect(output).toContain("comment_id: comment-2");
    expect(output).not.toContain("fake-session");
    expect(output).not.toContain("fake-csrf");
  });

  it("fails before network when comments cookies lack sessionid", async () => {
    const fetchImpl = vi.fn<typeof fetch>();
    vi.stubGlobal("fetch", fetchImpl);
    const error = vi
      .spyOn(console, "error")
      .mockImplementation(() => undefined);

    await expect(
      run(["comments", "123456789", "--cookie-header", "csrftoken=fake-csrf"]),
    ).resolves.toBe(1);

    expect(fetchImpl).not.toHaveBeenCalled();
    const output = String(error.mock.calls[0]?.[0]);
    expect(output).toContain(
      "Comments lookup requires cookies containing sessionid.",
    );
    expect(output).toContain("gram help comments");
    expect(output).not.toContain("fake-csrf");
  });
});

describe("program replies command", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("prints replies output without secrets", async () => {
    const fetchImpl = vi.fn<typeof fetch>(async () =>
      responseJson(repliesPageJson()),
    );
    vi.stubGlobal("fetch", fetchImpl);
    const log = vi.spyOn(console, "log").mockImplementation(() => undefined);

    await expect(
      run([
        "replies",
        "123456789",
        "18097100069178844",
        "--limit",
        "1",
        "--min-id",
        "min-1",
        "--cookie-header",
        "sessionid=fake-session; csrftoken=fake-csrf",
      ]),
    ).resolves.toBe(0);

    expect(fetchImpl).toHaveBeenCalledOnce();
    const requestUrl = new URL(String(fetchImpl.mock.calls[0]?.[0]));
    expect(requestUrl.pathname).toBe(
      "/api/v1/media/123456789/comments/18097100069178844/child_comments/",
    );
    expect(requestUrl.searchParams.get("is_chronological")).toBe("true");
    expect(requestUrl.searchParams.get("paging_direction")).toBe("view_more");
    expect(requestUrl.searchParams.get("min_id")).toBe("min-1");
    expect(fetchImpl.mock.calls[0]?.[1]?.method).toBe("GET");
    expect(fetchImpl.mock.calls[0]?.[1]?.headers).toMatchObject({
      "x-csrftoken": "fake-csrf",
      "x-ig-app-id": "936619743392459",
      "x-requested-with": "XMLHttpRequest",
    });

    const output = String(log.mock.calls[0]?.[0]);
    expect(() => JSON.parse(output)).toThrow();
    expect(output).toContain("replies for media_id: 123456789");
    expect(output).toContain("parent_comment_id: 18097100069178844");
    expect(output).toContain("parent: @bob (Bob Example)");
    expect(output).toContain("1. @alice (Alice Example) [verified]");
    expect(output).toContain("reply: safe reply");
    expect(output).toContain("reply_id: reply-1");
    expect(output).toContain("To get more replies, run:");
    expect(output).toContain(
      "  gram replies 123456789 18097100069178844 --min-id 'min-child-2'",
    );
    expect(output).not.toContain("fake-session");
    expect(output).not.toContain("fake-csrf");
    expect(output).not.toContain("secret@example.com");
    expect(output).not.toContain("+15555555555");
    expect(output).not.toContain("private.jpg");
    expect(output).not.toContain("responseSecret");
  });

  it("prints all replies across mocked pages without secrets", async () => {
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        responseJson(
          repliesPageJsonWithReply({
            replyId: "reply-1",
            nextMinChildCursor: "min-child-2",
            hasMoreHeadChildComments: true,
          }),
        ),
      )
      .mockResolvedValueOnce(
        responseJson(
          repliesPageJsonWithReply({
            replyId: "reply-2",
            username: "bob",
            fullName: "Bob Example",
            nextMinChildCursor: undefined,
            hasMoreHeadChildComments: false,
          }),
        ),
      );
    vi.stubGlobal("fetch", fetchImpl);
    const log = vi.spyOn(console, "log").mockImplementation(() => undefined);

    await expect(
      run([
        "replies",
        "123456789",
        "18097100069178844",
        "--all",
        "--page-size",
        "50",
        "--limit",
        "1",
        "--cookie-header",
        "sessionid=fake-session; csrftoken=fake-csrf",
      ]),
    ).resolves.toBe(0);

    expect(fetchImpl).toHaveBeenCalledTimes(2);
    const firstUrl = new URL(String(fetchImpl.mock.calls[0]?.[0]));
    const secondUrl = new URL(String(fetchImpl.mock.calls[1]?.[0]));
    expect(firstUrl.searchParams.get("count")).toBe("50");
    expect(secondUrl.searchParams.get("count")).toBe("50");
    expect(secondUrl.searchParams.get("min_id")).toBe("min-child-2");

    const output = String(log.mock.calls[0]?.[0]);
    expect(output).toContain("retrieved: 2");
    expect(output).toContain("reply_id: reply-1");
    expect(output).toContain("reply_id: reply-2");
    expect(output).not.toContain("fake-session");
    expect(output).not.toContain("fake-csrf");
    expect(output).not.toContain("secret@example.com");
    expect(output).not.toContain("+15555555555");
  });

  it("fails before network when replies cookies lack sessionid", async () => {
    const fetchImpl = vi.fn<typeof fetch>();
    vi.stubGlobal("fetch", fetchImpl);
    const error = vi
      .spyOn(console, "error")
      .mockImplementation(() => undefined);

    await expect(
      run([
        "replies",
        "123456789",
        "18097100069178844",
        "--cookie-header",
        "csrftoken=fake-csrf",
      ]),
    ).resolves.toBe(1);

    expect(fetchImpl).not.toHaveBeenCalled();
    const output = String(error.mock.calls[0]?.[0]);
    expect(output).toContain(
      "Replies lookup requires cookies containing sessionid.",
    );
    expect(output).toContain("gram help replies");
    expect(output).not.toContain("fake-csrf");
  });
});

describe("program help output", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("prints root help with note, whoami, relationship, timeline, post, private-web, and setup commands", async () => {
    const log = vi.spyOn(console, "log").mockImplementation(() => undefined);

    await expect(run([], {})).resolves.toBe(0);

    const output = String(log.mock.calls[0]?.[0]);
    expect(output).toContain("gram note [options]");
    expect(output).toContain("gram note set <text>");
    expect(output).toContain("gram whoami");
    expect(output).toContain("gram following");
    expect(output).toContain("gram followers");
    expect(output).toContain("gram likers <post-url-or-shortcode>");
    expect(output).toContain("gram timeline");
    expect(output).toContain("gram post <shortcode-or-url>");
    expect(output).toContain("gram comments");
    expect(output).toContain("gram replies");
    expect(output).toContain("gram profile bio set <text> --yes");
    expect(output).toContain("gram blocked list");
    expect(output).toContain("gram blocked block <id|handle> --yes");
    expect(output).toContain("gram blocked unblock <id|handle> --yes");
    expect(output).toContain("gram setup");
    expect(output).toContain(
      "Detect and save the active Instagram cookie source",
    );
    expect(output).toContain(
      "Cookie options for read-only commands and confirmed private-web mutations",
    );
    expect(output).not.toContain("Shared cookie options");
    expect(output).toContain(
      "gram note reads and prints the current Instagram Note without mutating it",
    );
    expect(output).toContain(
      "gram note set sends the live Instagram Note mutation by default",
    );
    expect(output).toContain(
      "following/followers only use non-mutating Instagram GET requests",
    );
    expect(output).toContain(
      "timeline uses read-only Instagram timeline requests",
    );
    expect(output).toContain(
      "post uses read-only Instagram post GraphQL requests",
    );
    expect(output).toContain(
      "comments uses read-only Instagram comments requests",
    );
    expect(output).toContain(
      "replies uses read-only Instagram child comments requests",
    );
    expect(output).toContain(
      "Private-web profile and blocked mutations require --yes",
    );
    expect(output).toContain(
      "blocked list is read-only but still requires authenticated cookies",
    );
  });

  it("prints note help with separate read-only and mutation options", async () => {
    const log = vi.spyOn(console, "log").mockImplementation(() => undefined);

    await expect(run(["help", "note"], {})).resolves.toBe(0);

    const output = String(log.mock.calls[0]?.[0]);
    expect(output).toContain("gram note [options]");
    expect(output).toContain("gram note set");
    expect(output).toContain("fetches the current Instagram Note");
    expect(output).toContain("No current Instagram Note found.");
    expect(output).toContain("Read-only gram note options:");
    expect(output).toContain("gram note set mutation options:");

    const readOnlyOptions = output.slice(
      output.indexOf("Read-only gram note options:"),
      output.indexOf("gram note set mutation options:"),
    );
    expect(readOnlyOptions).toContain("--browser");
    expect(readOnlyOptions).toContain("--cookie-header");
    expect(readOnlyOptions).not.toContain("--actor-id");
    expect(readOnlyOptions).not.toContain("--doc-id");
    expect(readOnlyOptions).not.toContain("--lsd");
    expect(readOnlyOptions).not.toContain("--fb-dtsg");
    expect(readOnlyOptions).not.toContain("--jazoest");
    expect(readOnlyOptions).not.toContain("--resolve-web-tokens");
    expect(readOnlyOptions).not.toContain("--dry-run");

    expect(output).toContain("--dry-run");
    expect(output).toContain("Live sends auto-discover missing web tokens");
    expect(output).toContain("dry-run never does");
    expect(output).toContain("INSTAGRAM_COOKIE_HEADER");
  });

  it("prints setup help with detection, validation, and saved config guidance", async () => {
    const log = vi.spyOn(console, "log").mockImplementation(() => undefined);

    await expect(run(["help", "setup"], {})).resolves.toBe(0);

    const output = String(log.mock.calls[0]?.[0]);
    expect(output).toContain("gram setup");
    expect(output).toContain("Detect a usable Instagram cookie source");
    expect(output).toContain("non-mutating whoami request");
    expect(output).toContain("user config");
    expect(output).toContain("--browser");
    expect(output).toContain("--profile");
    expect(output).not.toContain("--bridge-path");
  });

  it("prints relationship command help", async () => {
    const log = vi.spyOn(console, "log").mockImplementation(() => undefined);

    await expect(run(["help", "following"], {})).resolves.toBe(0);
    await expect(run(["help", "followers"], {})).resolves.toBe(0);

    const followingOutput = String(log.mock.calls[0]?.[0]);
    expect(followingOutput).toContain("gram following");
    expect(followingOutput).toContain("accounts the target user follows");
    expect(followingOutput).toContain("--user <id|handle>");
    expect(followingOutput).toContain("-n, --limit <count>");
    expect(followingOutput).toContain(
      "Known profile totals are shown separately from retrieved results when available.",
    );

    const followersOutput = String(log.mock.calls[1]?.[0]);
    expect(followersOutput).toContain("gram followers");
    expect(followersOutput).toContain("accounts following the target user");
    expect(followersOutput).toContain("--user <id|handle>");
    expect(followersOutput).toContain("-n, --limit <count>");
  });

  it("prints timeline command help", async () => {
    const log = vi.spyOn(console, "log").mockImplementation(() => undefined);

    await expect(run(["help", "timeline"], {})).resolves.toBe(0);

    const output = String(log.mock.calls[0]?.[0]);
    expect(output).toContain("gram timeline");
    expect(output).toContain("read-only timeline requests");
    expect(output).toContain("--after <cursor>");
    expect(output).toContain("next-page command");
    expect(output).toContain("--doc-id <id>");
    expect(output).toContain("--full-captions");
    expect(output).toContain("--media-links");
    expect(output).toContain("--verbose");
    expect(output).toContain("raw cookies, tokens");
  });

  it("prints post command help", async () => {
    const log = vi.spyOn(console, "log").mockImplementation(() => undefined);

    await expect(run(["help", "post"], {})).resolves.toBe(0);

    const output = String(log.mock.calls[0]?.[0]);
    expect(output).toContain("gram post <shortcode-or-url>");
    expect(output).toContain("post, reel, reels, or tv URL");
    expect(output).toContain("/p/");
    expect(output).toContain("--doc-id <id>");
    expect(output).toContain("--full-caption");
    expect(output).toContain("--media-links");
    expect(output).toContain("--verbose");
    expect(output).toContain("raw cookies, tokens");
  });

  it("prints comments command help", async () => {
    const log = vi.spyOn(console, "log").mockImplementation(() => undefined);

    await expect(run(["help", "comments"], {})).resolves.toBe(0);

    const output = String(log.mock.calls[0]?.[0]);
    expect(output).toContain("gram comments");
    expect(output).toContain("read-only comments requests");
    expect(output).toContain("<media-id|post-url|shortcode>");
    expect(output).toContain("--min-id <cursor>");
    expect(output).toContain("--max-id <cursor>");
    expect(output).toContain("--all");
    expect(output).toContain("--page-size <count>");
    expect(output).toContain("ignores --limit as the stop condition");
    expect(output).toContain("csrftoken is sent when present");
    expect(output).toContain("raw cookies, tokens");
  });

  it("prints replies command help", async () => {
    const log = vi.spyOn(console, "log").mockImplementation(() => undefined);

    await expect(run(["help", "replies"], {})).resolves.toBe(0);

    const output = String(log.mock.calls[0]?.[0]);
    expect(output).toContain("gram replies");
    expect(output).toContain("read-only child comments requests");
    expect(output).toContain("<media-id|post-url|shortcode> <comment-id>");
    expect(output).toContain("--min-id <cursor>");
    expect(output).toContain("--all");
    expect(output).toContain("--page-size <count>");
    expect(output).toContain("default: 12, or 50 with --all");
    expect(output).toContain("csrftoken is sent when present");
    expect(output).toContain("raw cookies, tokens");
  });

  it("prints profile and blocked command help", async () => {
    const log = vi.spyOn(console, "log").mockImplementation(() => undefined);

    await expect(run(["help", "profile"], {})).resolves.toBe(0);
    await expect(run(["help", "blocked"], {})).resolves.toBe(0);

    const profileOutput = String(log.mock.calls[0]?.[0]);
    expect(profileOutput).toContain("gram profile bio set <text> --yes");
    expect(profileOutput).toContain("changes only biography");
    expect(profileOutput).toContain("sessionid plus csrftoken");

    const blockedOutput = String(log.mock.calls[1]?.[0]);
    expect(blockedOutput).toContain("gram blocked list");
    expect(blockedOutput).toContain("gram blocked block <id|handle> --yes");
    expect(blockedOutput).toContain("Handles resolve through web_profile_info");
    expect(blockedOutput).toContain(
      "Unblock loads the blocked-list Bloks runtime",
    );
    expect(blockedOutput).toContain("read-only Bloks settings endpoint");
    expect(blockedOutput).toContain("computes Meta-style async params");
    expect(blockedOutput).toContain("Haste bitmaps in Node");
    expect(blockedOutput).toContain(
      "GraphQL block/unblock is intentionally out of scope",
    );
  });
});

describe("program private-web mutations", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("updates a profile bio with mocked fetch and safe output", async () => {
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
            profile_pic_url: "https://example.com/private.jpg",
          },
        }),
      )
      .mockResolvedValueOnce(
        responseJson({ status: "ok", responseSecret: "server-response" }),
      );
    vi.stubGlobal("fetch", fetchImpl);
    const log = vi.spyOn(console, "log").mockImplementation(() => undefined);

    await expect(
      run([
        "profile",
        "bio",
        "set",
        "new private bio",
        "--yes",
        "--cookie-header",
        "sessionid=fake-session; csrftoken=fake-csrf",
      ]),
    ).resolves.toBe(0);

    expect(fetchImpl).toHaveBeenCalledTimes(2);
    expect(fetchImpl.mock.calls[0]?.[0]).toBe(
      "https://www.instagram.com/api/v1/accounts/edit/web_form_data/",
    );
    expect(fetchImpl.mock.calls[1]?.[0]).toBe(
      "https://www.instagram.com/api/v1/web/accounts/edit/",
    );
    const output = String(log.mock.calls[0]?.[0]);
    expect(() => JSON.parse(output)).toThrow();
    expect(output).toContain("Instagram profile bio updated successfully.");
    expect(output).not.toContain("fake-session");
    expect(output).not.toContain("fake-csrf");
    expect(output).not.toContain("new private bio");
    expect(output).not.toContain("server-response");
    expect(output).not.toContain("secret@example.com");
    expect(output).not.toContain("+15555555555");
    expect(output).not.toContain("private.jpg");
  });

  it("blocks numeric ids through friendship POST and unblocks through Bloks", async () => {
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        responseJson({ status: "ok", responseSecret: "server-response" }),
      )
      .mockResolvedValueOnce(responseText(blockedAccountsPageHtml()))
      .mockResolvedValueOnce(responseText(blockedAccountsShellResponse()))
      .mockResolvedValueOnce(
        responseText(blockedAccountsInitialLispyReloaderResponse()),
      )
      .mockResolvedValueOnce(
        responseText(blockedAccountsConfirmUnblockResponse()),
      )
      .mockResolvedValueOnce(responseText(blockedAccountsUnblockResponse()));
    vi.stubGlobal("fetch", fetchImpl);
    const log = vi.spyOn(console, "log").mockImplementation(() => undefined);

    await expect(
      run([
        "blocked",
        "block",
        "12345",
        "--yes",
        "--cookie-header",
        "sessionid=fake-session; csrftoken=fake-csrf",
      ]),
    ).resolves.toBe(0);
    await expect(
      run([
        "blocked",
        "unblock",
        "111",
        "--yes",
        "--cookie-header",
        "sessionid=fake-session; csrftoken=fake-csrf",
      ]),
    ).resolves.toBe(0);

    expect(fetchImpl).toHaveBeenCalledTimes(6);
    expect(fetchImpl.mock.calls[0]?.[0]).toBe(
      "https://www.instagram.com/web/friendships/12345/block/",
    );
    expect(fetchImpl.mock.calls.map((call) => String(call[0]))).not.toContain(
      "https://www.instagram.com/web/friendships/111/unblock/",
    );
    expect(fetchImpl.mock.calls[1]?.[0]).toBe(
      "https://www.instagram.com/accounts/blocked_accounts/",
    );
    const confirmUrl = new URL(String(fetchImpl.mock.calls[4]?.[0]));
    expect(confirmUrl.searchParams.get("appid")).toBe(
      "com.instagram.portable_settings.blocked_accounts.confirm_unblock_action_handler",
    );
    const unblockUrl = new URL(String(fetchImpl.mock.calls[5]?.[0]));
    expect(unblockUrl.searchParams.get("appid")).toBe(
      "com.instagram.portable_settings.blocked_accounts.unblock_action_handler",
    );
    const output = log.mock.calls.map((call) => String(call[0])).join("\n");
    expect(() => JSON.parse(output)).toThrow();
    expect(output).toContain("Blocked user_id: 12345.");
    expect(output).toContain("Unblocked user_id: 111.");
    expect(output).not.toContain("fake-session");
    expect(output).not.toContain("fake-csrf");
    expect(output).not.toContain("server-response");
    expect(output).not.toContain("responseSecret");
  });

  it("resolves handles before blocked mutations with mocked fetch and safe output", async () => {
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        responseJson({ data: { user: { id: "30512359252" } } }),
      )
      .mockResolvedValueOnce(
        responseJson({ status: "ok", responseSecret: "server-response" }),
      )
      .mockResolvedValueOnce(responseJson({ data: { user: { pk: "111" } } }))
      .mockResolvedValueOnce(responseText(blockedAccountsPageHtml()))
      .mockResolvedValueOnce(responseText(blockedAccountsShellResponse()))
      .mockResolvedValueOnce(
        responseText(blockedAccountsInitialLispyReloaderResponse()),
      )
      .mockResolvedValueOnce(
        responseText(blockedAccountsConfirmUnblockResponse()),
      )
      .mockResolvedValueOnce(responseText(blockedAccountsUnblockResponse()));
    vi.stubGlobal("fetch", fetchImpl);
    const log = vi.spyOn(console, "log").mockImplementation(() => undefined);

    await expect(
      run([
        "blocked",
        "block",
        "@LuisUrrutiaF",
        "--yes",
        "--cookie-header",
        "sessionid=fake-session; csrftoken=fake-csrf",
      ]),
    ).resolves.toBe(0);
    await expect(
      run([
        "blocked",
        "unblock",
        "alice",
        "--yes",
        "--cookie-header",
        "sessionid=fake-session; csrftoken=fake-csrf",
      ]),
    ).resolves.toBe(0);

    expect(fetchImpl).toHaveBeenCalledTimes(8);
    expect(fetchImpl.mock.calls[0]?.[0]).toBe(
      "https://www.instagram.com/api/v1/users/web_profile_info/?username=luisurrutiaf",
    );
    expect(fetchImpl.mock.calls[1]?.[0]).toBe(
      "https://www.instagram.com/web/friendships/30512359252/block/",
    );
    expect(fetchImpl.mock.calls[2]?.[0]).toBe(
      "https://www.instagram.com/api/v1/users/web_profile_info/?username=alice",
    );
    expect(fetchImpl.mock.calls[3]?.[0]).toBe(
      "https://www.instagram.com/accounts/blocked_accounts/",
    );
    expect(fetchImpl.mock.calls.map((call) => String(call[0]))).not.toContain(
      "https://www.instagram.com/web/friendships/111/unblock/",
    );
    const unblockUrl = new URL(String(fetchImpl.mock.calls[7]?.[0]));
    expect(unblockUrl.searchParams.get("appid")).toBe(
      "com.instagram.portable_settings.blocked_accounts.unblock_action_handler",
    );
    const output = log.mock.calls.map((call) => String(call[0])).join("\n");
    expect(output).toContain("Blocked user_id: 30512359252.");
    expect(output).toContain("Unblocked user_id: 111.");
    expect(output).not.toContain("fake-session");
    expect(output).not.toContain("fake-csrf");
    expect(output).not.toContain("server-response");
  });

  it("lists blocked accounts with mocked Bloks fetches and safe output", async () => {
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(responseText(blockedAccountsPageHtml()))
      .mockResolvedValueOnce(responseText(blockedAccountsShellResponse()))
      .mockResolvedValueOnce(
        responseText(blockedAccountsInitialLispyReloaderResponse()),
      );
    vi.stubGlobal("fetch", fetchImpl);
    const log = vi.spyOn(console, "log").mockImplementation(() => undefined);

    await expect(
      run([
        "blocked",
        "list",
        "--cookie-header",
        "sessionid=fake-session; ds_user_id=12345; csrftoken=fake-csrf",
      ]),
    ).resolves.toBe(0);

    expect(fetchImpl).toHaveBeenCalledTimes(3);
    expect(fetchImpl.mock.calls[0]?.[0]).toBe(
      "https://www.instagram.com/accounts/blocked_accounts/",
    );
    const postUrl = new URL(String(fetchImpl.mock.calls[1]?.[0]));
    expect(postUrl.pathname).toBe("/async/wbloks/fetch/");
    expect(postUrl.searchParams.get("appid")).toBe(
      "com.instagram.portable_settings.privacy.blocked_accounts_v2",
    );
    expect(postUrl.searchParams.get("__bkv")).toBe("runtime-bkv");

    const reloaderUrl = new URL(String(fetchImpl.mock.calls[2]?.[0]));
    expect(reloaderUrl.pathname).toBe("/async/wbloks/fetch/");
    expect(reloaderUrl.searchParams.get("appid")).toBe(
      "com.instagram.portable_settings.blocked_accounts.blocked_accounts_reloader",
    );
    expect(reloaderUrl.searchParams.get("type")).toBe("action");
    expect(reloaderUrl.searchParams.get("__bkv")).toBe("runtime-bkv");

    const output = String(log.mock.calls[0]?.[0]);
    expect(() => JSON.parse(output)).toThrow();
    expect(output).toContain("blocked for current user");
    expect(output).toContain("count: 1");
    expect(output).toContain(
      "1. @alice (Alice Example) user_id: 111 [verified]",
    );
    expect(output).not.toContain("fake-session");
    expect(output).not.toContain("fake-csrf");
    expect(output).not.toContain("secret@example.com");
    expect(output).not.toContain("+15555555555");
    expect(output).not.toContain("private.jpg");
  });

  it("fails private-web mutations before fetch when confirmation is missing", async () => {
    const fetchImpl = vi.fn<typeof fetch>();
    vi.stubGlobal("fetch", fetchImpl);
    const error = vi
      .spyOn(console, "error")
      .mockImplementation(() => undefined);

    await expect(
      run([
        "profile",
        "bio",
        "set",
        "private bio",
        "--cookie-header",
        "sessionid=fake-session; csrftoken=fake-csrf",
      ]),
    ).resolves.toBe(1);
    await expect(
      run([
        "blocked",
        "block",
        "12345",
        "--cookie-header",
        "sessionid=fake-session; csrftoken=fake-csrf",
      ]),
    ).resolves.toBe(1);

    expect(fetchImpl).not.toHaveBeenCalled();
    const output = error.mock.calls.map((call) => String(call[0])).join("\n");
    expect(output).toContain("Profile bio update requires --yes.");
    expect(output).toContain("Blocked user mutations require --yes.");
    expect(output).toContain("gram help profile");
    expect(output).toContain("gram help blocked");
    expect(output).not.toContain("private bio");
    expect(output).not.toContain("fake-session");
    expect(output).not.toContain("fake-csrf");
  });

  it("fails unresolved blocked handles without attempting mutation", async () => {
    const fetchImpl = vi.fn<typeof fetch>(
      async () =>
        ({
          ok: false,
          status: 404,
          json: async () => ({}),
        }) as Response,
    );
    vi.stubGlobal("fetch", fetchImpl);
    const error = vi
      .spyOn(console, "error")
      .mockImplementation(() => undefined);

    await expect(
      run([
        "blocked",
        "block",
        "missinguser",
        "--yes",
        "--cookie-header",
        "sessionid=fake-session; csrftoken=fake-csrf",
      ]),
    ).resolves.toBe(1);

    expect(fetchImpl).toHaveBeenCalledOnce();
    expect(fetchImpl.mock.calls[0]?.[0]).toBe(
      "https://www.instagram.com/api/v1/users/web_profile_info/?username=missinguser",
    );
    const output = String(error.mock.calls[0]?.[0]);
    expect(output).toContain(
      "Could not resolve Instagram username: missinguser (HTTP 404).",
    );
    expect(output).toContain("gram help blocked");
    expect(output).not.toContain("fake-session");
    expect(output).not.toContain("fake-csrf");
  });

  it("fails access-limited blocked handles without attempting mutation", async () => {
    const fetchImpl = vi.fn<typeof fetch>(async () =>
      responseJson({
        data: {
          user: {
            username: "luisurrutiaf.old",
            is_private: true,
          },
        },
      }),
    );
    vi.stubGlobal("fetch", fetchImpl);
    const error = vi
      .spyOn(console, "error")
      .mockImplementation(() => undefined);

    await expect(
      run([
        "blocked",
        "unblock",
        "luisurrutiaf.old",
        "--yes",
        "--cookie-header",
        "sessionid=fake-session; csrftoken=fake-csrf",
      ]),
    ).resolves.toBe(1);

    expect(fetchImpl).toHaveBeenCalledOnce();
    expect(fetchImpl.mock.calls[0]?.[0]).toBe(
      "https://www.instagram.com/api/v1/users/web_profile_info/?username=luisurrutiaf.old",
    );
    const output = String(error.mock.calls[0]?.[0]);
    expect(output).toContain(
      "Could not resolve Instagram username: luisurrutiaf.old. This profile has blocked the account querying this data.",
    );
    expect(output).toContain("gram help blocked");
    expect(output).not.toContain("fake-session");
    expect(output).not.toContain("fake-csrf");
  });

  it("fails profile bio updates before fetch when csrftoken is missing", async () => {
    const fetchImpl = vi.fn<typeof fetch>();
    vi.stubGlobal("fetch", fetchImpl);
    const error = vi
      .spyOn(console, "error")
      .mockImplementation(() => undefined);

    await expect(
      run([
        "profile",
        "bio",
        "set",
        "private bio",
        "--yes",
        "--cookie-header",
        "sessionid=fake-session",
      ]),
    ).resolves.toBe(1);

    expect(fetchImpl).not.toHaveBeenCalled();
    const output = String(error.mock.calls[0]?.[0]);
    expect(output).toContain(
      "Profile bio update requires cookies containing csrftoken.",
    );
    expect(output).not.toContain("private bio");
    expect(output).not.toContain("fake-session");
  });
});

describe("program relationship commands", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("prints following output with mocked fetch and explicit numeric user", async () => {
    const fetchImpl = vi.fn<typeof fetch>(async () =>
      responseJson({
        users: [
          {
            pk: 111,
            username: "alice",
            full_name: "Alice Example",
            is_private: true,
            email: "secret@example.com",
            phone_number: "+15555555555",
            profile_pic_url: "https://example.com/private.jpg",
          },
        ],
      }),
    );
    vi.stubGlobal("fetch", fetchImpl);
    const log = vi.spyOn(console, "log").mockImplementation(() => undefined);

    await expect(
      run([
        "following",
        "--user",
        "12345678",
        "-n",
        "10",
        "--cookie-header",
        "sessionid=fake-session; ds_user_id=999; csrftoken=fake-csrf",
      ]),
    ).resolves.toBe(0);

    expect(fetchImpl).toHaveBeenCalledOnce();
    expect(fetchImpl.mock.calls[0]?.[0]).toBe(
      "https://www.instagram.com/api/v1/friendships/12345678/following/?count=12",
    );
    const output = String(log.mock.calls[0]?.[0]);
    expect(() => JSON.parse(output)).toThrow();
    expect(output).toContain("following for user_id: 12345678");
    expect(output).toContain("count: 1");
    expect(output).toContain(
      "1. @alice (Alice Example) user_id: 111 [private]",
    );
    expect(output).not.toContain("fake-session");
    expect(output).not.toContain("fake-csrf");
    expect(output).not.toContain("secret@example.com");
    expect(output).not.toContain("+15555555555");
    expect(output).not.toContain("private.jpg");
  });

  it("resolves an explicit handle before fetching relationship output", async () => {
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        responseJson({ data: { user: { id: "30512359252" } } }),
      )
      .mockResolvedValueOnce(
        responseJson({ users: [{ pk: 111, username: "alice" }] }),
      );
    vi.stubGlobal("fetch", fetchImpl);
    const log = vi.spyOn(console, "log").mockImplementation(() => undefined);

    await expect(
      run([
        "following",
        "--user",
        "@LuisUrrutiaF",
        "--cookie-header",
        "sessionid=fake-session; ds_user_id=999; csrftoken=fake-csrf",
      ]),
    ).resolves.toBe(0);

    expect(fetchImpl).toHaveBeenCalledTimes(2);
    expect(fetchImpl.mock.calls[0]?.[0]).toBe(
      "https://www.instagram.com/api/v1/users/web_profile_info/?username=luisurrutiaf",
    );
    expect(fetchImpl.mock.calls[1]?.[0]).toBe(
      "https://www.instagram.com/api/v1/friendships/30512359252/following/?count=12",
    );
    const output = String(log.mock.calls[0]?.[0]);
    expect(output).toContain("following for user_id: 30512359252");
    expect(output).toContain("1. @alice user_id: 111");
    expect(output).not.toContain("fake-session");
    expect(output).not.toContain("fake-csrf");
  });

  it("prints profile total separately from retrieved limited relationship results", async () => {
    const users = Array.from({ length: 10 }, (_, index) => ({
      pk: index + 1,
      username: `user${index + 1}`,
    }));
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        responseJson({
          data: {
            user: {
              id: "73306530856",
              username: "luisurrutiaproducciones",
              edge_follow: { count: 19 },
            },
          },
        }),
      )
      .mockResolvedValueOnce(responseJson({ users }));
    vi.stubGlobal("fetch", fetchImpl);
    const log = vi.spyOn(console, "log").mockImplementation(() => undefined);

    await expect(
      run([
        "following",
        "--user",
        "luisurrutiaproducciones",
        "-n",
        "10",
        "--cookie-header",
        "sessionid=fake-session; csrftoken=fake-csrf",
      ]),
    ).resolves.toBe(0);

    expect(fetchImpl).toHaveBeenCalledTimes(2);
    expect(fetchImpl.mock.calls[0]?.[0]).toBe(
      "https://www.instagram.com/api/v1/users/web_profile_info/?username=luisurrutiaproducciones",
    );
    expect(fetchImpl.mock.calls[1]?.[0]).toBe(
      "https://www.instagram.com/api/v1/friendships/73306530856/following/?count=12",
    );
    const output = String(log.mock.calls[0]?.[0]);
    expect(output).toContain("following for user_id: 73306530856");
    expect(output).toContain("total: 19");
    expect(output).toContain("retrieved: 10");
    expect(output).toContain("10. @user10 user_id: 10");
    expect(output).not.toContain("count: 10");
    expect(output).not.toContain("fake-session");
    expect(output).not.toContain("fake-csrf");
  });

  it("prints inaccessible profile output for a private handle with counts", async () => {
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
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
      )
      .mockResolvedValueOnce(responseJson({ users: [] }));
    vi.stubGlobal("fetch", fetchImpl);
    const log = vi.spyOn(console, "log").mockImplementation(() => undefined);

    await expect(
      run([
        "following",
        "--user",
        "dpoblete.c",
        "--cookie-header",
        "sessionid=fake-session; csrftoken=fake-csrf",
      ]),
    ).resolves.toBe(0);

    expect(fetchImpl).toHaveBeenCalledTimes(2);
    expect(fetchImpl.mock.calls[0]?.[0]).toBe(
      "https://www.instagram.com/api/v1/users/web_profile_info/?username=dpoblete.c",
    );
    expect(fetchImpl.mock.calls[1]?.[0]).toBe(
      "https://www.instagram.com/api/v1/friendships/295964535/following/?count=12",
    );

    const output = String(log.mock.calls[0]?.[0]);
    expect(output).toContain("following for user_id: 295964535");
    expect(output).toContain("count: 918");
    expect(output).toContain(
      "details unavailable: profile may be private, blocked, or inaccessible.",
    );
    expect(output).not.toContain("followers: 417");
    expect(output).not.toContain("@dpoblete.c");
    expect(output).not.toContain("count: 0");
    expect(output).not.toContain("No following found.");
  });

  it("prints inaccessible profile output when private relationship details fail", async () => {
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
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
      )
      .mockResolvedValueOnce({
        ok: false,
        status: 403,
        json: async () => ({}),
      } as Response);
    vi.stubGlobal("fetch", fetchImpl);
    const log = vi.spyOn(console, "log").mockImplementation(() => undefined);

    await expect(
      run([
        "following",
        "--user",
        "dpoblete.c",
        "--cookie-header",
        "sessionid=fake-session; csrftoken=fake-csrf",
      ]),
    ).resolves.toBe(0);

    expect(fetchImpl).toHaveBeenCalledTimes(2);
    const output = String(log.mock.calls[0]?.[0]);
    expect(output).toContain("following for user_id: 295964535");
    expect(output).toContain("count: 918");
    expect(output).toContain(
      "details unavailable: profile may be private, blocked, or inaccessible.",
    );
    expect(output).not.toContain("followers: 417");
    expect(output).not.toContain("@dpoblete.c");
    expect(output).not.toContain("Instagram relationship GET failed");
    expect(output).not.toContain("count: 0");
  });

  it("prints inaccessible output for a blocked handle without calling friendships", async () => {
    const fetchImpl = vi.fn<typeof fetch>(async () =>
      responseJson({
        data: {
          user: {
            username: "luisurrutiaf.old",
            is_private: true,
          },
        },
      }),
    );
    vi.stubGlobal("fetch", fetchImpl);
    const log = vi.spyOn(console, "log").mockImplementation(() => undefined);

    await expect(
      run([
        "following",
        "--user",
        "luisurrutiaf.old",
        "--cookie-header",
        "sessionid=fake-session; csrftoken=fake-csrf",
      ]),
    ).resolves.toBe(0);

    expect(fetchImpl).toHaveBeenCalledOnce();
    expect(fetchImpl.mock.calls[0]?.[0]).toBe(
      "https://www.instagram.com/api/v1/users/web_profile_info/?username=luisurrutiaf.old",
    );

    const output = String(log.mock.calls[0]?.[0]);
    expect(output).toContain("@luisurrutiaf.old");
    expect(output).toContain(
      "details unavailable: profile may be private, blocked, or inaccessible.",
    );
    expect(output).not.toContain("count: 0");
    expect(output).not.toContain("No following found.");
    expect(output).not.toContain("fake-session");
    expect(output).not.toContain("fake-csrf");
  });

  it("reports non-404 unresolved handles as blocked by the target", async () => {
    const fetchImpl = vi.fn<typeof fetch>(async () =>
      responseJson({ data: { user: { username: "luisurrutiaf.old" } } }),
    );
    vi.stubGlobal("fetch", fetchImpl);
    const error = vi
      .spyOn(console, "error")
      .mockImplementation(() => undefined);

    await expect(
      run([
        "following",
        "--user",
        "luisurrutiaf.old",
        "--cookie-header",
        "sessionid=fake-session; csrftoken=fake-csrf",
      ]),
    ).resolves.toBe(1);

    expect(fetchImpl).toHaveBeenCalledOnce();
    expect(fetchImpl.mock.calls[0]?.[0]).toBe(
      "https://www.instagram.com/api/v1/users/web_profile_info/?username=luisurrutiaf.old",
    );
    const output = String(error.mock.calls[0]?.[0]);
    expect(output).toContain(
      "Could not resolve Instagram username: luisurrutiaf.old. This profile has blocked the account querying this data.",
    );
    expect(output).not.toContain("fake-session");
    expect(output).not.toContain("fake-csrf");
  });

  it("keeps HTTP 404 username resolution failures as errors", async () => {
    const fetchImpl = vi.fn<typeof fetch>(
      async () =>
        ({
          ok: false,
          status: 404,
          json: async () => ({}),
        }) as Response,
    );
    vi.stubGlobal("fetch", fetchImpl);
    const error = vi
      .spyOn(console, "error")
      .mockImplementation(() => undefined);

    await expect(
      run([
        "following",
        "--user",
        "dpobletexxx",
        "--cookie-header",
        "sessionid=fake-session; csrftoken=fake-csrf",
      ]),
    ).resolves.toBe(1);

    expect(fetchImpl).toHaveBeenCalledOnce();
    const output = String(error.mock.calls[0]?.[0]);
    expect(output).toContain(
      "Could not resolve Instagram username: dpobletexxx (HTTP 404).",
    );
  });

  it("prints followers output and falls back to cookie ds_user_id", async () => {
    const fetchImpl = vi.fn<typeof fetch>(async () =>
      responseJson({ users: [{ pk: 222, username: "bob" }] }),
    );
    vi.stubGlobal("fetch", fetchImpl);
    const log = vi.spyOn(console, "log").mockImplementation(() => undefined);

    await expect(
      run([
        "followers",
        "-n",
        "20",
        "--cookie-header",
        "sessionid=fake-session; ds_user_id=12345678",
      ]),
    ).resolves.toBe(0);

    expect(fetchImpl.mock.calls[0]?.[0]).toBe(
      "https://www.instagram.com/api/v1/friendships/12345678/followers/?count=12&search_surface=follow_list_page",
    );
    const output = String(log.mock.calls[0]?.[0]);
    expect(output).toContain("followers for user_id: 12345678");
    expect(output).toContain("1. @bob user_id: 222");
  });

  it("fails before fetch when relationship target cannot be resolved", async () => {
    const fetchImpl = vi.fn<typeof fetch>();
    vi.stubGlobal("fetch", fetchImpl);
    const error = vi
      .spyOn(console, "error")
      .mockImplementation(() => undefined);

    await expect(
      run([
        "following",
        "--cookie-header",
        "sessionid=fake-session; csrftoken=fake-csrf",
      ]),
    ).resolves.toBe(1);

    expect(fetchImpl).not.toHaveBeenCalled();
    const output = String(error.mock.calls[0]?.[0]);
    expect(output).toContain(
      "Provide --user or cookies containing ds_user_id.",
    );
    expect(output).not.toContain("Explanation:");
    expect(output).toContain("gram help following");
    expect(output).not.toContain("fake-session");
    expect(output).not.toContain("fake-csrf");
  });
});

describe("program note get", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("prints only safe current note fields from synthetic data", async () => {
    const html = readFileSync(join(fixturesDir, "instagram-home.html"), "utf8");
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(responseText(html))
      .mockResolvedValueOnce(
        responseJson({
          data: {
            xdt_get_inbox_tray_items: {
              inbox_tray_items: [
                {
                  note_dict: {
                    text: "reading fixtures",
                    created_at: "1790000000",
                    profile_pic_url: "https://cdn.example/private.jpg",
                  },
                  rawCookieEcho: "fake-session",
                },
              ],
            },
          },
        }),
      );
    vi.stubGlobal("fetch", fetchImpl);
    const log = vi.spyOn(console, "log").mockImplementation(() => undefined);

    await expect(
      run([
        "note",
        "--cookie-header",
        "csrftoken=fake-csrf; ds_user_id=12345; sessionid=fake-session",
      ]),
    ).resolves.toBe(0);

    expect(fetchImpl).toHaveBeenCalledTimes(2);
    expect(fetchImpl.mock.calls[0]?.[0]).toBe("https://www.instagram.com/");
    expect(fetchImpl.mock.calls[0]?.[1]?.method).toBe("GET");
    expect(fetchImpl.mock.calls[1]?.[0]).toBe(
      "https://www.instagram.com/api/graphql",
    );
    expect(fetchImpl.mock.calls[1]?.[1]?.method).toBe("POST");
    expect(fetchImpl.mock.calls[1]?.[1]?.headers).toMatchObject({
      "x-fb-lsd": "fake-lsd-token",
      "x-fb-friendly-name": "PolarisProfileNoteBubbleQuery",
    });
    const body = fetchImpl.mock.calls[1]?.[1]?.body;
    expect(body).toBeInstanceOf(URLSearchParams);
    expect((body as URLSearchParams).get("fb_api_caller_class")).toBe(
      "RelayModern",
    );
    expect((body as URLSearchParams).get("fb_api_req_friendly_name")).toBe(
      "PolarisProfileNoteBubbleQuery",
    );
    expect((body as URLSearchParams).get("doc_id")).toBe("35764301849850753");
    expect((body as URLSearchParams).get("variables")).toBe(
      JSON.stringify({ user_id: "12345" }),
    );
    expect((body as URLSearchParams).get("server_timestamps")).toBe("true");
    expect((body as URLSearchParams).get("lsd")).toBe("fake-lsd-token");
    expect((body as URLSearchParams).get("fb_dtsg")).toBe("fake-fb-dtsg-token");
    expect((body as URLSearchParams).get("jazoest")).toBe("fake-jazoest-token");

    const output = String(log.mock.calls[0]?.[0]);
    expect(output).toContain("note: reading fixtures");
    expect(output).toContain("created_at: 1790000000");
    expect(output).not.toContain("fake-session");
    expect(output).not.toContain("fake-csrf");
    expect(output).not.toContain("profile_pic_url");
    expect(output).not.toContain("cdn.example");
    expect(output).not.toContain("rawCookieEcho");
  });

  it("does not fall through to the note mutation when no current note exists", async () => {
    const html = readFileSync(join(fixturesDir, "instagram-home.html"), "utf8");
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(responseText(html))
      .mockResolvedValueOnce(
        responseJson({
          data: {
            xdt_get_inbox_tray_items: {
              inbox_tray_items: [],
            },
          },
        }),
      );
    vi.stubGlobal("fetch", fetchImpl);
    const log = vi.spyOn(console, "log").mockImplementation(() => undefined);

    await expect(
      run([
        "note",
        "--cookie-header",
        "csrftoken=fake-csrf; ds_user_id=12345; sessionid=fake-session",
      ]),
    ).resolves.toBe(0);

    expect(fetchImpl).toHaveBeenCalledTimes(2);
    expect(fetchImpl.mock.calls[0]?.[0]).toBe("https://www.instagram.com/");
    expect(fetchImpl.mock.calls[1]?.[0]).toBe(
      "https://www.instagram.com/api/graphql",
    );
    const body = fetchImpl.mock.calls[1]?.[1]?.body;
    expect(body).toBeInstanceOf(URLSearchParams);
    expect((body as URLSearchParams).get("fb_api_caller_class")).toBe(
      "RelayModern",
    );
    expect((body as URLSearchParams).get("fb_api_req_friendly_name")).toBe(
      "PolarisProfileNoteBubbleQuery",
    );
    expect((body as URLSearchParams).get("doc_id")).toBe("35764301849850753");
    expect((body as URLSearchParams).get("server_timestamps")).toBe("true");
    const variables = String((body as URLSearchParams).get("variables"));
    expect(variables).toContain("user_id");
    expect(variables).not.toContain("note_create_params");
    expect(variables).not.toContain("client_mutation_id");
    expect(String(log.mock.calls[0]?.[0])).toBe(
      "No current Instagram Note found.",
    );
  });

  it("fails before network when note cookies lack ds_user_id", async () => {
    const fetchImpl = vi.fn<typeof fetch>();
    vi.stubGlobal("fetch", fetchImpl);
    const error = vi
      .spyOn(console, "error")
      .mockImplementation(() => undefined);

    await expect(
      run([
        "note",
        "--cookie-header",
        "csrftoken=fake-csrf; sessionid=fake-session",
      ]),
    ).resolves.toBe(1);

    expect(fetchImpl).not.toHaveBeenCalled();
    const output = String(error.mock.calls[0]?.[0]);
    expect(output).toContain(
      "Note lookup requires cookies containing ds_user_id.",
    );
    expect(output).toContain("gram help note");
    expect(output).not.toContain("fake-session");
    expect(output).not.toContain("fake-csrf");
  });
});

describe("program note set dry-run", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("does not execute or leak secrets when dry-run is requested", async () => {
    const fetchImpl = vi.fn<typeof fetch>();
    vi.stubGlobal("fetch", fetchImpl);
    const log = vi.spyOn(console, "log").mockImplementation(() => undefined);

    await expect(
      run(
        [
          "note",
          "set",
          "hello",
          "--cookie-header",
          "csrftoken=fake-csrf; ds_user_id=12345; sessionid=fake-session",
          "--lsd",
          "fake-lsd",
          "--resolve-web-tokens",
          "--dry-run",
        ],
        {},
      ),
    ).resolves.toBe(0);

    const output = String(log.mock.calls[0]?.[0]);
    expect(fetchImpl).not.toHaveBeenCalled();
    expect(() => JSON.parse(output)).toThrow();
    expect(output).toContain("Dry run: no Instagram Note was sent.");
    expect(output).toContain('Would send: "hello"');
    expect(output).toContain("Run without --dry-run to send it.");
    expect(output).not.toContain("endpoint");
    expect(output).not.toContain("method");
    expect(output).not.toContain("doc_id");
    expect(output).not.toContain("friendly_name");
    expect(output).not.toContain("actor_source");
    expect(output).not.toContain("cookie_source");
    expect(output).not.toContain("cookie_names_present");
    expect(output).not.toContain("token_names_present");
    expect(output).not.toContain("redacted_headers");
    expect(output).not.toContain("willExecute");
    expect(output).not.toContain("fake-session");
    expect(output).not.toContain("fake-csrf");
    expect(output).not.toContain("fake-lsd");
  });

  it("prints note failure guidance without leaking note text", async () => {
    const fetchImpl = vi.fn<typeof fetch>();
    vi.stubGlobal("fetch", fetchImpl);
    const error = vi
      .spyOn(console, "error")
      .mockImplementation(() => undefined);

    await expect(
      run(
        [
          "note",
          "set",
          "private note body",
          "--cookie-header",
          "csrftoken=fake-csrf; sessionid=fake-session",
          "--lsd",
          "fake-lsd",
          "--dry-run",
        ],
        {},
      ),
    ).resolves.toBe(1);

    const output = String(error.mock.calls[0]?.[0]);
    expect(fetchImpl).not.toHaveBeenCalled();
    expect(output).toContain(
      "Provide --actor-id or cookies containing ds_user_id.",
    );
    expect(output).not.toContain("Explanation:");
    expect(output).toContain("gram help note");
    expect(output).not.toContain("private note body");
    expect(output).not.toContain("fake-session");
    expect(output).not.toContain("fake-csrf");
    expect(output).not.toContain("fake-lsd");
  });

  it("prints human-readable success by default without leaking secrets or response JSON", async () => {
    const fetchImpl = vi.fn<typeof fetch>(async () =>
      responseJson({ status: "ok", responseSecret: "server-response-value" }),
    );
    vi.stubGlobal("fetch", fetchImpl);
    const log = vi.spyOn(console, "log").mockImplementation(() => undefined);

    await expect(
      run(
        [
          "note",
          "set",
          "private note body",
          "--cookie-header",
          "csrftoken=fake-csrf; ds_user_id=12345; sessionid=fake-session",
          "--lsd",
          "fake-lsd",
        ],
        {},
      ),
    ).resolves.toBe(0);

    const output = String(log.mock.calls[0]?.[0]);
    expect(fetchImpl).toHaveBeenCalledOnce();
    expect(() => JSON.parse(output)).toThrow();
    expect(output).toContain("Instagram Note sent successfully.");
    expect(output).not.toContain("fake-session");
    expect(output).not.toContain("fake-csrf");
    expect(output).not.toContain("fake-lsd");
    expect(output).not.toContain("private note body");
    expect(output).not.toContain("server-response-value");
    expect(output).not.toContain("responseSecret");
  });

  it("auto-discovers missing web tokens before live note mutation", async () => {
    const html = readFileSync(join(fixturesDir, "instagram-home.html"), "utf8");
    const fetchImpl = vi.fn<typeof fetch>(async (_input, init) => {
      if (init?.method === "POST") {
        return responseJson({
          status: "ok",
          responseSecret: "server-response-value",
        });
      }

      return responseText(html);
    });
    vi.stubGlobal("fetch", fetchImpl);
    const log = vi.spyOn(console, "log").mockImplementation(() => undefined);

    await expect(
      run(
        [
          "note",
          "set",
          "private note body",
          "--cookie-header",
          "csrftoken=fake-csrf; ds_user_id=12345; sessionid=fake-session",
        ],
        {},
      ),
    ).resolves.toBe(0);

    expect(fetchImpl).toHaveBeenCalledTimes(2);
    expect(fetchImpl.mock.calls[0]?.[0]).toBe("https://www.instagram.com/");
    expect(fetchImpl.mock.calls[0]?.[1]?.method).toBe("GET");
    expect(fetchImpl.mock.calls[1]?.[0]).toBe(
      "https://www.instagram.com/api/graphql",
    );
    expect(fetchImpl.mock.calls[1]?.[1]?.method).toBe("POST");
    const body = fetchImpl.mock.calls[1]?.[1]?.body;
    expect(body).toBeInstanceOf(URLSearchParams);
    expect((body as URLSearchParams).get("lsd")).toBe("fake-lsd-token");
    expect((body as URLSearchParams).get("fb_dtsg")).toBe("fake-fb-dtsg-token");
    expect((body as URLSearchParams).get("jazoest")).toBe("fake-jazoest-token");

    const output = String(log.mock.calls[0]?.[0]);
    expect(output).toContain("Instagram Note sent successfully.");
    expect(output).not.toContain("private note body");
    expect(output).not.toContain("fake-session");
    expect(output).not.toContain("fake-csrf");
    expect(output).not.toContain("fake-lsd-token");
    expect(output).not.toContain("server-response-value");
  });
});

describe("program failure output", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("prints generic parse failure guidance", async () => {
    const error = vi
      .spyOn(console, "error")
      .mockImplementation(() => undefined);

    await expect(run(["wat"], {})).resolves.toBe(1);

    const output = String(error.mock.calls[0]?.[0]);
    expect(output).toContain(
      "Expected command shape: gram note, gram note set <text>, gram whoami, gram following, gram followers, gram likers <post-url-or-shortcode>, gram timeline, gram post <shortcode-or-url>, gram comments <media-id|post-url|shortcode> [options], gram replies <media-id|post-url|shortcode> <comment-id> [options], gram profile bio set <text> --yes, gram blocked list, gram blocked block <id|handle> --yes, gram blocked unblock <id|handle> --yes, or gram setup.",
    );
    expect(output).not.toContain("Explanation:");
    expect(output).toContain("gram help");
  });
});

function responseJson(body: unknown): Response {
  return {
    ok: true,
    status: 200,
    json: async () => body,
  } as Response;
}

function responseText(body: string): Response {
  return {
    ok: true,
    status: 200,
    text: async () => body,
  } as Response;
}

function readGraphQlVariables(
  fetchImpl: ReturnType<typeof vi.fn>,
  callIndex = 0,
): unknown {
  return JSON.parse(
    String(readGraphQlBody(fetchImpl, callIndex).get("variables")),
  );
}

function readGraphQlBody(
  fetchImpl: ReturnType<typeof vi.fn>,
  callIndex = 0,
): URLSearchParams {
  const body = fetchImpl.mock.calls[callIndex]?.[1]?.body;
  if (!(body instanceof URLSearchParams)) {
    throw new Error("Expected GraphQL body URLSearchParams.");
  }
  return body;
}

function likersHomePageHtml(): string {
  return `<html><body>
    <input name="lsd" value="fake-lsd">
    <input name="fb_dtsg" value="fake-fb-dtsg">
    <input name="jazoest" value="fake-jazoest">
  </body></html>`;
}

function repliesPageJson() {
  return {
    child_comment_count: 1,
    child_comments: [
      {
        pk: "reply-1",
        media_id: "123456789",
        parent_comment_id: "18097100069178844",
        replied_to_comment_id: "18097100069178844",
        reply_root_comment_id: "18097100069178844",
        text: "safe reply",
        created_at: 1710000000,
        created_at_utc: 1710000000,
        comment_like_count: 4,
        child_comment_index: 0,
        is_ranked_comment: true,
        user: {
          pk_id: "111",
          username: "alice",
          full_name: "Alice Example",
          is_private: false,
          is_verified: true,
          email: "secret@example.com",
          phone_number: "+15555555555",
          profile_pic_url: "https://example.com/private.jpg",
        },
      },
    ],
    has_more_head_child_comments: true,
    has_more_tail_child_comments: false,
    next_min_child_cursor: "min-child-2",
    parent_comment: {
      pk: "parent-comment-1",
      media_id: "123456789",
      text: "parent comment",
      created_at: 1709999900,
      created_at_utc: 1709999900,
      comment_like_count: 10,
      child_comment_count: 1,
      user: {
        id: "222",
        username: "bob",
        full_name: "Bob Example",
        profile_pic_url: "https://example.com/private.jpg",
      },
    },
    status: "ok",
    responseSecret: "server-response-value",
  };
}

function repliesPageJsonWithReply(options: {
  replyId?: string;
  username?: string;
  fullName?: string;
  hasMoreHeadChildComments?: boolean;
  nextMinChildCursor?: string | undefined;
}) {
  const nextMinChildCursor =
    options.nextMinChildCursor === undefined
      ? "min-child-2"
      : options.nextMinChildCursor;
  return {
    child_comment_count: 1,
    child_comments: [
      {
        pk: options.replyId ?? "reply-1",
        media_id: "123456789",
        parent_comment_id: "18097100069178844",
        replied_to_comment_id: "18097100069178844",
        reply_root_comment_id: "18097100069178844",
        text: "safe reply",
        created_at: 1710000000,
        created_at_utc: 1710000000,
        comment_like_count: 4,
        child_comment_index: 0,
        is_ranked_comment: true,
        user: {
          pk_id: "111",
          username: options.username ?? "alice",
          full_name:
            options.fullName ??
            (options.username === undefined ? "Alice Example" : "Bob Example"),
          is_private: false,
          is_verified: options.username === undefined,
          email: "secret@example.com",
          phone_number: "+15555555555",
          profile_pic_url: "https://example.com/private.jpg",
        },
      },
    ],
    has_more_head_child_comments: options.hasMoreHeadChildComments ?? true,
    has_more_tail_child_comments: false,
    ...(nextMinChildCursor === undefined
      ? {}
      : { next_min_child_cursor: nextMinChildCursor }),
    parent_comment: {
      pk: "parent-comment-1",
      media_id: "123456789",
      text: "parent comment",
      created_at: 1709999900,
      created_at_utc: 1709999900,
      comment_like_count: 10,
      child_comment_count: 1,
      user: {
        id: "222",
        username: "bob",
        full_name: "Bob Example",
        profile_pic_url: "https://example.com/private.jpg",
      },
    },
    status: "ok",
    responseSecret: "server-response-value",
  };
}

function commentsPageJson(
  options: {
    commentId?: string;
    username?: string;
    hasMoreComments?: boolean;
    hasMoreHeadloadComments?: boolean;
    nextMinId?: string | undefined;
    nextMaxId?: string | undefined;
  } = {},
) {
  const nextMinId =
    options.nextMinId === undefined ? "min-2" : options.nextMinId;
  return {
    comment_count: 42,
    comments: [
      {
        pk: options.commentId ?? "comment-1",
        media_id: "123456789",
        text: "safe comment",
        created_at: 1710000000,
        created_at_utc: 1710000000,
        comment_like_count: 3,
        child_comment_count: 1,
        user: {
          pk_id: "111",
          username: options.username ?? "alice",
          full_name:
            options.username === undefined ? "Alice Example" : "Bob Example",
          is_private: false,
          is_verified: options.username === undefined,
          email: "secret@example.com",
          phone_number: "+15555555555",
          profile_pic_url: "https://example.com/private.jpg",
        },
      },
    ],
    caption: {
      pk: "caption-1",
      text: "safe caption",
      user: {
        id: "222",
        username: "bob",
        full_name: "Bob Example",
        profile_pic_url: "https://example.com/private.jpg",
      },
    },
    has_more_comments: options.hasMoreComments ?? false,
    has_more_headload_comments: options.hasMoreHeadloadComments ?? true,
    ...(nextMinId === undefined ? {} : { next_min_id: nextMinId }),
    ...(options.nextMaxId === undefined
      ? {}
      : { next_max_id: options.nextMaxId }),
    threading_enabled: true,
    responseSecret: "server-response-value",
  };
}

function timelineHomePageHtml(): string {
  return `<script type="application/json">${JSON.stringify({
    expectedPreloaders: [timelineFeedPreloader()],
    data: {
      xdt_api__v1__feed__timeline__connection: {
        edges: [
          {
            node: {
              media: {
                id: "media-1",
                code: "ABC123",
                media_type: 1,
                like_count: 10,
                comment_count: 2,
                image_versions2: {
                  candidates: [
                    {
                      url: "https://cdn.example.com/photo-small.jpg",
                      width: 640,
                      height: 800,
                    },
                    {
                      url: "https://cdn.example.com/photo-large.jpg",
                      width: 1440,
                      height: 1800,
                    },
                  ],
                },
                video_versions: [
                  {
                    url: "https://cdn.example.com/video-small.mp4",
                    width: 640,
                    height: 1138,
                  },
                  {
                    url: "https://cdn.example.com/video-large.mp4",
                    width: 1080,
                    height: 1920,
                  },
                ],
                caption: { text: "safe caption" },
                user: {
                  id: "user-1",
                  username: "alice",
                  full_name: "Alice Example",
                  email: "secret@example.com",
                  phone_number: "+15555555555",
                  profile_pic_url: "https://example.com/private.jpg",
                },
              },
            },
          },
        ],
        page_info: {
          has_next_page: true,
          end_cursor: "cursor-2",
        },
      },
    },
  })}</script>`;
}

function timelineFeedPreloader() {
  return {
    queryID: "feed-query-doc",
    queryName: "PolarisFeedTimelineRootV2Query",
    variables: {
      data: {
        device_id: "fake-device-id",
        is_async_ads_double_request: false,
        is_async_ads_in_headload_enabled: true,
        is_async_ads_rti: false,
      },
      first: 3,
      variant: "home",
      __relay_internal__pv__PolarisAIGMAccountLabelEnabledrelayprovider: false,
      __relay_internal__pv__PolarisAIGMMediaWebLabelEnabledrelayprovider: false,
      __relay_internal__pv__PolarisImmersiveFeedChainingEnabledrelayprovider: true,
    },
  };
}

function timelineCursorPageJson() {
  return {
    data: {
      xdt_api__v1__feed__timeline__connection: {
        edges: [
          {
            node: {
              media: {
                id: "media-2",
                code: "DEF456",
                media_type: 1,
                like_count: 5,
                comment_count: 1,
                caption: { text: "second page caption" },
                user: {
                  id: "user-2",
                  username: "bob",
                  full_name: "Bob Example",
                },
              },
            },
          },
        ],
        page_info: {
          has_next_page: true,
          end_cursor: "cursor-3",
        },
      },
    },
  };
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
    <input name="jazoest" value="fake-jazoest-token">
    <script>["WebBloksVersioningID", [], {"versioningID": "runtime-bkv"}]</script>
    <script>{"client_revision": 987654, "hsi": "123456789", "__spin_r": 7654321, "__spin_b": "trunk", "__spin_t": 2222222222}</script>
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

function blockedAccountsInitialLispyReloaderResponse(): string {
  const initialLispy = [
    "(bk.action.array.Make",
    '(bk.action.map.Make, (bk.action.array.Make, "user_id", "username", "secondary_text", "is_verified", "profile_pic_url", "is_auto_blocked"), (bk.action.array.Make, "111", "alice", "Alice Example", (bk.action.bool.Const, true), "https://example.com/private.jpg", (bk.action.bool.Const, false)))',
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
                '(bk.action.bloks.AsyncActionWithDataManifest, "com.instagram.portable_settings.blocked_accounts.unblock_action_handler", (bk.action.map.Make, (bk.action.array.Make, "container_id_of_list", "container_id_of_rows", "username", "user_id", "is_auto_blocked"), (bk.action.array.Make, (bk.action.i32.Const, 1001), (bk.action.i32.Const, 1002), "alice", (bk.action.i64.Const, 111), (bk.action.bool.Const, false))), (bk.action.core.FuncConst, null))',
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
