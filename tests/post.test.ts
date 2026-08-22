import { describe, expect, it, vi } from "vitest";
import {
  buildPostFallbackQueryBody,
  buildPostFallbackQueryVariables,
  buildPostQueryBody,
  buildPostQueryVariables,
  encodePostQueryBody,
} from "../src/lib/graphql/postQuery.js";
import {
  fetchPost,
  formatPost,
  parsePostFallbackResponse,
  parsePostResponse,
  parsePostShortcode,
  preparePostRequest,
} from "../src/lib/post.js";

describe("post shortcode parsing", () => {
  it("accepts raw shortcodes and supported Instagram URL routes", () => {
    expect(parsePostShortcode("ABC123")).toBe("ABC123");
    expect(parsePostShortcode("ABC123?utm_source=fake#frag")).toBe("ABC123");
    expect(
      parsePostShortcode("https://www.instagram.com/p/POST123/?x=1#top"),
    ).toBe("POST123");
    expect(parsePostShortcode("https://instagram.com/reel/REEL123/")).toBe(
      "REEL123",
    );
    expect(
      parsePostShortcode("https://www.instagram.com/reels/REELS123/"),
    ).toBe("REELS123");
    expect(parsePostShortcode("https://www.instagram.com/tv/TV123/")).toBe(
      "TV123",
    );
  });

  it("rejects unsupported URLs and empty inputs", () => {
    expect(() => parsePostShortcode("")).toThrow("cannot be empty");
    expect(() => parsePostShortcode("https://example.com/p/ABC123/")).toThrow(
      "Instagram URL",
    );
    expect(() =>
      parsePostShortcode("https://www.instagram.com/alice/"),
    ).toThrow("/p/");
    expect(() => parsePostShortcode("bad/path")).toThrow("raw shortcode");
  });

  it("rejects raw shortcodes with whitespace or unsupported punctuation", () => {
    for (const value of [
      " ABC123",
      "ABC123 ",
      "ABC 123",
      "ABC.123",
      "ABC/123",
      "ABC!123",
      "?utm_source=fake",
    ]) {
      expect(() => parsePostShortcode(value)).toThrow("raw shortcode");
    }
  });
});

describe("post GraphQL query", () => {
  it("builds primary body and form encoding", () => {
    const body = buildPostQueryBody({
      shortcode: "ABC123",
      docId: "doc-override",
    });
    const variables = JSON.parse(body.variables);
    const encoded = encodePostQueryBody(body);

    expect(body).toMatchObject({
      fb_api_caller_class: "RelayModern",
      fb_api_req_friendly_name: "PolarisPostActionLoadPostQueryQuery",
      doc_id: "doc-override",
    });
    expect(variables).toEqual({ shortcode: "ABC123" });
    expect(buildPostQueryVariables({ shortcode: "XYZ789" })).toBe(
      JSON.stringify({ shortcode: "XYZ789" }),
    );
    expect(encoded.get("doc_id")).toBe("doc-override");
  });

  it("builds fallback clips-tab variables", () => {
    const variables = JSON.parse(
      buildPostFallbackQueryVariables({ shortcode: "REEL123" }),
    );
    const body = buildPostFallbackQueryBody({ shortcode: "REEL123" });

    expect(body).toMatchObject({
      fb_api_req_friendly_name: "PolarisClipsTabDesktopContainerQuery",
      doc_id: "36115066068141681",
    });
    expect(variables).toEqual({
      data: {
        container_module: "clips_tab_desktop_page",
        chaining_media_id: "REEL123",
        should_refetch_chaining_media: true,
      },
      first: 2,
      __relay_internal__pv__PolarisAIGMMediaWebLabelEnabledrelayprovider: false,
    });
  });

  it("prepares primary and fallback POSTs with timeline-style headers", () => {
    const primary = preparePostRequest({
      shortcode: "ABC123",
      cookieHeader: "sessionid=fake-session; csrftoken=fake-csrf",
      tokens: { sessionid: "fake-session", csrftoken: "fake-csrf" },
      docId: "doc-override",
      userAgent: "fake-agent",
    });
    const fallback = preparePostRequest({
      shortcode: "ABC123",
      cookieHeader: "sessionid=fake-session; csrftoken=fake-csrf",
      tokens: { sessionid: "fake-session", csrftoken: "fake-csrf" },
      fallback: true,
    });

    expect(primary.endpoint).toBe("https://www.instagram.com/graphql/query/");
    expect(primary.method).toBe("POST");
    expect(primary.headers).toMatchObject({
      "content-type": "application/x-www-form-urlencoded",
      cookie: "sessionid=fake-session; csrftoken=fake-csrf",
      referer: "https://www.instagram.com/",
      "user-agent": "fake-agent",
      "x-csrftoken": "fake-csrf",
      "x-fb-friendly-name": "PolarisPostActionLoadPostQueryQuery",
      "x-root-field-name": "xdt_shortcode_media",
    });
    expect(primary.body.get("doc_id")).toBe("doc-override");
    expect(fallback.headers["x-fb-friendly-name"]).toBe(
      "PolarisClipsTabDesktopContainerQuery",
    );
    expect(fallback.headers["x-root-field-name"]).toBe(
      "xdt_api__v1__clips__home__connection_v2",
    );
  });
});

