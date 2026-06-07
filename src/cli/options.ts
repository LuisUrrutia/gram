import { parseArgs } from "node:util";
import type { SupportedBrowser } from "../lib/cookies/types.js";

export type NoteSetOptions = {
  text: string;
  dryRun: boolean;
  browser?: SupportedBrowser;
  profile?: string;
  cookieHeader?: string;
  actorId?: string;
  docId?: string;
  lsd?: string;
  fbDtsg?: string;
  jazoest?: string;
  resolveWebTokens: boolean;
  userAgent?: string;
};

export type SetupOptions = {
  browser?: SupportedBrowser;
  profile?: string;
};

export type WhoamiOptions = {
  browser?: SupportedBrowser;
  profile?: string;
  cookieHeader?: string;
  userAgent?: string;
};

export type RelationshipListOptions = {
  user?: string;
  limit: number;
  browser?: SupportedBrowser;
  profile?: string;
  cookieHeader?: string;
  userAgent?: string;
};

export type LikersOptions = {
  post: string;
  limit: number;
  all?: boolean;
  after?: string;
  browser?: SupportedBrowser;
  profile?: string;
  cookieHeader?: string;
  userAgent?: string;
};

export type TimelineOptions = {
  limit: number;
  after?: string;
  docId?: string;
  fullCaptions?: boolean;
  mediaLinks?: boolean;
  verbose?: boolean;
  browser?: SupportedBrowser;
  profile?: string;
  cookieHeader?: string;
  userAgent?: string;
};

export type PostOptions = {
  shortcodeOrUrl: string;
  docId?: string;
  fullCaption?: boolean;
  mediaLinks?: boolean;
  verbose?: boolean;
  browser?: SupportedBrowser;
  profile?: string;
  cookieHeader?: string;
  userAgent?: string;
};

export type CommentsOptions = {
  target: string;
  limit: number;
  all?: boolean;
  pageSize?: number;
  minId?: string;
  maxId?: string;
  browser?: SupportedBrowser;
  profile?: string;
  cookieHeader?: string;
  userAgent?: string;
};

export type RepliesOptions = {
  target: string;
  commentId: string;
  limit: number;
  all?: boolean;
  pageSize?: number;
  minId?: string;
  browser?: SupportedBrowser;
  profile?: string;
  cookieHeader?: string;
  userAgent?: string;
};

export type ProfileBioSetOptions = {
  text: string;
  yes: boolean;
  browser?: SupportedBrowser;
  profile?: string;
  cookieHeader?: string;
  userAgent?: string;
};

export type BlockedMutationOptions = {
  target: string;
  yes: boolean;
  browser?: SupportedBrowser;
  profile?: string;
  cookieHeader?: string;
  userAgent?: string;
};

export type BlockedListOptions = {
  browser?: SupportedBrowser;
  profile?: string;
  cookieHeader?: string;
  userAgent?: string;
};

export type HelpTopic =
  | "note"
  | "whoami"
  | "setup"
  | "following"
  | "followers"
  | "likers"
  | "timeline"
  | "post"
  | "comments"
  | "replies"
  | "profile"
  | "blocked";

export type ParsedCommand =
  | { kind: "help"; topic?: HelpTopic }
  | { kind: "whoami"; options: WhoamiOptions }
  | { kind: "following"; options: RelationshipListOptions }
  | { kind: "followers"; options: RelationshipListOptions }
  | { kind: "likers"; options: LikersOptions }
  | { kind: "timeline"; options: TimelineOptions }
  | { kind: "post"; options: PostOptions }
  | { kind: "comments"; options: CommentsOptions }
  | { kind: "replies"; options: RepliesOptions }
  | { kind: "profile-bio-set"; options: ProfileBioSetOptions }
  | { kind: "blocked-list"; options: BlockedListOptions }
  | { kind: "blocked-block"; options: BlockedMutationOptions }
  | { kind: "blocked-unblock"; options: BlockedMutationOptions }
  | { kind: "note-set"; options: NoteSetOptions }
  | { kind: "setup"; options: SetupOptions };

const SUPPORTED_BROWSERS = new Set<SupportedBrowser>([
  "chrome",
  "arc",
  "brave",
  "safari",
  "firefox",
]);

