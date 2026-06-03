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

describe("program help output", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("prints root help with note, whoami, relationship, private-web, and setup commands", async () => {
    const log = vi.spyOn(console, "log").mockImplementation(() => undefined);

    await expect(run([], {})).resolves.toBe(0);

    const output = String(log.mock.calls[0]?.[0]);
    expect(output).toContain("gram note set <text>");
    expect(output).toContain("gram whoami");
    expect(output).toContain("gram following");
    expect(output).toContain("gram followers");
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
      "gram note set sends the live Instagram Note mutation by default",
    );
    expect(output).toContain(
      "following/followers only use non-mutating Instagram GET requests",
    );
    expect(output).toContain(
      "Private-web profile and blocked mutations require --yes",
    );
    expect(output).toContain(
      "blocked list is read-only but still requires authenticated cookies",
    );
  });

  it("prints note help with dry-run and cookie env guidance", async () => {
    const log = vi.spyOn(console, "log").mockImplementation(() => undefined);

    await expect(run(["help", "note"], {})).resolves.toBe(0);

    const output = String(log.mock.calls[0]?.[0]);
    expect(output).toContain("gram note set");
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
    expect(output).toContain("--bridge-path");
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
      "Expected command shape: gram note set <text>, gram whoami, gram following, gram followers, gram profile bio set <text> --yes, gram blocked list, gram blocked block <id|handle> --yes, gram blocked unblock <id|handle> --yes, or gram setup.",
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
