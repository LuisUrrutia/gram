import { describe, expect, it, vi } from "vitest";
import {
  fetchReplies,
  formatReplies,
  parseRepliesPage,
  prepareRepliesRequest,
  resolveRepliesTarget,
} from "../src/lib/replies.js";

describe("replies lookup", () => {
  it("prepares the replies GET with stable private-web headers", () => {
    const request = prepareRepliesRequest({
      mediaId: "123456789",
      commentId: "18097100069178844",
      cookieHeader: "sessionid=fake-session; csrftoken=fake-csrf",
      tokens: { sessionid: "fake-session", csrftoken: "fake-csrf" },
      pageSize: 50,
      minId: "min-2",
      referer: "https://www.instagram.com/p/ABC123/",
      userAgent: "fake-agent",
    });

    const url = new URL(request.endpoint);
    expect(url.origin).toBe("https://www.instagram.com");
    expect(url.pathname).toBe(
      "/api/v1/media/123456789/comments/18097100069178844/child_comments/",
    );
    expect(url.searchParams.get("is_chronological")).toBe("true");
    expect(url.searchParams.get("paging_direction")).toBe("view_more");
    expect(url.searchParams.get("count")).toBe("50");
    expect(url.searchParams.get("min_id")).toBe("min-2");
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
    expect(resolveRepliesTarget("123456789")).toEqual({
      mediaId: "123456789",
    });
    expect(resolveRepliesTarget("BA")).toEqual({ mediaId: "64" });
    expect(resolveRepliesTarget("https://www.instagram.com/p/BA/")).toEqual({
      mediaId: "64",
      referer: "https://www.instagram.com/p/BA/",
    });
    expect(
      resolveRepliesTarget("https://www.instagram.com/reel/BA/?x=1"),
    ).toEqual({
      mediaId: "64",
      referer: "https://www.instagram.com/reel/BA/",
    });
    expect(resolveRepliesTarget("https://www.instagram.com/tv/BA/")).toEqual({
      mediaId: "64",
      referer: "https://www.instagram.com/tv/BA/",
    });
  });

  it("parses safe reply, parent, and pagination fields", () => {
    const page = parseRepliesPage(repliesPageJson());

    expect(page).toEqual({
      replies: [
        {
          id: "reply-1",
          mediaId: "123456789",
          parentCommentId: "parent-comment-1",
          repliedToCommentId: "reply-0",
          replyRootCommentId: "parent-comment-1",
          text: "safe reply",
          createdAt: 1710000000,
          createdAtUtc: 1710000000,
          likeCount: 4,
          childCommentIndex: 0,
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
      parentComment: {
        id: "parent-comment-1",
        mediaId: "123456789",
        parentCommentId: "root-parent",
        text: "parent comment",
        createdAt: 1709999900,
        createdAtUtc: 1709999900,
        likeCount: 10,
        childCommentCount: 2,
        author: {
          userId: "222",
          username: "bob",
          fullName: "Bob Example",
        },
      },
      pageInfo: {
        childCommentCount: 2,
        hasMoreHeadChildComments: true,
        hasMoreTailChildComments: true,
        nextMinChildCursor: "min-child-2",
        nextMaxChildCursor: "max-child-2",
        status: "ok",
      },
    });
  });

  it("paginates with next_min_child_cursor until the requested limit", async () => {
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        responseJson(
          repliesPageJson({
            replyId: "reply-1",
            nextMinChildCursor: "min-child-2",
            hasMoreHeadChildComments: true,
          }),
        ),
      )
      .mockResolvedValueOnce(
        responseJson(
          repliesPageJson({
            replyId: "reply-2",
            username: "bob",
            nextMinChildCursor: undefined,
            hasMoreHeadChildComments: false,
          }),
        ),
      );

    const result = await fetchReplies({
      mediaId: "123456789",
      commentId: "18097100069178844",
      limit: 2,
      cookieHeader: "sessionid=fake-session; csrftoken=fake-csrf",
      tokens: { sessionid: "fake-session", csrftoken: "fake-csrf" },
      fetchImpl,
    });

    expect(result.replies.map((reply) => reply.id)).toEqual([
      "reply-1",
      "reply-2",
    ]);
    expect(fetchImpl).toHaveBeenCalledTimes(2);
    const firstUrl = new URL(String(fetchImpl.mock.calls[0]?.[0]));
    const secondUrl = new URL(String(fetchImpl.mock.calls[1]?.[0]));
    expect(firstUrl.searchParams.get("min_id")).toBeNull();
    expect(secondUrl.searchParams.get("min_id")).toBe("min-child-2");
    expect(secondUrl.searchParams.get("paging_direction")).toBe("view_more");
  });

  it("follows all child comment pages, keeps count on requests, and ignores limit as the stop condition", async () => {
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        responseJson(
          repliesPageJson({
            replyId: "reply-1",
            nextMinChildCursor: "min-child-2",
            hasMoreHeadChildComments: true,
          }),
        ),
      )
      .mockResolvedValueOnce(
        responseJson(
          repliesPageJson({
            replyId: "reply-2",
            username: "bob",
            nextMinChildCursor: undefined,
            hasMoreHeadChildComments: false,
          }),
        ),
      );

    const result = await fetchReplies({
      mediaId: "123456789",
      commentId: "18097100069178844",
      limit: 1,
      all: true,
      pageSize: 50,
      cookieHeader: "sessionid=fake-session; csrftoken=fake-csrf",
      tokens: { sessionid: "fake-session", csrftoken: "fake-csrf" },
      fetchImpl,
    });

    expect(result.replies.map((reply) => reply.id)).toEqual([
      "reply-1",
      "reply-2",
    ]);
    expect(fetchImpl).toHaveBeenCalledTimes(2);
    const firstUrl = new URL(String(fetchImpl.mock.calls[0]?.[0]));
    const secondUrl = new URL(String(fetchImpl.mock.calls[1]?.[0]));
    expect(firstUrl.searchParams.get("count")).toBe("50");
    expect(secondUrl.searchParams.get("count")).toBe("50");
    expect(firstUrl.searchParams.get("min_id")).toBeNull();
    expect(secondUrl.searchParams.get("min_id")).toBe("min-child-2");
  });

  it("stops gracefully when the child cursor repeats", async () => {
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        responseJson(
          repliesPageJson({
            replyId: "reply-1",
            nextMinChildCursor: "min-child-loop",
            hasMoreHeadChildComments: true,
          }),
        ),
      )
      .mockResolvedValueOnce(
        responseJson(
          repliesPageJson({
            replyId: "reply-2",
            username: "bob",
            nextMinChildCursor: "min-child-loop",
            hasMoreHeadChildComments: true,
          }),
        ),
      );

    const result = await fetchReplies({
      mediaId: "123456789",
      commentId: "18097100069178844",
      limit: 20,
      all: true,
      pageSize: 50,
      cookieHeader: "sessionid=fake-session; csrftoken=fake-csrf",
      tokens: { sessionid: "fake-session", csrftoken: "fake-csrf" },
      fetchImpl,
    });

    expect(result.replies.map((reply) => reply.id)).toEqual([
      "reply-1",
      "reply-2",
    ]);
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it("requires a session cookie before fetching", async () => {
    const fetchImpl = vi.fn<typeof fetch>();

    await expect(
      fetchReplies({
        mediaId: "123456789",
        commentId: "18097100069178844",
        limit: 20,
        cookieHeader: "csrftoken=fake-csrf",
        tokens: { csrftoken: "fake-csrf" },
        fetchImpl,
      }),
    ).rejects.toThrow("Replies lookup requires cookies containing sessionid.");
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("formats concise human-readable output without unsafe fields", () => {
    const parsed = parseRepliesPage(repliesPageJson());
    const output = formatReplies({
      mediaId: "123456789",
      commentId: "18097100069178844",
      ...parsed,
      pageInfo: {
        ...parsed.pageInfo,
        nextMinChildCursor: "min-child-cursor",
      },
    });

    expect(() => JSON.parse(output)).toThrow();
    expect(output).toContain("replies for media_id: 123456789");
    expect(output).toContain("parent_comment_id: 18097100069178844");
    expect(output).toContain("total: 2");
    expect(output).toContain("retrieved: 1");
    expect(output).toContain("parent: @bob (Bob Example)");
    expect(output).toContain("1. @alice (Alice Example) [verified]");
    expect(output).toContain("reply: safe reply");
    expect(output).toContain("reply_id: reply-1");
    expect(output).toContain("likes: 4 | 2024-03-09 16:00 UTC");
    expect(output).toContain("To get more replies, run:");
    expect(output).toContain(
      "  gram replies 123456789 18097100069178844 --min-id 'min-child-cursor'",
    );
    expect(output).not.toContain("fake-session");
    expect(output).not.toContain("fake-csrf");
    expect(output).not.toContain("secret@example.com");
    expect(output).not.toContain("+15555555555");
    expect(output).not.toContain("private.jpg");
    expect(output).not.toContain("profile_pic_url");
    expect(output).not.toContain("next_min_child_cursor");
    expect(output).not.toContain("responseSecret");
  });
});

function repliesPageJson(
  options: {
    replyId?: string;
    username?: string;
    hasMoreHeadChildComments?: boolean;
    hasMoreTailChildComments?: boolean;
    nextMinChildCursor?: string | undefined;
    nextMaxChildCursor?: string;
  } = {},
) {
  const nextMinChildCursor =
    options.nextMinChildCursor === undefined
      ? "min-child-2"
      : options.nextMinChildCursor;
  return {
    child_comment_count: 2,
    child_comments: [
      {
        id: options.replyId ?? "reply-1",
        strong_id__: "reply-strong-id",
        media_id: "123456789",
        parent_comment_id: "parent-comment-1",
        replied_to_comment_id: "reply-0",
        reply_root_comment_id: "parent-comment-1",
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
            options.username === undefined ? "Alice Example" : "Bob Example",
          is_private: false,
          is_verified: options.username === undefined,
          email: "secret@example.com",
          phone_number: "+15555555555",
          profile_pic_url: "https://example.com/private.jpg",
        },
        preview_child_comments: [
          {
            pk: "nested-child-1",
            text: "out of scope",
          },
        ],
      },
      { text: "missing id" },
      { pk: "missing-text" },
    ],
    has_more_head_child_comments: options.hasMoreHeadChildComments ?? true,
    has_more_tail_child_comments: options.hasMoreTailChildComments ?? true,
    parent_comment: {
      pk: "parent-comment-1",
      media_id: "123456789",
      parent_comment_id: "root-parent",
      text: "parent comment",
      created_at: 1709999900,
      created_at_utc: 1709999900,
      comment_like_count: 10,
      child_comment_count: 2,
      user: {
        id: "222",
        username: "bob",
        full_name: "Bob Example",
        profile_pic_url: "https://example.com/private.jpg",
      },
    },
    ...(nextMinChildCursor === undefined
      ? {}
      : { next_min_child_cursor: nextMinChildCursor }),
    ...(options.nextMaxChildCursor === undefined
      ? { next_max_child_cursor: "max-child-2" }
      : { next_max_child_cursor: options.nextMaxChildCursor }),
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