export function parseCliArgs(argv: string[]): ParsedCommand {
  if (argv.length === 0) {
    return { kind: "help" };
  }

  const [resource, action, ...rest] = argv;
  if (resource === "help") {
    return parseHelpCommand(action, rest);
  }

  if (resource === "whoami") {
    return parseWhoamiCommand([action, ...rest].filter(isDefined));
  }

  if (resource === "setup") {
    return parseSetupCommand([action, ...rest].filter(isDefined));
  }

  if (resource === "following" || resource === "followers") {
    return parseRelationshipCommand(
      resource,
      [action, ...rest].filter(isDefined),
    );
  }

  if (resource === "likers") {
    return parseLikersCommand([action, ...rest].filter(isDefined));
  }

  if (resource === "timeline") {
    return parseTimelineCommand([action, ...rest].filter(isDefined));
  }

  if (resource === "post") {
    return parsePostCommand([action, ...rest].filter(isDefined));
  }

  if (resource === "comments") {
    return parseCommentsCommand([action, ...rest].filter(isDefined));
  }

  if (resource === "replies") {
    return parseRepliesCommand([action, ...rest].filter(isDefined));
  }

  if (resource === "profile") {
    return parseProfileCommand(action, rest);
  }

  if (resource === "blocked") {
    return parseBlockedCommand(action, rest);
  }

  if (argv.includes("--help") || argv.includes("-h")) {
    return resource === "note"
      ? { kind: "help", topic: "note" }
      : resource === "likers"
        ? { kind: "help", topic: "likers" }
        : { kind: "help" };
  }

  if (resource !== "note" || action !== "set") {
    throw new Error(
      "Expected command shape: gram note set <text>, gram whoami, gram following, gram followers, gram likers <post-url-or-shortcode>, gram timeline, gram post <shortcode-or-url>, gram comments <media-id|post-url|shortcode> [options], gram replies <media-id|post-url|shortcode> <comment-id> [options], gram profile bio set <text> --yes, gram blocked list, gram blocked block <id|handle> --yes, gram blocked unblock <id|handle> --yes, or gram setup.",
    );
  }

  return parseNoteSetCommand(rest);
}

function parseNoteSetCommand(args: string[]): ParsedCommand {
  const { values, positionals } = parseArgs({
    args,
    allowPositionals: true,
    options: {
      "dry-run": { type: "boolean", default: false },
      browser: { type: "string" },
      profile: { type: "string" },
      "cookie-header": { type: "string" },
      "actor-id": { type: "string" },
      "doc-id": { type: "string" },
      lsd: { type: "string" },
      "fb-dtsg": { type: "string" },
      jazoest: { type: "string" },
      "resolve-web-tokens": { type: "boolean", default: false },
      "user-agent": { type: "string" },
    },
  });

  if (positionals.length !== 1) {
    throw new Error("Provide exactly one note text argument.");
  }

  const browser =
    values.browser === undefined ? undefined : parseBrowser(values.browser);
  const text = positionals[0];
  if (text === undefined || text.length === 0) {
    throw new Error("Note text cannot be empty.");
  }

  return {
    kind: "note-set",
    options: {
      text,
      dryRun: values["dry-run"] ?? false,
      resolveWebTokens: values["resolve-web-tokens"] ?? false,
      ...(browser === undefined ? {} : { browser }),
      ...(values.profile === undefined ? {} : { profile: values.profile }),
      ...(values["cookie-header"] === undefined
        ? {}
        : { cookieHeader: values["cookie-header"] }),
      ...(values["actor-id"] === undefined
        ? {}
        : { actorId: values["actor-id"] }),
      ...(values["doc-id"] === undefined ? {} : { docId: values["doc-id"] }),
      ...(values.lsd === undefined ? {} : { lsd: values.lsd }),
      ...(values["fb-dtsg"] === undefined ? {} : { fbDtsg: values["fb-dtsg"] }),
      ...(values.jazoest === undefined ? {} : { jazoest: values.jazoest }),
      ...(values["user-agent"] === undefined
        ? {}
        : { userAgent: values["user-agent"] }),
    },
  };
}