describe("post parsing, fetching, and formatting", () => {
  it("parses shortcode GraphQL fields and keeps safe output by default", () => {
    const post = parsePostResponse(shortcodePostResponse());
    const output = formatPost(post);

    expect(post).toEqual({
      id: "graphql-media-1",
      code: "ABC123",
      takenAt: 1710000000,
      mediaType: "GraphVideo",
      productType: "clips",
      likeCount: 10,
      commentCount: 2,
      captionText: "safe caption",
      author: {
        userId: "user-1",
        username: "alice",
        fullName: "Alice Example",
        isPrivate: false,
        isVerified: true,
      },
      mediaLinks: [
        {
          kind: "image",
          url: "https://cdn.example.com/display-large.jpg",
          width: 1440,
          height: 1800,
        },
        { kind: "video", url: "https://cdn.example.com/video.mp4" },
      ],
    });
    expect(output).not.toContain("post details");
    expect(output).not.toContain("post details - 1 post");
    expect(output).not.toContain("1. @alice");
    expect(output.startsWith("@alice")).toBe(true);
    expect(output).toContain("@alice (Alice Example) [verified]");
    expect(output).toContain("caption: safe caption");
    expect(output).toContain("link: https://www.instagram.com/reel/ABC123/");
    expect(output).toContain("clips | likes: 10 | comments: 2");
    expect(output).not.toContain("graphql-media-1");
    expect(output).not.toContain("cdn.example.com");
    expect(output).not.toContain("fake-session");
    expect(output).not.toContain("secret@example.com");
    expect(output).not.toContain("private.jpg");
    expect(output).not.toContain("raw");
  });

  it("parses API-like carousel media links", () => {
    const post = parsePostResponse(apiPostResponse());

    expect(post?.mediaLinks).toEqual([
      {
        kind: "image",
        url: "https://cdn.example.com/carousel-1-large.jpg",
        width: 1440,
        height: 1440,
        carouselIndex: 1,
      },
      {
        kind: "image",
        url: "https://cdn.example.com/carousel-2-poster.jpg",
        width: 1080,
        height: 1350,
        carouselIndex: 2,
      },
      {
        kind: "video",
        url: "https://cdn.example.com/carousel-2-video.mp4",
        width: 720,
        height: 1280,
        carouselIndex: 2,
      },
    ]);
  });

  it("formats private-web media type names as human labels", () => {
    const cases: Array<{ mediaType: number | string; label: string }> = [
      { mediaType: "XDTGraphSidecar", label: "carousel" },
      { mediaType: "GraphSidecar", label: "carousel" },
      { mediaType: "XDTGraphImage", label: "image" },
      { mediaType: "GraphVideo", label: "video" },
      { mediaType: 8, label: "carousel" },
    ];

    for (const [index, { mediaType, label }] of cases.entries()) {
      const output = formatPost({ code: `TYPE${index}`, mediaType });

      expect(output).toContain(`   ${label}`);
      expect(output).not.toContain(String(mediaType));
    }
  });

  it("prints media links and raw ids only with explicit flags", () => {
    const post = parsePostResponse(apiPostResponse());
    const mediaOutput = formatPost(post, { mediaLinks: true, verbose: true });

    expect(mediaOutput).toContain(
      "carousel 1 image: https://cdn.example.com/carousel-1-large.jpg",
    );
    expect(mediaOutput).toContain(
      "carousel 2 video: https://cdn.example.com/carousel-2-video.mp4",
    );
    expect(mediaOutput).toContain("raw: id: api-media-1 | code: CAR1");
    expect(mediaOutput).not.toContain("fake-session");
  });

  it("keeps non-clips permalinks on /p/", () => {
    const post = parsePostResponse(apiPostResponse());

    expect(formatPost(post)).toContain(
      "link: https://www.instagram.com/p/CAR1/",
    );
  });

  it("truncates captions unless full caption is requested", () => {
    const longCaption = `${"long caption ".repeat(30)}visible tail`;
    const post = parsePostResponse(
      apiPostResponse({ captionText: longCaption }),
    );

    const defaultOutput = formatPost(post);
    const fullOutput = formatPost(post, { fullCaption: true });

    expect(defaultOutput).toContain("caption: long caption");
    expect(defaultOutput).toContain("...");
    expect(defaultOutput).not.toContain("visible tail");
    expect(fullOutput).toContain("visible tail");
  });

  it("keeps private and verified markers while wrapping long captions without leaking profile fields", () => {
    const post = parsePostResponse(privateShortcodePostResponse());
    const output = formatPost(post, { fullCaption: true });
    const continuationIndent = `   ${" ".repeat("caption: ".length)}`;

    expect(output).toContain(
      "@private_author (Private Author) [private] [verified]",
    );
    expect(output).toContain(
      "caption: word0 word1 word2 word3 word4 word5 word6 word7",
    );
    expect(output).toContain(`\n${continuationIndent}`);
    expect(output).not.toContain("profile_pic_url");
    expect(output).not.toContain("private-hd.jpg");
    expect(output).not.toContain("secret@example.com");
    expect(output).not.toContain("cdn.example.com");
  });

  it("falls back to matching clips-tab media when primary returns no media", async () => {
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(responseJson({ data: {} }))
      .mockResolvedValueOnce(responseJson(fallbackPostResponse()));

    const post = await fetchPost({
      shortcodeOrUrl: "REEL123",
      cookieHeader: "sessionid=fake-session; csrftoken=fake-csrf",
      tokens: { sessionid: "fake-session", csrftoken: "fake-csrf" },
      fetchImpl,
    });

    expect(post.code).toBe("REEL123");
    expect(fetchImpl).toHaveBeenCalledTimes(2);
    expect(fetchImpl.mock.calls[0]?.[0]).toBe(
      "https://www.instagram.com/graphql/query/",
    );
    expect(requestBody(fetchImpl, 0).get("fb_api_req_friendly_name")).toBe(
      "PolarisPostActionLoadPostQueryQuery",
    );
    expect(requestBody(fetchImpl, 1).get("fb_api_req_friendly_name")).toBe(
      "PolarisClipsTabDesktopContainerQuery",
    );
  });

  it("uses the first parseable fallback media when no media code matches", () => {
    const post = parsePostFallbackResponse(
      fallbackPostResponse(),
      "MISSING123",
    );

    expect(post?.code).toBe("OTHER123");
  });

  it("validates sessionid before fetching", async () => {
    const fetchImpl = vi.fn<typeof fetch>();

    await expect(
      fetchPost({
        shortcodeOrUrl: "ABC123",
        cookieHeader: "csrftoken=fake-csrf",
        tokens: { csrftoken: "fake-csrf" },
        fetchImpl,
      }),
    ).rejects.toThrow("Post lookup requires cookies containing sessionid.");
    expect(fetchImpl).not.toHaveBeenCalled();
  });
});

