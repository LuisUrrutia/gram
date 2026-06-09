import { describe, expect, it } from "vitest";
import {
  helpGuidance,
  ROOT_COMMAND_ROWS,
  ROOT_USAGE_ROWS,
  SUPPORTED_HELP_TOPICS,
} from "../src/cli/commandGrammar.js";
import { helpText } from "../src/cli/help.js";
import { parseCliArgs } from "../src/cli/options.js";

describe("CLI option parsing", () => {
  it("parses note as a read-only current note lookup", () => {
    expect(parseCliArgs(["note"])).toEqual({
      kind: "note-get",
      options: {},
    });
    expect(parseCliArgs(["note", "--browser", "chrome"])).toEqual({
      kind: "note-get",
      options: { browser: "chrome" },
    });
  });

  it("parses note set as live execution unless dry-run is present", () => {
    expect(
      parseCliArgs(["note", "set", "hello", "--browser", "chrome"]),
    ).toEqual({
      kind: "note-set",
      options: {
        text: "hello",
        dryRun: false,
        browser: "chrome",
        resolveWebTokens: false,
      },
    });
  });

  it("parses explicit dry-run and token overrides", () => {
    expect(
      parseCliArgs([
        "note",
        "set",
        "hello",
        "--dry-run",
        "--actor-id",
        "12345",
        "--lsd",
        "fake-lsd",
        "--fb-dtsg",
        "fake-dtsg",
        "--jazoest",
        "fake-jazoest",
      ]),
    ).toEqual({
      kind: "note-set",
      options: {
        text: "hello",
        dryRun: true,
        actorId: "12345",
        lsd: "fake-lsd",
        fbDtsg: "fake-dtsg",
        jazoest: "fake-jazoest",
        resolveWebTokens: false,
      },
    });
  });

  it("rejects unsupported browsers", () => {
    for (const browser of ["opera", "dia"]) {
      expect(() =>
        parseCliArgs(["note", "set", "hello", "--browser", browser]),
      ).toThrow(
        "--browser must be one of: chrome, arc, brave, safari, firefox.",
      );
    }
  });

  it("parses setup with empty options", () => {
    expect(parseCliArgs(["setup"])).toEqual({
      kind: "setup",
      options: {},
    });
  });

  it("parses setup with browser and profile", () => {
    expect(
      parseCliArgs(["setup", "--browser", "chrome", "--profile", "Default"]),
    ).toEqual({
      kind: "setup",
      options: {
        browser: "chrome",
        profile: "Default",
      },
    });
  });

  it("parses note set with shared cookie-like options", () => {
    expect(
      parseCliArgs([
        "note",
        "set",
        "hello",
        "--dry-run",
        "--browser",
        "arc",
        "--profile",
        "Default",
        "--cookie-header",
        "sessionid=fake-session",
        "--user-agent",
        "fake-agent",
      ]),
    ).toEqual({
      kind: "note-set",
      options: {
        text: "hello",
        dryRun: true,
        browser: "arc",
        profile: "Default",
        cookieHeader: "sessionid=fake-session",
        userAgent: "fake-agent",
        resolveWebTokens: false,
      },
    });
  });

  it("rejects removed bridge path options", () => {
    expect(() =>
      parseCliArgs(["setup", "--bridge-path", "/tmp/bridge"]),
    ).toThrow("Unknown option '--bridge-path'");
  });

  it("parses setup help entrypoints", () => {
    expect(parseCliArgs(["help", "setup"])).toEqual({
      kind: "help",
      topic: "setup",
    });
    expect(parseCliArgs(["setup", "--help"])).toEqual({
      kind: "help",
      topic: "setup",
    });
  });

  it("rejects extra help positionals with command-generic guidance", () => {
    expect(() => parseCliArgs(["help", "setup", "extra"])).toThrow(
      "Expected command shape: gram help [command].",
    );
  });

  it("supports every help topic from the command grammar", () => {
    for (const topic of SUPPORTED_HELP_TOPICS) {
      expect(parseCliArgs(["help", topic])).toEqual({
        kind: "help",
        topic,
      });
    }
  });

  it("prints root help rows from the command grammar catalogue", () => {
    const output = helpText();

    for (const usageRow of ROOT_USAGE_ROWS) {
      expect(output).toContain(`  ${usageRow}`);
    }
    for (const commandRow of ROOT_COMMAND_ROWS) {
      expect(output).toContain(`  ${commandRow}`);
    }
  });

  it("keeps unknown command root guidance behavior", () => {
    expect(helpGuidance("unknown")).toBe(
      "Run `gram help` for available commands.",
    );
    expect(() => parseCliArgs(["unknown"])).toThrow(
      "gram note, gram note set <text>, gram whoami, gram following, gram followers",
    );
  });

  it("rejects unsupported setup browsers", () => {
    expect(() => parseCliArgs(["setup", "--browser", "opera"])).toThrow(
      "--browser must be one of",
    );
  });

  it("prioritizes help flags over note and blocked mutation parsing", () => {
    expect(parseCliArgs(["note", "--help"])).toEqual({
      kind: "help",
      topic: "note",
    });
    expect(parseCliArgs(["note", "set", "--help"])).toEqual({
      kind: "help",
      topic: "note",
    });
    expect(parseCliArgs(["note", "set", "-h"])).toEqual({
      kind: "help",
      topic: "note",
    });
    expect(parseCliArgs(["blocked", "block", "12345", "--help"])).toEqual({
      kind: "help",
      topic: "blocked",
    });
    expect(parseCliArgs(["blocked", "block", "12345", "-h"])).toEqual({
      kind: "help",
      topic: "blocked",
    });
  });

  it("rejects unknown note positionals without adding a get alias", () => {
    expect(() => parseCliArgs(["note", "extra"])).toThrow(
      "Expected command shape: gram note [options] or gram note set <text> [options].",
    );
    expect(() => parseCliArgs(["note", "get"])).toThrow(
      "Expected command shape: gram note [options] or gram note set <text> [options].",
    );
  });

  it("rejects setup positionals", () => {
    expect(() => parseCliArgs(["setup", "extra"])).toThrow(
      "Expected command shape: gram setup [options].",
    );
  });

  it("rejects unknown commands with setup guidance", () => {
    expect(() => parseCliArgs(["unknown"])).toThrow(
      "gram comments <media-id|post-url|shortcode>",
    );
    expect(() => parseCliArgs(["unknown"])).toThrow("gram replies");
  });

  it("parses whoami with browser cookie options", () => {
    expect(parseCliArgs(["whoami", "--browser", "arc"])).toEqual({
      kind: "whoami",
      options: { browser: "arc" },
    });
  });

  it("parses whoami with manual cookie options", () => {
    expect(
      parseCliArgs([
        "whoami",
        "--cookie-header",
        "sessionid=fake-session",
        "--user-agent",
        "fake-agent",
      ]),
    ).toEqual({
      kind: "whoami",
      options: {
        cookieHeader: "sessionid=fake-session",
        userAgent: "fake-agent",
      },
    });
  });

  it("parses command-specific whoami help", () => {
    expect(parseCliArgs(["help", "whoami"])).toEqual({
      kind: "help",
      topic: "whoami",
    });
    expect(parseCliArgs(["whoami", "--help"])).toEqual({
      kind: "help",
      topic: "whoami",
    });
  });

  it("rejects extra whoami positionals", () => {
    expect(() => parseCliArgs(["whoami", "extra"])).toThrow(
      "gram whoami [options]",
    );
  });

  it("parses following with default and explicit limits", () => {
    expect(parseCliArgs(["following"])).toEqual({
      kind: "following",
      options: { limit: 20 },
    });
    expect(parseCliArgs(["following", "-n", "20"])).toEqual({
      kind: "following",
      options: { limit: 20 },
    });
    expect(parseCliArgs(["following", "--limit", "10"])).toEqual({
      kind: "following",
      options: { limit: 10 },
    });
  });

  it("parses following with target user and cookie options", () => {
    expect(
      parseCliArgs([
        "following",
        "--user",
        "luisurrutiaf",
        "-n",
        "10",
        "--cookie-header",
        "sessionid=fake-session",
        "--user-agent",
        "fake-agent",
      ]),
    ).toEqual({
      kind: "following",
      options: {
        user: "luisurrutiaf",
        limit: 10,
        cookieHeader: "sessionid=fake-session",
        userAgent: "fake-agent",
      },
    });
  });

  it("parses followers with default and explicit limits", () => {
    expect(parseCliArgs(["followers"])).toEqual({
      kind: "followers",
      options: { limit: 20 },
    });
    expect(parseCliArgs(["followers", "-n", "20"])).toEqual({
      kind: "followers",
      options: { limit: 20 },
    });
    expect(
      parseCliArgs(["followers", "--user", "12345678", "--limit", "10"]),
    ).toEqual({
      kind: "followers",
      options: { user: "12345678", limit: 10 },
    });
  });

  it("parses command-specific relationship help", () => {
    expect(parseCliArgs(["help", "following"])).toEqual({
      kind: "help",
      topic: "following",
    });
    expect(parseCliArgs(["following", "--help"])).toEqual({
      kind: "help",
      topic: "following",
    });
    expect(parseCliArgs(["help", "followers"])).toEqual({
      kind: "help",
      topic: "followers",
    });
    expect(parseCliArgs(["followers", "--help"])).toEqual({
      kind: "help",
      topic: "followers",
    });
  });

  it("rejects invalid relationship limits", () => {
    for (const limit of ["abc", "1.5", "0", "-1", "101"]) {
      expect(() => parseCliArgs(["following", "--limit", limit])).toThrow(
        "--limit must be an integer from 1 to 100.",
      );
      expect(() => parseCliArgs(["followers", "-n", limit])).toThrow(
        "--limit must be an integer from 1 to 100.",
      );
    }
  });

  it("rejects extra relationship positionals", () => {
    expect(() => parseCliArgs(["following", "extra"])).toThrow(
      "gram following [options]",
    );
    expect(() => parseCliArgs(["followers", "extra"])).toThrow(
      "gram followers [options]",
    );
  });

  it("parses likers post URLs with the default limit", () => {
    expect(
      parseCliArgs(["likers", "https://www.instagram.com/p/DYj22UUMMYZ/"]),
    ).toEqual({
      kind: "likers",
      options: {
        post: "https://www.instagram.com/p/DYj22UUMMYZ/",
        limit: 20,
      },
    });
  });

  it("parses likers bare shortcodes with limits and cookie options", () => {
    expect(
      parseCliArgs([
        "likers",
        "DYj22UUMMYZ",
        "-n",
        "10",
        "--browser",
        "chrome",
        "--profile",
        "Default",
        "--cookie-header",
        "sessionid=fake-session; csrftoken=fake-csrf",
        "--user-agent",
        "fake-agent",
      ]),
    ).toEqual({
      kind: "likers",
      options: {
        post: "DYj22UUMMYZ",
        limit: 10,
        browser: "chrome",
        profile: "Default",
        cookieHeader: "sessionid=fake-session; csrftoken=fake-csrf",
        userAgent: "fake-agent",
      },
    });

    expect(
      parseCliArgs(["likers", "DYj22UUMMYZ", "--after", "cursor-2"]),
    ).toEqual({
      kind: "likers",
      options: {
        post: "DYj22UUMMYZ",
        limit: 20,
        after: "cursor-2",
      },
    });

    expect(parseCliArgs(["likers", "DYj22UUMMYZ", "--all"])).toEqual({
      kind: "likers",
      options: {
        post: "DYj22UUMMYZ",
        limit: 20,
        all: true,
      },
    });

    expect(
      parseCliArgs([
        "likers",
        "DYj22UUMMYZ",
        "--all",
        "-n",
        "50",
        "--after",
        "cursor-2",
      ]),
    ).toEqual({
      kind: "likers",
      options: {
        post: "DYj22UUMMYZ",
        limit: 50,
        all: true,
        after: "cursor-2",
      },
    });

    expect(parseCliArgs(["likers", "DYj22UUMMYZ", "--limit", "100"])).toEqual({
      kind: "likers",
      options: {
        post: "DYj22UUMMYZ",
        limit: 100,
      },
    });
  });

  it("parses likers help entrypoints", () => {
    expect(parseCliArgs(["help", "likers"])).toEqual({
      kind: "help",
      topic: "likers",
    });
    expect(parseCliArgs(["likers", "--help"])).toEqual({
      kind: "help",
      topic: "likers",
    });
  });

  it("rejects likers without a post, legacy media option, extra positionals, or invalid limits", () => {
    expect(() => parseCliArgs(["likers"])).toThrow(
      "Likers require an Instagram post URL or shortcode.",
    );

    expect(() => parseCliArgs(["likers", "DYj22UUMMYZ", "extra"])).toThrow(
      "Expected command shape: gram likers <post-url-or-shortcode> [options].",
    );

    expect(() => parseCliArgs(["likers", "--media", "123_456"])).toThrow(
      "--media is no longer supported",
    );
    expect(() => parseCliArgs(["likers", "--media=123_456"])).toThrow(
      "post URL or shortcode",
    );

    for (const limit of ["abc", "1.5", "0", "-1", "101"]) {
      expect(() =>
        parseCliArgs(["likers", "DYj22UUMMYZ", "--limit", limit]),
      ).toThrow("--limit must be an integer from 1 to 100.");
      expect(() =>
        parseCliArgs(["likers", "DYj22UUMMYZ", "-n", limit]),
      ).toThrow("--limit must be an integer from 1 to 100.");
    }
  });

  it("rejects missing relationship limit values", () => {
    expect(() => parseCliArgs(["following", "--limit"])).toThrow(
      "--limit must be an integer from 1 to 100.",
    );
    expect(() => parseCliArgs(["followers", "-n"])).toThrow(
      "--limit must be an integer from 1 to 100.",
    );
  });

  it("parses timeline with default and explicit pagination options", () => {
    expect(parseCliArgs(["timeline"])).toEqual({
      kind: "timeline",
      options: { limit: 20 },
    });
    expect(
      parseCliArgs([
        "timeline",
        "-n",
        "10",
        "--after",
        "cursor-2",
        "--doc-id",
        "doc-override",
        "--cookie-header",
        "sessionid=fake-session",
        "--user-agent",
        "fake-agent",
        "--full-captions",
        "--media-links",
        "--verbose",
      ]),
    ).toEqual({
      kind: "timeline",
      options: {
        limit: 10,
        after: "cursor-2",
        docId: "doc-override",
        cookieHeader: "sessionid=fake-session",
        userAgent: "fake-agent",
        fullCaptions: true,
        mediaLinks: true,
        verbose: true,
      },
    });
  });

  it("parses command-specific timeline help", () => {
    expect(parseCliArgs(["help", "timeline"])).toEqual({
      kind: "help",
      topic: "timeline",
    });
    expect(parseCliArgs(["timeline", "--help"])).toEqual({
      kind: "help",
      topic: "timeline",
    });
  });

  it("parses post with raw shortcode and explicit display options", () => {
    expect(
      parseCliArgs([
        "post",
        "ABC123",
        "--doc-id",
        "doc-override",
        "--cookie-header",
        "sessionid=fake-session",
        "--user-agent",
        "fake-agent",
        "--full-caption",
        "--media-links",
        "--verbose",
      ]),
    ).toEqual({
      kind: "post",
      options: {
        shortcodeOrUrl: "ABC123",
        docId: "doc-override",
        cookieHeader: "sessionid=fake-session",
        userAgent: "fake-agent",
        fullCaption: true,
        mediaLinks: true,
        verbose: true,
      },
    });
  });

  it("parses post help and rejects missing or extra targets", () => {
    expect(parseCliArgs(["help", "post"])).toEqual({
      kind: "help",
      topic: "post",
    });
    expect(parseCliArgs(["post", "--help"])).toEqual({
      kind: "help",
      topic: "post",
    });
    expect(() => parseCliArgs(["post"])).toThrow(
      "gram post <shortcode-or-url> [options]",
    );
    expect(() => parseCliArgs(["post", "one", "two"])).toThrow(
      "gram post <shortcode-or-url> [options]",
    );
  });

  it("rejects invalid timeline limits and positionals", () => {
    for (const limit of ["abc", "1.5", "0", "-1", "101"]) {
      expect(() => parseCliArgs(["timeline", "--limit", limit])).toThrow(
        "--limit must be an integer from 1 to 100.",
      );
    }
    expect(() => parseCliArgs(["timeline", "extra"])).toThrow(
      "gram timeline [options]",
    );
  });

  it("parses comments with target, limits, all mode, cursors, and cookie options", () => {
    expect(parseCliArgs(["comments", "123456789"])).toEqual({
      kind: "comments",
      options: { target: "123456789", limit: 20 },
    });
    expect(parseCliArgs(["comments", "123456789", "--all"])).toEqual({
      kind: "comments",
      options: { target: "123456789", limit: 20, all: true },
    });
    expect(
      parseCliArgs([
        "comments",
        "https://www.instagram.com/p/BA/",
        "-n",
        "10",
        "--min-id",
        "min-2",
        "--max-id",
        "max-2",
        "--page-size",
        "50",
        "--cookie-header",
        "sessionid=fake-session",
        "--user-agent",
        "fake-agent",
      ]),
    ).toEqual({
      kind: "comments",
      options: {
        target: "https://www.instagram.com/p/BA/",
        limit: 10,
        minId: "min-2",
        maxId: "max-2",
        pageSize: 50,
        cookieHeader: "sessionid=fake-session",
        userAgent: "fake-agent",
      },
    });
    expect(parseCliArgs(["comments", "BA"])).toEqual({
      kind: "comments",
      options: { target: "BA", limit: 20 },
    });
    expect(
      parseCliArgs(["comments", "BA", "--all", "--page-size", "60"]),
    ).toEqual({
      kind: "comments",
      options: { target: "BA", limit: 20, all: true, pageSize: 60 },
    });
  });

  it("parses command-specific comments help", () => {
    expect(parseCliArgs(["help", "comments"])).toEqual({
      kind: "help",
      topic: "comments",
    });
    expect(parseCliArgs(["comments", "--help"])).toEqual({
      kind: "help",
      topic: "comments",
    });
  });

  it("parses replies with target, limit, cursor, and cookie options", () => {
    expect(parseCliArgs(["replies", "123456789", "18097100069178844"])).toEqual(
      {
        kind: "replies",
        options: {
          target: "123456789",
          commentId: "18097100069178844",
          limit: 20,
        },
      },
    );
    expect(
      parseCliArgs([
        "replies",
        "https://www.instagram.com/p/BA/",
        "18097100069178844",
        "-n",
        "10",
        "--min-id",
        "min-2",
        "--cookie-header",
        "sessionid=fake-session",
        "--user-agent",
        "fake-agent",
      ]),
    ).toEqual({
      kind: "replies",
      options: {
        target: "https://www.instagram.com/p/BA/",
        commentId: "18097100069178844",
        limit: 10,
        minId: "min-2",
        cookieHeader: "sessionid=fake-session",
        userAgent: "fake-agent",
      },
    });

    expect(parseCliArgs(["replies", "BA", "123456789", "--all"])).toEqual({
      kind: "replies",
      options: { target: "BA", commentId: "123456789", limit: 20, all: true },
    });

    expect(
      parseCliArgs([
        "replies",
        "BA",
        "123456789",
        "--all",
        "--page-size",
        "50",
      ]),
    ).toEqual({
      kind: "replies",
      options: {
        target: "BA",
        commentId: "123456789",
        limit: 20,
        all: true,
        pageSize: 50,
      },
    });
  });

  it("parses command-specific replies help", () => {
    expect(parseCliArgs(["help", "replies"])).toEqual({
      kind: "help",
      topic: "replies",
    });
    expect(parseCliArgs(["replies", "--help"])).toEqual({
      kind: "help",
      topic: "replies",
    });
  });

  it("rejects invalid replies limits and target shapes", () => {
    for (const limit of ["abc", "1.5", "0", "-1", "101"]) {
      expect(() =>
        parseCliArgs([
          "replies",
          "123456789",
          "18097100069178844",
          "--limit",
          limit,
        ]),
      ).toThrow("--limit must be an integer from 1 to 100.");
    }
    expect(() => parseCliArgs(["replies"])).toThrow(
      "Expected command shape: gram replies <media-id|post-url|shortcode> <comment-id> [options].",
    );
    expect(() => parseCliArgs(["replies", "123456789"])).toThrow(
      "Expected command shape: gram replies <media-id|post-url|shortcode> <comment-id> [options].",
    );
    expect(() => parseCliArgs(["replies", "one", "two", "three"])).toThrow(
      "Expected command shape: gram replies <media-id|post-url|shortcode> <comment-id> [options].",
    );
    for (const pageSize of ["abc", "1.5", "0", "-1", "101"]) {
      expect(() =>
        parseCliArgs([
          "replies",
          "123456789",
          "18097100069178844",
          "--page-size",
          pageSize,
        ]),
      ).toThrow("--page-size must be an integer from 1 to 100.");
    }
  });

  it("rejects missing page-size values", () => {
    expect(() =>
      parseCliArgs(["comments", "123456789", "--page-size"]),
    ).toThrow("--page-size must be an integer from 1 to 100.");
    expect(() =>
      parseCliArgs([
        "replies",
        "123456789",
        "18097100069178844",
        "--page-size",
      ]),
    ).toThrow("--page-size must be an integer from 1 to 100.");
  });

  it("rejects invalid comments limits and target shapes", () => {
    for (const limit of ["abc", "1.5", "0", "-1", "101"]) {
      expect(() =>
        parseCliArgs(["comments", "123456789", "--limit", limit]),
      ).toThrow("--limit must be an integer from 1 to 100.");
    }
    for (const pageSize of ["abc", "1.5", "0", "-1", "101"]) {
      expect(() =>
        parseCliArgs(["comments", "123456789", "--page-size", pageSize]),
      ).toThrow("--page-size must be an integer from 1 to 100.");
    }
    expect(() => parseCliArgs(["comments"])).toThrow(
      "Expected command shape: gram comments <media-id|post-url|shortcode> [options].",
    );
    expect(() => parseCliArgs(["comments", "one", "two"])).toThrow(
      "Expected command shape: gram comments <media-id|post-url|shortcode> [options].",
    );
  });

  it("parses profile bio set with yes and cookie options", () => {
    expect(
      parseCliArgs([
        "profile",
        "bio",
        "set",
        "new bio",
        "--yes",
        "--cookie-header",
        "sessionid=fake-session; csrftoken=fake-csrf",
        "--user-agent",
        "fake-agent",
      ]),
    ).toEqual({
      kind: "profile-bio-set",
      options: {
        text: "new bio",
        yes: true,
        cookieHeader: "sessionid=fake-session; csrftoken=fake-csrf",
        userAgent: "fake-agent",
      },
    });
  });

  it("rejects profile bio set unless it has exactly one non-empty text and yes", () => {
    expect(() => parseCliArgs(["profile", "bio", "set", "new bio"])).toThrow(
      "Profile bio update requires --yes.",
    );
    expect(() => parseCliArgs(["profile", "bio", "set", "", "--yes"])).toThrow(
      "Profile bio text cannot be empty.",
    );
    expect(() =>
      parseCliArgs(["profile", "bio", "set", "one", "two", "--yes"]),
    ).toThrow("Provide exactly one profile bio text argument.");
  });

  it("parses blocked mutations with yes and cookie options", () => {
    expect(
      parseCliArgs([
        "blocked",
        "block",
        "12345",
        "--yes",
        "--browser",
        "brave",
        "--profile",
        "Default",
      ]),
    ).toEqual({
      kind: "blocked-block",
      options: {
        target: "12345",
        yes: true,
        browser: "brave",
        profile: "Default",
      },
    });

    expect(
      parseCliArgs([
        "blocked",
        "unblock",
        "12345",
        "--yes",
        "--cookie-header",
        "sessionid=fake-session; csrftoken=fake-csrf",
      ]),
    ).toEqual({
      kind: "blocked-unblock",
      options: {
        target: "12345",
        yes: true,
        cookieHeader: "sessionid=fake-session; csrftoken=fake-csrf",
      },
    });

    expect(parseCliArgs(["blocked", "block", "loredetaz", "--yes"])).toEqual({
      kind: "blocked-block",
      options: {
        target: "loredetaz",
        yes: true,
      },
    });

    expect(parseCliArgs(["blocked", "unblock", "@loredetaz", "--yes"])).toEqual(
      {
        kind: "blocked-unblock",
        options: {
          target: "@loredetaz",
          yes: true,
        },
      },
    );
  });

  it("parses blocked mutations with yes and shared cookie-like options", () => {
    expect(
      parseCliArgs([
        "blocked",
        "block",
        "12345",
        "--yes",
        "--browser",
        "chrome",
        "--profile",
        "Default",
        "--cookie-header",
        "sessionid=fake-session; csrftoken=fake-csrf",
        "--user-agent",
        "fake-agent",
      ]),
    ).toEqual({
      kind: "blocked-block",
      options: {
        target: "12345",
        yes: true,
        browser: "chrome",
        profile: "Default",
        cookieHeader: "sessionid=fake-session; csrftoken=fake-csrf",
        userAgent: "fake-agent",
      },
    });
  });

  it("rejects blocked mutations without yes or exactly one target", () => {
    expect(() => parseCliArgs(["blocked", "block", "12345"])).toThrow(
      "Blocked user mutations require --yes.",
    );
    expect(() => parseCliArgs(["blocked", "block", "--yes"])).toThrow(
      "Provide exactly one blocked user id or handle argument.",
    );
    expect(() =>
      parseCliArgs(["blocked", "unblock", "alice", "bob", "--yes"]),
    ).toThrow("Provide exactly one blocked user id or handle argument.");
  });

  it("parses blocked list without confirmation and rejects extra targets", () => {
    expect(
      parseCliArgs([
        "blocked",
        "list",
        "--cookie-header",
        "sessionid=fake-session; csrftoken=fake-csrf",
        "--user-agent",
        "fake-agent",
      ]),
    ).toEqual({
      kind: "blocked-list",
      options: {
        cookieHeader: "sessionid=fake-session; csrftoken=fake-csrf",
        userAgent: "fake-agent",
      },
    });
    expect(() => parseCliArgs(["blocked", "list", "12345"])).toThrow(
      "Expected command shape: gram blocked list [options].",
    );
  });

  it("parses profile and blocked help topics", () => {
    expect(parseCliArgs(["help", "profile"])).toEqual({
      kind: "help",
      topic: "profile",
    });
    expect(parseCliArgs(["help", "blocked"])).toEqual({
      kind: "help",
      topic: "blocked",
    });
  });
});