function parseProfileCommand(
  action: string | undefined,
  rest: string[],
): ParsedCommand {
  const args = [action, ...rest].filter(isDefined);
  if (args.includes("--help") || args.includes("-h")) {
    return { kind: "help", topic: "profile" };
  }
  if (action !== "bio" || rest[0] !== "set") {
    throw new Error(
      "Expected command shape: gram profile bio set <text> --yes.",
    );
  }

  const { values, positionals } = parseArgs({
    args: rest.slice(1),
    allowPositionals: true,
    options: commonMutationOptions(),
  });

  if (values.yes !== true) {
    throw new Error("Profile bio update requires --yes.");
  }
  if (positionals.length !== 1) {
    throw new Error("Provide exactly one profile bio text argument.");
  }

  const text = positionals[0];
  if (text === undefined || text.trim().length === 0) {
    throw new Error("Profile bio text cannot be empty.");
  }

  return {
    kind: "profile-bio-set",
    options: {
      text,
      yes: true,
      ...parseCookieLikeOptions(values),
    },
  };
}

function parseBlockedCommand(
  action: string | undefined,
  rest: string[],
): ParsedCommand {
  const args = [action, ...rest].filter(isDefined);
  if (args.includes("--help") || args.includes("-h")) {
    return { kind: "help", topic: "blocked" };
  }
  if (action === "list") {
    const { values, positionals } = parseArgs({
      args: rest,
      allowPositionals: true,
      options: commonCookieOptions(),
    });

    if (positionals.length > 0) {
      throw new Error("Expected command shape: gram blocked list [options].");
    }

    return {
      kind: "blocked-list",
      options: parseCookieLikeOptions(values),
    };
  }
  if (action !== "block" && action !== "unblock") {
    throw new Error(
      "Expected command shape: gram blocked list, gram blocked block <id|handle> --yes, or gram blocked unblock <id|handle> --yes.",
    );
  }

  const { values, positionals } = parseArgs({
    args: rest,
    allowPositionals: true,
    options: commonMutationOptions(),
  });

  if (values.yes !== true) {
    throw new Error("Blocked user mutations require --yes.");
  }
  if (positionals.length !== 1) {
    throw new Error("Provide exactly one blocked user id or handle argument.");
  }

  const target = positionals[0];
  if (target === undefined || target.trim().length === 0) {
    throw new Error("Blocked user target must be a user id or handle.");
  }

  return {
    kind: action === "block" ? "blocked-block" : "blocked-unblock",
    options: {
      target,
      yes: true,
      ...parseCookieLikeOptions(values),
    },
  };
}

function parseHelpCommand(
  topic: string | undefined,
  rest: string[],
): ParsedCommand {
  if (rest.length > 0) {
    throw new Error("Expected command shape: gram help [command].");
  }
  if (topic === undefined) {
    return { kind: "help" };
  }
  if (
    topic === "whoami" ||
    topic === "note" ||
    topic === "following" ||
    topic === "followers" ||
    topic === "likers" ||
    topic === "timeline" ||
    topic === "post" ||
    topic === "comments" ||
    topic === "replies" ||
    topic === "profile" ||
    topic === "blocked"
  ) {
    return { kind: "help", topic };
  }
  if (topic === "setup") {
    return { kind: "help", topic };
  }
  throw new Error(`Unknown help topic: ${topic}.`);
}

function parseLikersCommand(args: string[]): ParsedCommand {
  if (args.includes("--help") || args.includes("-h")) {
    return { kind: "help", topic: "likers" };
  }
  if (args.some((arg) => arg === "--media" || arg.startsWith("--media="))) {
    throw new Error(
      "--media is no longer supported. Use gram likers <post-url-or-shortcode> with an Instagram post URL or shortcode.",
    );
  }

  prevalidateRelationshipLimit(args);

  const { values, positionals } = parseArgs({
    args,
    allowPositionals: true,
    options: {
      limit: { type: "string", short: "n", default: "20" },
      all: { type: "boolean", default: false },
      after: { type: "string" },
      ...commonCookieOptions(),
    },
  });

  if (positionals.length === 0) {
    throw new Error("Likers require an Instagram post URL or shortcode.");
  }
  if (positionals.length > 1) {
    throw new Error(
      "Expected command shape: gram likers <post-url-or-shortcode> [options].",
    );
  }
  const post = positionals[0];
  if (post === undefined) {
    throw new Error("Likers require an Instagram post URL or shortcode.");
  }

  return {
    kind: "likers",
    options: {
      post,
      limit: parseRelationshipLimit(values.limit),
      ...(values.all === true ? { all: true } : {}),
      ...(values.after === undefined ? {} : { after: values.after }),
      ...parseCookieLikeOptions(values),
    },
  };
}