function shortcodePostResponse() {
  return {
    data: {
      xdt_shortcode_media: {
        id: "graphql-media-1",
        shortcode: "ABC123",
        taken_at_timestamp: 1710000000,
        __typename: "GraphVideo",
        product_type: "clips",
        edge_media_preview_like: { count: 10 },
        edge_media_to_comment: { count: 2 },
        edge_media_to_caption: { edges: [{ node: { text: "safe caption" } }] },
        owner: {
          id: "user-1",
          username: "alice",
          full_name: "Alice Example",
          is_private: false,
          is_verified: true,
          email: "secret@example.com",
          phone_number: "+15555555555",
          profile_pic_url: "https://example.com/private.jpg",
        },
        display_resources: [
          {
            src: "https://cdn.example.com/display-small.jpg",
            config_width: 640,
            config_height: 800,
          },
          {
            src: "https://cdn.example.com/display-large.jpg",
            config_width: 1440,
            config_height: 1800,
          },
        ],
        video_url: "https://cdn.example.com/video.mp4",
      },
    },
  };
}

function privateShortcodePostResponse() {
  return {
    data: {
      xdt_shortcode_media: {
        id: "private-graphql-media-1",
        shortcode: "PRIVATE1",
        taken_at_timestamp: 1710000000,
        __typename: "GraphVideo",
        product_type: "clips",
        edge_media_preview_like: { count: 10 },
        edge_media_to_comment: { count: 2 },
        edge_media_to_caption: {
          edges: [
            {
              node: {
                text: Array.from(
                  { length: 40 },
                  (_, index) => `word${index}`,
                ).join(" "),
              },
            },
          ],
        },
        owner: {
          id: "user-private",
          username: "private_author",
          full_name: "Private Author",
          is_private: true,
          is_verified: true,
          email: "secret@example.com",
          phone_number: "+15555555555",
          profile_pic_url: "https://example.com/private.jpg",
          profile_pic_url_hd: "https://example.com/private-hd.jpg",
        },
        display_resources: [
          {
            src: "https://cdn.example.com/private-small.jpg",
            config_width: 640,
            config_height: 800,
          },
          {
            src: "https://cdn.example.com/private-large.jpg",
            config_width: 1440,
            config_height: 1800,
          },
        ],
        video_url: "https://cdn.example.com/private-video.mp4",
      },
    },
  };
}

