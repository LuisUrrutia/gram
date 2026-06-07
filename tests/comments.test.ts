import { describe, expect, it, vi } from "vitest";
import {
  fetchComments,
  formatComments,
  parseCommentsPage,
  prepareCommentsRequest,
  resolveCommentsTarget,
} from "../src/lib/comments.js";

describe("comments lookup", () => {
  it("prepares the comments GET with stable private-web headers", () => {
    const request = prepareCommentsRequest({
      mediaId: "123456789",
      cookieHeader: "sessionid=fake-session; csrftoken=fake-csrf",
      tokens: { sessionid: "fake-session", csrftoken: "fake-csrf" },
      pageSize: 50,
      minId: '{"cached_comments_cursor":"min-2"}',
      referer: "https://www.instagram.com/p/ABC123/",
      userAgent: "fake-agent",
    });

    const url = new URL(request.endpoint);
    expect(url.origin).toBe("https://www.instagram.com");
    expect(url.pathname).toBe("/api/v1/media/123456789/comments/");
    expect(url.searchParams.get("can_support_threading")).toBe("true");
    expect(url.searchParams.get("permalink_enabled")).toBe("false");
    expect(url.searchParams.get("count")).toBe("50");
    expect(url.searchParams.get("min_id")).toBe(
      '{"cached_comments_cursor":"min-2"}',
    );
    expect(request.method).toBe("GET");
    expect(request.headers).toMatchObject({
      accept: "*/*",
      cookie: "sessionid=fake-session; csrftoken=fake-csrf",
      referer: "https://www.instagram.com/p/ABC123/",
      "user-agent": "fake-agent",
      "x-csrftoken": "fake-csrf",
      "x-ig-app-id": "936619743392459",
      "x-requested-with": "XMLHttpRequest",
    });
  });

  it("resolves numeric media ids, shortcodes, and post URLs without network", () => {
    expect(resolveCommentsTarget("123456789")).toEqual({
      mediaId: "123456789",
    });
    expect(resolveCommentsTarget("BA")).toEqual({ mediaId: "64" });
    expect(resolveCommentsTarget("https://www.instagram.com/p/BA/")).toEqual({
      mediaId: "64",
      referer: "https://www.instagram.com/p/BA/",
    });
    expect(
      resolveCommentsTarget("https://www.instagram.com/reel/BA/?x=1"),
    ).toEqual({
      mediaId: "64",
      referer: "https://www.instagram.com/reel/BA/",
    });
  });

  it("parses safe comment, author, caption, and pagination fields", () => {
    const page = parseCommentsPage(commentsPageJson());

    expect(page).toEqual({
      comments: [
        {
          id: "comment-1",
          mediaId: "123456789",
          text: "safe comment",
          createdAt: 1710000000,
          createdAtUtc: 1710000000,
          likeCount: 3,
          childCommentCount: 1,
          commentIndex: 0,
          isRankedComment: true,
          author: {
            userId: "111",
            username: "alice",
            fullName: "Alice Example",
            isPrivate: false,
            isVerified: true,
          },
        },
      ],
      caption: {
        id: "caption-1",
        text: "safe caption",
        createdAt: 1709999900,
        createdAtUtc: 1709999900,
        author: {
          userId: "222",
          username: "bob",
          fullName: "Bob Example",
        },
      },
      pageInfo: {
        commentCount: 42,
        hasMoreComments: false,
        hasMoreHeadloadComments: true,
        nextMinId: '{"cached_comments_cursor":"min-2"}',
        threadingEnabled: true,
      },
    });
  });

  it("paginates with next_min_id until the requested limit", async () => {
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        responseJson(
          commentsPageJson({
            commentId: "comment-1",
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
            nextMinId: undefined,
            hasMoreHeadloadComments: false,
          }),
        ),
      );

    const result = await fetchComments({
      mediaId: "123456789",
      limit: 2,
      cookieHeader: "sessionid=fake-session; csrftoken=fake-csrf",
      tokens: { sessionid: "fake-session", csrftoken: "fake-csrf" },
      fetchImpl,
    });

    expect(result.comments.map((comment) => comment.id)).toEqual([
      "comment-1",
      "comment-2",
    ]);
    expect(fetchImpl).toHaveBeenCalledTimes(2);
    const firstUrl = new URL(String(fetchImpl.mock.calls[0]?.[0]));
    const secondUrl = new URL(String(fetchImpl.mock.calls[1]?.[0]));
    expect(firstUrl.searchParams.get("min_id")).toBeNull();
    expect(secondUrl.searchParams.get("min_id")).toBe("min-2");
  });

  it("keeps following cursors in all mode until comments are exhausted", async () => {
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        responseJson(
          commentsPageJson({
            commentId: "comment-1",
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
            nextMaxId: "max-3",
            hasMoreComments: true,
            hasMoreHeadloadComments: false,
            nextMinId: undefined,
          }),
        ),
      )
      .mockResolvedValueOnce(
        responseJson(
          commentsPageJson({
            commentId: "comment-3",
            username: "carol",
            hasMoreComments: false,
            hasMoreHeadloadComments: false,
            nextMinId: undefined,
          }),
        ),
      );

    const result = await fetchComments({
      mediaId: "123456789",
      limit: 1,
      all: true,
      pageSize: 50,
      cookieHeader: "sessionid=fake-session; csrftoken=fake-csrf",
      tokens: { sessionid: "fake-session", csrftoken: "fake-csrf" },
      fetchImpl,
    });

    expect(result.comments.map((comment) => comment.id)).toEqual([
      "comment-1",
      "comment-2",
      "comment-3",
    ]);
    expect(fetchImpl).toHaveBeenCalledTimes(3);
    const firstUrl = new URL(String(fetchImpl.mock.calls[0]?.[0]));
    const secondUrl = new URL(String(fetchImpl.mock.calls[1]?.[0]));
    const thirdUrl = new URL(String(fetchImpl.mock.calls[2]?.[0]));
    expect(firstUrl.searchParams.get("count")).toBe("50");
    expect(firstUrl.searchParams.get("min_id")).toBeNull();
    expect(secondUrl.searchParams.get("min_id")).toBe("min-2");
    expect(secondUrl.searchParams.get("max_id")).toBeNull();
    expect(thirdUrl.searchParams.get("max_id")).toBe("max-3");
    expect(thirdUrl.searchParams.get("min_id")).toBeNull();
  });

  it("stops if Instagram repeats the same cursor in all mode", async () => {
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        responseJson(
          commentsPageJson({
            commentId: "comment-1",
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
            nextMinId: "min-2",
            hasMoreHeadloadComments: true,
            nextMaxId: undefined,
          }),
        ),
      );

    const result = await fetchComments({
      mediaId: "123456789",
      limit: 100,
      all: true,
      cookieHeader: "sessionid=fake-session; csrftoken=fake-csrf",
      tokens: { sessionid: "fake-session", csrftoken: "fake-csrf" },
      fetchImpl,
    });

    expect(result.comments.map((comment) => comment.id)).toEqual([
      "comment-1",
      "comment-2",
    ]);
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it("paginates with next_max_id when Instagram exposes tail comments", async () => {
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        responseJson(
          commentsPageJson({
            commentId: "comment-1",
            hasMoreComments: true,
            hasMoreHeadloadComments: false,
            nextMinId: undefined,
            nextMaxId: "max-2",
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

    await fetchComments({
      mediaId: "123456789",
      limit: 2,
      cookieHeader: "sessionid=fake-session",
      tokens: { sessionid: "fake-session" },
      fetchImpl,
    });

    const secondUrl = new URL(String(fetchImpl.mock.calls[1]?.[0]));
    expect(secondUrl.searchParams.get("max_id")).toBe("max-2");
    expect(secondUrl.searchParams.get("min_id")).toBeNull();
  });

  it("requires a session cookie before fetching", async () => {
    const fetchImpl = vi.fn<typeof fetch>();

    await expect(
      fetchComments({
        mediaId: "123456789",
        limit: 20,
        cookieHeader: "csrftoken=fake-csrf",
        tokens: { csrftoken: "fake-csrf" },
        fetchImpl,
      }),
    ).rejects.toThrow("Comments lookup requires cookies containing sessionid.");
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("formats concise human-readable output without unsafe fields", () => {
    const output = formatComments({
      mediaId: "123456789",
      comments: parseCommentsPage(commentsPageJson()).comments,
      caption: parseCommentsPage(commentsPageJson()).caption,
      pageInfo: {
        commentCount: 42,
        hasMoreComments: false,
        hasMoreHeadloadComments: true,
        nextMinId: "min-cursor",
      },
    });

    expect(() => JSON.parse(output)).toThrow();
    expect(output).toContain("comments for media_id: 123456789");
    expect(output).toContain("total: 42");
    expect(output).toContain("retrieved: 1");
    expect(output).toContain("caption: safe caption");
    expect(output).toContain("1. @alice (Alice Example) [verified]");
    expect(output).toContain("comment: safe comment");
    expect(output).toContain("comment_id: comment-1");
    expect(output).toContain("likes: 3 | replies: 1 | 2024-03-09 16:00 UTC");
    expect(output).toContain("To get more comments, run:");
    expect(output).toContain("  gram comments 123456789 --min-id 'min-cursor'");
    expect(output).not.toContain("fake-session");
    expect(output).not.toContain("fake-csrf");
    expect(output).not.toContain("secret@example.com");
    expect(output).not.toContain("+15555555555");
    expect(output).not.toContain("private.jpg");
    expect(output).not.toContain("profile_pic_url");
    expect(output).not.toContain("next_min_id");
    expect(output).not.toContain("responseSecret");
  });
});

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
    options.nextMinId === undefined
      ? '{"cached_comments_cursor":"min-2"}'
      : options.nextMinId;
  return {
    comment_count: 42,
    comments: [
      {
        pk: options.commentId ?? "comment-1",
        strong_id__: "comment-strong-id",
        media_id: "123456789",
        text: "safe comment",
        created_at: 1710000000,
        created_at_utc: 1710000000,
        comment_like_count: 3,
        child_comment_count: 1,
        comment_index: 0,
        is_ranked_comment: true,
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
        preview_child_comments: [
          {
            pk: "child-comment-1",
            text: "out of scope",
          },
        ],
      },
      { text: "missing id" },
      { pk: "missing-text" },
    ],
    caption: {
      pk: "caption-1",
      text: "safe caption",
      created_at: 1709999900,
      created_at_utc: 1709999900,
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
    status: "ok",
    responseSecret: "server-response-value",
  };
}

function responseJson(body: unknown): Response {
  return {
    ok: true,
    status: 200,
    json: async () => body,
  } as Response;
}