function parseRelationshipCommand(
  kind: "following" | "followers",
  args: string[],
): ParsedCommand {
  if (args.includes("--help") || args.includes("-h")) {
    return { kind: "help", topic: kind };
  }

  prevalidateRelationshipLimit(args);

  const { values, positionals } = parseArgs({
    args,
    allowPositionals: true,
    options: {
      user: { type: "string" },
      limit: { type: "string", short: "n", default: "20" },
      browser: { type: "string" },
      profile: { type: "string" },
      "cookie-header": { type: "string" },
      "user-agent": { type: "string" },
    },
  });

  if (positionals.length > 0) {
    throw new Error(`Expected command shape: gram ${kind} [options].`);
  }

  const limit = parseRelationshipLimit(values.limit);
  const browser =
    values.browser === undefined ? undefined : parseBrowser(values.browser);

  return {
    kind,
    options: {
      limit,
      ...(values.user === undefined ? {} : { user: values.user }),
      ...(browser === undefined ? {} : { browser }),
      ...(values.profile === undefined ? {} : { profile: values.profile }),
      ...(values["cookie-header"] === undefined
        ? {}
        : { cookieHeader: values["cookie-header"] }),
      ...(values["user-agent"] === undefined
        ? {}
        : { userAgent: values["user-agent"] }),
    },
  };
}

function parseTimelineCommand(args: string[]): ParsedCommand {
  if (args.includes("--help") || args.includes("-h")) {
    return { kind: "help", topic: "timeline" };
  }

  prevalidateRelationshipLimit(args);

  const { values, positionals } = parseArgs({
    args,
    allowPositionals: true,
    options: {
      limit: { type: "string", short: "n", default: "20" },
      after: { type: "string" },
      "doc-id": { type: "string" },
      "full-captions": { type: "boolean", default: false },
      "media-links": { type: "boolean", default: false },
      verbose: { type: "boolean", default: false },
      browser: { type: "string" },
      profile: { type: "string" },
      "cookie-header": { type: "string" },
      "user-agent": { type: "string" },
    },
  });

  if (positionals.length > 0) {
    throw new Error("Expected command shape: gram timeline [options].");
  }

  const limit = parseRelationshipLimit(values.limit);
  return {
    kind: "timeline",
    options: {
      limit,
      ...(values.after === undefined ? {} : { after: values.after }),
      ...(values["doc-id"] === undefined ? {} : { docId: values["doc-id"] }),
      ...(values["full-captions"] === true ? { fullCaptions: true } : {}),
      ...(values["media-links"] === true ? { mediaLinks: true } : {}),
      ...(values.verbose === true ? { verbose: true } : {}),
      ...parseCookieLikeOptions(values),
    },
  };
}

function parsePostCommand(args: string[]): ParsedCommand {
  if (args.includes("--help") || args.includes("-h")) {
    return { kind: "help", topic: "post" };
  }

  const { values, positionals } = parseArgs({
    args,
    allowPositionals: true,
    options: {
      "doc-id": { type: "string" },
      "full-caption": { type: "boolean", default: false },
      "media-links": { type: "boolean", default: false },
      verbose: { type: "boolean", default: false },
      browser: { type: "string" },
      profile: { type: "string" },
      "cookie-header": { type: "string" },
      "user-agent": { type: "string" },
    },
  });

  if (positionals.length !== 1) {
    throw new Error(
      "Expected command shape: gram post <shortcode-or-url> [options].",
    );
  }
  const shortcodeOrUrl = positionals[0];
  if (shortcodeOrUrl === undefined || shortcodeOrUrl.trim().length === 0) {
    throw new Error("Post shortcode or URL cannot be empty.");
  }

  return {
    kind: "post",
    options: {
      shortcodeOrUrl,
      ...(values["doc-id"] === undefined ? {} : { docId: values["doc-id"] }),
      ...(values["full-caption"] === true ? { fullCaption: true } : {}),
      ...(values["media-links"] === true ? { mediaLinks: true } : {}),
      ...(values.verbose === true ? { verbose: true } : {}),
      ...parseCookieLikeOptions(values),
    },
  };
}