function apiPostResponse(input: { captionText?: string } = {}) {
  return {
    data: {
      shortcode_media: {
        id: "api-media-1",
        code: "CAR1",
        taken_at: 1710000000,
        media_type: 8,
        product_type: "carousel_container",
        like_count: 30,
        comment_count: 4,
        caption: { text: input.captionText ?? "carousel caption" },
        user: { id: "user-carousel", username: "carousel_author" },
        carousel_media: [
          {
            image_versions2: {
              candidates: [
                {
                  url: "https://cdn.example.com/carousel-1-small.jpg",
                  width: 640,
                  height: 640,
                },
                {
                  url: "https://cdn.example.com/carousel-1-large.jpg",
                  width: 1440,
                  height: 1440,
                },
              ],
            },
          },
          {
            image_versions2: {
              candidates: [
                {
                  url: "https://cdn.example.com/carousel-2-poster.jpg",
                  width: 1080,
                  height: 1350,
                },
              ],
            },
            video_versions: [
              {
                url: "https://cdn.example.com/carousel-2-video.mp4",
                width: 720,
                height: 1280,
              },
            ],
          },
        ],
      },
    },
  };
}

function fallbackPostResponse() {
  return {
    data: {
      xdt_api__v1__clips__home__connection_v2: {
        edges: [
          {
            node: {
              media: {
                id: "fallback-media-other",
                code: "OTHER123",
                media_type: 2,
                caption: { text: "other fallback caption" },
                user: { id: "user-other", username: "other" },
              },
            },
          },
          {
            node: {
              media: {
                id: "fallback-media-match",
                code: "REEL123",
                product_type: "clips",
                media_type: 2,
                caption: { text: "fallback caption" },
                user: { id: "user-2", username: "bob" },
              },
            },
          },
        ],
      },
    },
  };
}

function requestBody(
  fetchImpl: ReturnType<typeof vi.fn<typeof fetch>>,
  index: number,
): URLSearchParams {
  const body = fetchImpl.mock.calls[index]?.[1]?.body;
  if (!(body instanceof URLSearchParams)) {
    throw new Error("Expected URLSearchParams body.");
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
