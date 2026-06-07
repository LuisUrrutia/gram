import { describe, expect, it, vi } from "vitest";
import {
  buildTimelineQueryBody,
  buildTimelineQueryVariables,
  encodeTimelineQueryBody,
} from "../src/lib/graphql/timelineQuery.js";
import {
  fetchTimeline,
  formatTimeline,
  parseTimelineHomePageHtml,
  parseTimelinePage,
  prepareTimelineRequest,
} from "../src/lib/timeline.js";

describe("timeline GraphQL query", () => {
  it("builds first-page variables without an empty after cursor", () => {
    const variables = JSON.parse(buildTimelineQueryVariables({ first: 12 }));

    expect(variables).toEqual({
      before: null,
      first: 12,
      last: null,
      variant: "home",
    });
    expect(variables).not.toHaveProperty("after");
  });

  it("builds cursor-page body and form encoding", () => {
    const body = buildTimelineQueryBody({
      first: 12,
      after: "cursor-2",
      docId: "doc-override",
    });
    const variables = JSON.parse(body.variables);
    const encoded = encodeTimelineQueryBody(body);

    expect(body).toMatchObject({
      fb_api_caller_class: "RelayModern",
      fb_api_req_friendly_name:
        "PolarisFeedRootPaginationCachedQuery_subscribe",
      doc_id: "doc-override",
    });
    expect(variables.after).toBe("cursor-2");
    expect(encoded.get("doc_id")).toBe("doc-override");
    expect(encoded.get("fb_api_caller_class")).toBe("RelayModern");
  });

  it("prepares the GraphQL POST with stable timeline headers", () => {
    const request = prepareTimelineRequest({
      cookieHeader: "sessionid=fake-session; csrftoken=fake-csrf",
      tokens: { sessionid: "fake-session", csrftoken: "fake-csrf" },
      after: "cursor-2",
      docId: "doc-override",
      userAgent: "fake-agent",
    });

    expect(request.endpoint).toBe("https://www.instagram.com/graphql/query/");
    expect(request.method).toBe("POST");
    expect(request.headers).toMatchObject({
      "content-type": "application/x-www-form-urlencoded",
      cookie: "sessionid=fake-session; csrftoken=fake-csrf",
      referer: "https://www.instagram.com/",
      "user-agent": "fake-agent",
      "x-csrftoken": "fake-csrf",
      "x-fb-friendly-name": "PolarisFeedRootPaginationCachedQuery_subscribe",
      "x-ig-app-id": "936619743392459",
      "x-requested-with": "XMLHttpRequest",
      "x-root-field-name": "xdt_api__v1__feed__timeline__connection",
    });
    expect(request.body.get("doc_id")).toBe("doc-override");
    expect(JSON.parse(String(request.body.get("variables"))).after).toBe(
      "cursor-2",
    );
  });
});