function parseCommentsCommand(args: string[]): ParsedCommand {
  if (args.includes("--help") || args.includes("-h")) {
    return { kind: "help", topic: "comments" };
  }

  prevalidateRelationshipLimit(args);
  prevalidatePageSize(args);

  const { values, positionals } = parseArgs({
    args,
    allowPositionals: true,
    options: {
      limit: { type: "string", short: "n", default: "20" },
      all: { type: "boolean", default: false },
      "page-size": { type: "string" },
      "min-id": { type: "string" },
      "max-id": { type: "string" },
      browser: { type: "string" },
      profile: { type: "string" },
      "cookie-header": { type: "string" },
      "user-agent": { type: "string" },
    },
  });

  if (positionals.length !== 1) {
    throw new Error(
      "Expected command shape: gram comments <media-id|post-url|shortcode> [options].",
    );
  }

  const target = positionals[0];
  if (target === undefined || target.trim().length === 0) {
    throw new Error(
      "Expected command shape: gram comments <media-id|post-url|shortcode> [options].",
    );
  }

  const limit = parseRelationshipLimit(values.limit);
  const pageSize =
    values["page-size"] === undefined
      ? undefined
      : parsePageSize(values["page-size"]);
  return {
    kind: "comments",
    options: {
      target,
      limit,
      ...(values.all === true ? { all: true } : {}),
      ...(pageSize === undefined ? {} : { pageSize }),
      ...(values["min-id"] === undefined ? {} : { minId: values["min-id"] }),
      ...(values["max-id"] === undefined ? {} : { maxId: values["max-id"] }),
      ...parseCookieLikeOptions(values),
    },
  };
}

function parseRepliesCommand(args: string[]): ParsedCommand {
  if (args.includes("--help") || args.includes("-h")) {
    return { kind: "help", topic: "replies" };
  }

  prevalidateRelationshipLimit(args);
  prevalidatePageSize(args);

  const { values, positionals } = parseArgs({
    args,
    allowPositionals: true,
    options: {
      limit: { type: "string", short: "n", default: "20" },
      all: { type: "boolean", default: false },
      "page-size": { type: "string" },
      "min-id": { type: "string" },
      browser: { type: "string" },
      profile: { type: "string" },
      "cookie-header": { type: "string" },
      "user-agent": { type: "string" },
    },
  });

  if (positionals.length !== 2) {
    throw new Error(
      "Expected command shape: gram replies <media-id|post-url|shortcode> <comment-id> [options].",
    );
  }

  const target = positionals[0];
  const commentId = positionals[1];
  if (
    target === undefined ||
    target.trim().length === 0 ||
    commentId === undefined ||
    commentId.trim().length === 0
  ) {
    throw new Error(
      "Expected command shape: gram replies <media-id|post-url|shortcode> <comment-id> [options].",
    );
  }

  const limit = parseRelationshipLimit(values.limit);
  return {
    kind: "replies",
    options: {
      target,
      commentId,
      limit,
      ...(values.all === true ? { all: true } : {}),
      ...(values["page-size"] === undefined
        ? {}
        : { pageSize: parsePageSize(values["page-size"]) }),
      ...(values["min-id"] === undefined ? {} : { minId: values["min-id"] }),
      ...parseCookieLikeOptions(values),
    },
  };
}

function parseWhoamiCommand(args: string[]): ParsedCommand {
  if (args.includes("--help") || args.includes("-h")) {
    return { kind: "help", topic: "whoami" };
  }

  const { values, positionals } = parseArgs({
    args,
    allowPositionals: true,
    options: {
      browser: { type: "string" },
      profile: { type: "string" },
      "cookie-header": { type: "string" },
      "user-agent": { type: "string" },
    },
  });

  if (positionals.length > 0) {
    throw new Error("Expected command shape: gram whoami [options].");
  }

  const browser =
    values.browser === undefined ? undefined : parseBrowser(values.browser);

  return {
    kind: "whoami",
    options: {
      ...(browser === undefined ? {} : { browser }),
      ...(values.profile === undefined ? {} : { profile: values.profile }),
      ...(values["cookie-header"] === undefined
        ? {}
        : { cookieHeader: values["cookie-header"] }),
      ...(values["user-agent"] === undefined
        ? {}
        : { userAgent: values["user-agent"] }),
    },
  };
}

function parseSetupCommand(args: string[]): ParsedCommand {
  if (args.includes("--help") || args.includes("-h")) {
    return { kind: "help", topic: "setup" };
  }

  const { values, positionals } = parseArgs({
    args,
    allowPositionals: true,
    options: {
      browser: { type: "string" },
      profile: { type: "string" },
    },
  });

  if (positionals.length > 0) {
    throw new Error("Expected command shape: gram setup [options].");
  }

  const browser =
    values.browser === undefined ? undefined : parseBrowser(values.browser);

  return {
    kind: "setup",
    options: {
      ...(browser === undefined ? {} : { browser }),
      ...(values.profile === undefined ? {} : { profile: values.profile }),
    },
  };
}

function commonMutationOptions() {
  return {
    yes: { type: "boolean", default: false },
    ...commonCookieOptions(),
  } as const;
}

function commonCookieOptions() {
  return {
    browser: { type: "string" },
    profile: { type: "string" },
    "cookie-header": { type: "string" },
    "user-agent": { type: "string" },
  } as const;
}

type CookieLikeValues = {
  browser?: string | undefined;
  profile?: string | undefined;
  "cookie-header"?: string | undefined;
  "user-agent"?: string | undefined;
};

function parseCookieLikeOptions(values: CookieLikeValues): {
  browser?: SupportedBrowser;
  profile?: string;
  cookieHeader?: string;
  userAgent?: string;
} {
  const browser =
    values.browser === undefined ? undefined : parseBrowser(values.browser);
  return {
    ...(browser === undefined ? {} : { browser }),
    ...(values.profile === undefined ? {} : { profile: values.profile }),
    ...(values["cookie-header"] === undefined
      ? {}
      : { cookieHeader: values["cookie-header"] }),
    ...(values["user-agent"] === undefined
      ? {}
      : { userAgent: values["user-agent"] }),
  };
}

function isDefined(value: string | undefined): value is string {
  return value !== undefined;
}

function parseRelationshipLimit(value: string | undefined): number {
  if (value === undefined || !/^\d+$/.test(value)) {
    throw new Error("--limit must be an integer from 1 to 100.");
  }
  const limit = Number(value);
  if (!Number.isInteger(limit) || limit < 1 || limit > 100) {
    throw new Error("--limit must be an integer from 1 to 100.");
  }
  return limit;
}

function parsePageSize(value: string | undefined): number {
  if (value === undefined || !/^\d+$/.test(value)) {
    throw new Error("--page-size must be an integer from 1 to 100.");
  }
  const pageSize = Number(value);
  if (!Number.isInteger(pageSize) || pageSize < 1 || pageSize > 100) {
    throw new Error("--page-size must be an integer from 1 to 100.");
  }
  return pageSize;
}

function prevalidateRelationshipLimit(args: string[]): void {
  for (let index = 0; index < args.length; index += 1) {
    const value = args[index];
    if (value === "--limit" || value === "-n") {
      parseRelationshipLimit(args[index + 1]);
    }
    if (value?.startsWith("--limit=")) {
      parseRelationshipLimit(value.slice("--limit=".length));
    }
  }
}

function prevalidatePageSize(args: string[]): void {
  for (let index = 0; index < args.length; index += 1) {
    const value = args[index];
    if (value === "--page-size") {
      parsePageSize(args[index + 1]);
    }
    if (value?.startsWith("--page-size=")) {
      parsePageSize(value.slice("--page-size=".length));
    }
  }
}

function parseBrowser(value: string): SupportedBrowser {
  if (SUPPORTED_BROWSERS.has(value as SupportedBrowser)) {
    return value as SupportedBrowser;
  }
  throw new Error(
    "--browser must be one of: chrome, arc, brave, safari, firefox.",
  );
}