describe("timeline parsing and fetching", () => {
  it("parses embedded homepage JSON under require[0][3][0].__bbox", () => {
    const page = parseTimelineHomePageHtml(homepageHtml({ hasNextPage: true }));

    expect(page.pageInfo).toEqual({
      hasNextPage: true,
      endCursor: "cursor-2",
      hasPreviousPage: false,
      startCursor: "cursor-1",
    });
    expect(page.items.map((item) => item.id)).toEqual(["media-1", "story-1"]);
  });

  it("parses media and explore_story entries while skipping unsupported feed units", () => {
    const page = parseTimelinePage(timelinePage({ hasNextPage: true }));

    expect(page.pageInfo).toEqual({
      hasNextPage: true,
      endCursor: "cursor-2",
      hasPreviousPage: false,
      startCursor: "cursor-1",
    });
    expect(page.items).toEqual([
      {
        id: "media-1",
        code: "ABC123",
        takenAt: 1710000000,
        mediaType: 1,
        productType: "feed",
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
        source: "media",
      },
      {
        id: "story-1",
        code: "XYZ789",
        mediaType: 2,
        author: { userId: "user-2", username: "bob" },
        source: "explore_story",
      },
    ]);
  });

  it("unwraps explore_story media wrappers from homepage JSON", () => {
    const page = parseTimelinePage(nestedExploreStoryPage());
    const output = formatTimeline(page);

    expect(page.items).toEqual([
      {
        id: "nested-media-1",
        code: "NEST123",
        mediaType: 2,
        productType: "clips",
        likeCount: 7,
        commentCount: 1,
        captionText: "nested caption",
        author: {
          userId: "user-nested",
          username: "nested_author",
          fullName: "Nested Author",
        },
        source: "explore_story",
      },
    ]);
    expect(output).toContain("@nested_author (Nested Author)");
    expect(output).toContain("link: https://www.instagram.com/p/NEST123/");
    expect(output).not.toContain("code: NEST123");
    expect(output).not.toContain("id: nested-media-1");
    expect(output).not.toContain("source: explore_story");
    expect(output).not.toContain("@unknown");
    expect(output).not.toContain("no-code");
    expect(output).not.toContain("wrapper-story-1");
  });

  it("fetches homepage then one cursor page by default when the limit needs more items", async () => {
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        responseHtml(
          homepageHtml({
            hasNextPage: true,
            includeStory: false,
            endCursor: "cursor-1",
          }),
        ),
      )
      .mockResolvedValueOnce(
        responseJson(
          timelinePage({
            hasNextPage: true,
            endCursor: "cursor-3",
            mediaId: "media-2",
            code: "DEF456",
          }),
        ),
      );

    const result = await fetchTimeline({
      limit: 20,
      cookieHeader: "sessionid=fake-session; csrftoken=fake-csrf",
      tokens: { sessionid: "fake-session", csrftoken: "fake-csrf" },
      fetchImpl,
    });

    expect(result.items.map((item) => item.id)).toEqual([
      "media-1",
      "media-2",
      "story-1",
    ]);
    expect(result.pageInfo).toMatchObject({
      hasNextPage: true,
      endCursor: "cursor-3",
    });
    expect(fetchImpl).toHaveBeenCalledTimes(2);
    const firstCall = fetchImpl.mock.calls[0];
    expect(firstCall?.[0]).toBe("https://www.instagram.com/");
    expect(firstCall?.[1]).toMatchObject({ method: "GET" });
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
    expect(secondBody.get("doc_id")).toBe("feed-query-doc");
    expect(requestVariables(fetchImpl, 1)).toMatchObject({
      after: "cursor-1",
      before: null,
      data: {
        device_id: "fake-device-id",
        is_async_ads_double_request: false,
        is_async_ads_in_headload_enabled: true,
        is_async_ads_rti: false,
      },
      first: 12,
      last: null,
      variant: "home",
      __relay_internal__pv__PolarisAIGMAccountLabelEnabledrelayprovider: false,
      __relay_internal__pv__PolarisAIGMMediaWebLabelEnabledrelayprovider: false,
      __relay_internal__pv__PolarisImmersiveFeedChainingEnabledrelayprovider: true,
    });
  });

  it("uses GraphQL pagination when an after cursor is provided", async () => {
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValueOnce(
      responseJson(
        timelinePage({
          hasNextPage: false,
          endCursor: "cursor-3",
          mediaId: "media-3",
          code: "GHI789",
          includeStory: false,
        }),
      ),
    );

    const result = await fetchTimeline({
      limit: 3,
      cookieHeader: "sessionid=fake-session; csrftoken=fake-csrf",
      tokens: { sessionid: "fake-session", csrftoken: "fake-csrf" },
      after: "cursor-2",
      fetchImpl,
    });

    expect(result.items.map((item) => item.id)).toEqual(["media-3"]);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(fetchImpl.mock.calls[0]?.[0]).toBe(
      "https://www.instagram.com/graphql/query/",
    );
    expect(requestVariables(fetchImpl, 0).after).toBe("cursor-2");
  });

  it("uses homepage HTML for the default first page", async () => {
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        responseHtml(homepageHtml({ hasNextPage: false })),
      );

    const result = await fetchTimeline({
      limit: 1,
      cookieHeader: "sessionid=fake-session; csrftoken=fake-csrf",
      tokens: { sessionid: "fake-session", csrftoken: "fake-csrf" },
      fetchImpl,
    });

    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(fetchImpl.mock.calls[0]?.[0]).toBe("https://www.instagram.com/");
    expect(fetchImpl.mock.calls[0]?.[1]).toMatchObject({
      method: "GET",
      headers: expect.objectContaining({
        accept:
          "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8",
        cookie: "sessionid=fake-session; csrftoken=fake-csrf",
        referer: "https://www.instagram.com/",
        "sec-fetch-dest": "document",
        "sec-fetch-mode": "navigate",
        "sec-fetch-site": "none",
        "sec-fetch-user": "?1",
      }),
    });
    expect(result.items.map((item) => item.id)).toEqual(["media-1"]);
  });

  it("throws when GraphQL returns errors before empty output", async () => {
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(responseJson({ errors: [{ message: "bad" }] }));

    await expect(
      fetchTimeline({
        limit: 20,
        cookieHeader: "sessionid=fake-session; csrftoken=fake-csrf",
        tokens: { sessionid: "fake-session", csrftoken: "fake-csrf" },
        after: "cursor-2",
        fetchImpl,
      }),
    ).rejects.toThrow("Instagram timeline GraphQL returned errors.");
  });

  it("keeps malformed missing-connection payloads empty", () => {
    expect(parseTimelinePage({ data: {} })).toEqual({
      items: [],
      pageInfo: { hasNextPage: false },
    });
  });

  it("validates sessionid before fetching", async () => {
    const fetchImpl = vi.fn<typeof fetch>();

    await expect(
      fetchTimeline({
        limit: 20,
        cookieHeader: "csrftoken=fake-csrf",
        tokens: { csrftoken: "fake-csrf" },
        fetchImpl,
      }),
    ).rejects.toThrow("Timeline lookup requires cookies containing sessionid.");
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("formats timeline output as readable cards without debug fields", () => {
    const output = formatTimeline(parseTimelinePage(timelinePage({})));

    expect(output).toContain("timeline for current user - 2 posts");
    expect(output).toContain("@alice (Alice Example)");
    expect(output).toContain("safe caption");
    expect(output).toContain("link: https://www.instagram.com/p/ABC123/");
    expect(output).toContain("feed | likes: 10 | comments: 2");
    expect(output).toContain("2024-03-09 16:00 UTC");
    expect(output).toContain("----------------------------------------");
    expect(output).not.toContain("code: ABC123");
    expect(output).not.toContain("id: media-1");
    expect(output).not.toContain("source: media");
    expect(output).not.toContain("end_cursor");
    expect(output).not.toContain("has_next_page");
    expect(output).not.toContain("cursor-2");
    expect(output).not.toContain("fake-session");
    expect(output).not.toContain("fake-csrf");
    expect(output).not.toContain("secret@example.com");
    expect(output).not.toContain("+15555555555");
    expect(output).not.toContain("private.jpg");
    expect(output).not.toContain("image_versions2");
  });

  it("ends with an --after command when a next cursor is available", () => {
    const output = formatTimeline(
      parseTimelinePage(
        timelinePage({ hasNextPage: true, endCursor: "cursor-next" }),
      ),
    );

    expect(output).toContain("To get more timeline posts, run:");
    expect(output).toContain("  gram timeline --after 'cursor-next'");
    expect(output).not.toContain("end_cursor");
    expect(output).not.toContain("has_next_page");
  });

  it("truncates captions by default and keeps them with fullCaptions", () => {
    const longCaption = `${"long caption ".repeat(30)}visible tail`;
    const page = parseTimelinePage(timelinePage({ captionText: longCaption }));

    const defaultOutput = formatTimeline(page);
    const fullOutput = formatTimeline(page, { fullCaptions: true });

    expect(defaultOutput).toContain("caption: long caption");
    expect(defaultOutput).toContain("...");
    expect(defaultOutput).not.toContain("visible tail");
    expect(fullOutput).toContain("visible tail");
  });

  it("keeps private and verified markers while wrapping long captions with aligned labels", () => {
    const page = parseTimelinePage(privateTimelinePage());
    const output = formatTimeline(page, { fullCaptions: true });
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
  });

  it("shows raw timeline fields only in verbose output", () => {
    const page = parseTimelinePage(timelinePage({}));

    const output = formatTimeline(page, { verbose: true });

    expect(output).toContain("raw: id: media-1 | code: ABC123 | source: media");
    expect(output).toContain(
      "raw: id: story-1 | code: XYZ789 | source: explore_story",
    );
  });

  it("extracts best media links and prints them only when requested", () => {
    const page = parseTimelinePage(mediaLinksTimelinePage());

    expect(page.items[0]?.mediaLinks).toEqual([
      {
        kind: "image",
        url: "https://cdn.example.com/photo-large.jpg",
        width: 1440,
        height: 1800,
      },
      {
        kind: "video",
        url: "https://cdn.example.com/video-large.mp4",
        width: 1080,
        height: 1920,
      },
    ]);
    expect(page.items[1]?.mediaLinks).toEqual([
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

    const defaultOutput = formatTimeline(page);
    const mediaOutput = formatTimeline(page, { mediaLinks: true });

    expect(defaultOutput).not.toContain("cdn.example.com");
    expect(mediaOutput).toContain(
      "media image: https://cdn.example.com/photo-large.jpg",
    );
    expect(mediaOutput).toContain(
      "media video: https://cdn.example.com/video-large.mp4",
    );
    expect(mediaOutput).toContain(
      "carousel 1 image: https://cdn.example.com/carousel-1-large.jpg",
    );
    expect(mediaOutput).toContain(
      "carousel 2 image: https://cdn.example.com/carousel-2-poster.jpg",
    );
    expect(mediaOutput).toContain(
      "carousel 2 video: https://cdn.example.com/carousel-2-video.mp4",
    );
    expect(mediaOutput.indexOf("carousel 1 image")).toBeLessThan(
      mediaOutput.indexOf("carousel 2 image"),
    );
    expect(mediaOutput).not.toContain("photo-small.jpg");
    expect(mediaOutput).not.toContain("video-small.mp4");
  });
});

function timelinePage(input: {
  hasNextPage?: boolean;
  endCursor?: string;
  mediaId?: string;
  code?: string;
  captionText?: string;
  includeStory?: boolean;
}) {
  return {
    data: {
      xdt_api__v1__feed__timeline__connection: {
        edges: [
          {
            node: {
              media: {
                id: input.mediaId ?? "media-1",
                pk: "pk-1",
                code: input.code ?? "ABC123",
                taken_at: 1710000000,
                media_type: 1,
                product_type: "feed",
                like_count: 10,
                comment_count: 2,
                caption: { text: input.captionText ?? "safe caption" },
                user: {
                  id: "user-1",
                  username: "alice",
                  full_name: "Alice Example",
                  is_private: false,
                  is_verified: true,
                  email: "secret@example.com",
                  phone_number: "+15555555555",
                  profile_pic_url: "https://example.com/private.jpg",
                },
                image_versions2: { candidates: [{ url: "private.jpg" }] },
              },
            },
          },
          ...(input.includeStory === false
            ? []
            : [
                { node: { ad: { id: "ad-1" } } },
                {
                  node: {
                    explore_story: {
                      id: "story-1",
                      code: "XYZ789",
                      media_type: 2,
                      user: { id: "user-2", username: "bob" },
                    },
                  },
                },
                { node: { media: { code: "missing-id" } } },
              ]),
        ],
        page_info: {
          has_next_page: input.hasNextPage ?? false,
          end_cursor: input.endCursor ?? "cursor-2",
          has_previous_page: false,
          start_cursor: "cursor-1",
        },
      },
    },
  };
}

function nestedExploreStoryPage() {
  return {
    data: {
      xdt_api__v1__feed__timeline__connection: {
        edges: [
          {
            node: {
              explore_story: {
                id: "wrapper-story-1",
                inventory_source: "explore",
                view_state_item_type: "explore_story",
                media: {
                  id: "nested-media-1",
                  pk: "nested-pk-1",
                  code: "NEST123",
                  media_type: 2,
                  product_type: "clips",
                  like_count: 7,
                  comment_count: 1,
                  caption: { text: "nested caption" },
                  user: {
                    id: "user-nested",
                    username: "nested_author",
                    full_name: "Nested Author",
                  },
                },
              },
            },
          },
        ],
        page_info: { has_next_page: false },
      },
    },
  };
}

function privateTimelinePage() {
  return {
    data: {
      xdt_api__v1__feed__timeline__connection: {
        edges: [
          {
            node: {
              media: {
                id: "private-media-1",
                code: "PRIVATE1",
                taken_at: 1710000000,
                media_type: 1,
                product_type: "feed",
                like_count: 10,
                comment_count: 2,
                caption: {
                  text: Array.from(
                    { length: 40 },
                    (_, index) => `word${index}`,
                  ).join(" "),
                },
                user: {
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
                image_versions2: { candidates: [{ url: "private.jpg" }] },
              },
            },
          },
        ],
        page_info: { has_next_page: false },
      },
    },
  };
}

function mediaLinksTimelinePage() {
  return {
    data: {
      xdt_api__v1__feed__timeline__connection: {
        edges: [
          {
            node: {
              media: {
                id: "media-link-1",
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
              },
            },
          },
          {
            node: {
              media: {
                id: "carousel-media-1",
                code: "CAR1",
                user: { id: "user-carousel", username: "carousel_author" },
                image_versions2: {
                  candidates: [
                    {
                      url: "https://cdn.example.com/carousel-cover.jpg",
                      width: 1080,
                      height: 1080,
                    },
                  ],
                },
                carousel_media: [
                  {
                    id: "carousel-child-1",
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
                    id: "carousel-child-2",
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
          },
        ],
        page_info: { has_next_page: false },
      },
    },
  };
}

function homepageHtml(input: {
  hasNextPage?: boolean;
  includeStory?: boolean;
  endCursor?: string;
}) {
  const page = timelinePage({
    ...(input.hasNextPage === undefined
      ? {}
      : { hasNextPage: input.hasNextPage }),
    ...(input.includeStory === undefined
      ? {}
      : { includeStory: input.includeStory }),
    ...(input.endCursor === undefined ? {} : { endCursor: input.endCursor }),
  });

  return `
    <html>
      <body>
        <script type="application/json">${htmlEntityEncode(
          JSON.stringify({
            expectedPreloaders: [timelineFeedPreloader()],
            require: [
              [
                null,
                null,
                null,
                [
                  {
                    __bbox: {
                      result: {
                        data: {
                          xdt_api__v1__feed__timeline__connection:
                            page.data.xdt_api__v1__feed__timeline__connection,
                        },
                      },
                    },
                  },
                ],
              ],
            ],
          }),
        )}</script>
      </body>
    </html>
  `;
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
        rti_delivery_backend: "fake-backend",
      },
      first: 3,
      variant: "home",
      __relay_internal__pv__PolarisAIGMAccountLabelEnabledrelayprovider: false,
      __relay_internal__pv__PolarisAIGMMediaWebLabelEnabledrelayprovider: false,
      __relay_internal__pv__PolarisImmersiveFeedChainingEnabledrelayprovider: true,
    },
  };
}

function htmlEntityEncode(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

function requestVariables(
  fetchImpl: ReturnType<typeof vi.fn<typeof fetch>>,
  index: number,
) {
  const init = fetchImpl.mock.calls[index]?.[1];
  const body = init?.body;
  if (!(body instanceof URLSearchParams)) {
    throw new Error("Expected URLSearchParams body.");
  }
  return JSON.parse(String(body.get("variables"))) as Record<string, unknown>;
}

function responseJson(body: unknown): Response {
  return {
    ok: true,
    status: 200,
    json: async () => body,
  } as Response;
}

function responseHtml(body: string): Response {
  return {
    ok: true,
    status: 200,
    text: async () => body,
  } as Response;
}
