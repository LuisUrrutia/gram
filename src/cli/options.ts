import { parseArgs } from "node:util";
import type { SupportedBrowser } from "../lib/cookies/types.js";
import {
  type HelpTopic,
  type RelationshipRootCommand,
  type RootCommandDefinition,
  expectedCommandShape,
  helpTopicForRootCommand,
  isHelpTopic,
  isRelationshipRootCommand,
  resolveRootCommand,
} from "./commandCatalog.js";
import type { ParsedCommand } from "./commandGrammar.js";

type CatalogRootCommandDefinition = Extract<
  RootCommandDefinition,
  { command: HelpTopic }
>;

type RootCommandParser = (
  definition: CatalogRootCommandDefinition,
  action: string | undefined,
  rest: string[],
) => ParsedCommand;

const ROOT_COMMAND_PARSERS = {
  note: (definition, action, rest) =>
    parseNoteCommand(definition.helpTopic, action, rest),
  whoami: (definition, action, rest) =>
    parseWhoamiCommand(
      definition.helpTopic,
      [action, ...rest].filter(isDefined),
    ),
  setup: (definition, action, rest) =>
    parseSetupCommand(
      definition.helpTopic,
      [action, ...rest].filter(isDefined),
    ),
  following: (definition, action, rest) =>
    parseRelationshipCommand(
      relationshipRootCommand(definition.helpTopic),
      [action, ...rest].filter(isDefined),
    ),
  followers: (definition, action, rest) =>
    parseRelationshipCommand(
      relationshipRootCommand(definition.helpTopic),
      [action, ...rest].filter(isDefined),
    ),
  likers: (definition, action, rest) =>
    parseLikersCommand(
      definition.helpTopic,
      [action, ...rest].filter(isDefined),
    ),
  timeline: (definition, action, rest) =>
    parseTimelineCommand(
      definition.helpTopic,
      [action, ...rest].filter(isDefined),
    ),
  post: (definition, action, rest) =>
    parsePostCommand(definition.helpTopic, [action, ...rest].filter(isDefined)),
  comments: (definition, action, rest) =>
    parseCommentsCommand(
      definition.helpTopic,
      [action, ...rest].filter(isDefined),
    ),
  replies: (definition, action, rest) =>
    parseRepliesCommand(
      definition.helpTopic,
      [action, ...rest].filter(isDefined),
    ),
  profile: (definition, action, rest) =>
    parseProfileCommand(definition.helpTopic, action, rest),
  blocked: (definition, action, rest) =>
    parseBlockedCommand(definition.helpTopic, action, rest),
} satisfies Record<HelpTopic, RootCommandParser>;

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
  const rootCommand = resolveRootCommand(resource);

  if (rootCommand?.command === "help") {
    return parseHelpCommand(action, rest);
  }

  if (rootCommand !== undefined) {
    return ROOT_COMMAND_PARSERS[rootCommand.command](rootCommand, action, rest);
  }

  if (argv.includes("--help") || argv.includes("-h")) {
    const topic = helpTopicForRootCommand(resource);
    return topic !== undefined ? { kind: "help", topic } : { kind: "help" };
  }

  throw new Error(expectedCommandShape("root"));
}

function parseNoteCommand(
  helpTopic: HelpTopic,
  action: string | undefined,
  rest: string[],
): ParsedCommand {
  const args = [action, ...rest].filter(isDefined);
  if (args.includes("--help") || args.includes("-h")) {
    return commandHelp(helpTopic);
  }

  if (action === "set") {
    return parseNoteSetCommand(rest);
  }

  const { values, positionals } = parseArgs({
    args,
    allowPositionals: true,
    options: commonCookieOptions(),
  });

  if (positionals.length > 0) {
    throw new Error(expectedCommandShape("note"));
  }

  return {
    kind: "note-get",
    options: parseCookieLikeOptions(values),
  };
}

function parseNoteSetCommand(args: string[]): ParsedCommand {
  const { values, positionals } = parseArgs({
    args,
    allowPositionals: true,
    options: {
      "dry-run": { type: "boolean", default: false },
      "actor-id": { type: "string" },
      "doc-id": { type: "string" },
      lsd: { type: "string" },
      "fb-dtsg": { type: "string" },
      jazoest: { type: "string" },
      "resolve-web-tokens": { type: "boolean", default: false },
      ...commonCookieOptions(),
    },
  });

  if (positionals.length !== 1) {
    throw new Error("Provide exactly one note text argument.");
  }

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
      ...parseCookieLikeOptions(values),
      ...(values["actor-id"] === undefined
        ? {}
        : { actorId: values["actor-id"] }),
      ...(values["doc-id"] === undefined ? {} : { docId: values["doc-id"] }),
      ...(values.lsd === undefined ? {} : { lsd: values.lsd }),
      ...(values["fb-dtsg"] === undefined ? {} : { fbDtsg: values["fb-dtsg"] }),
      ...(values.jazoest === undefined ? {} : { jazoest: values.jazoest }),
    },
  };
}

function parseProfileCommand(
  helpTopic: HelpTopic,
  action: string | undefined,
  rest: string[],
): ParsedCommand {
  const args = [action, ...rest].filter(isDefined);
  if (args.includes("--help") || args.includes("-h")) {
    return commandHelp(helpTopic);
  }
  if (action !== "bio" || rest[0] !== "set") {
    throw new Error(expectedCommandShape("profileBioSet"));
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
  helpTopic: HelpTopic,
  action: string | undefined,
  rest: string[],
): ParsedCommand {
  const args = [action, ...rest].filter(isDefined);
  if (args.includes("--help") || args.includes("-h")) {
    return commandHelp(helpTopic);
  }
  if (action === "list") {
    const { values, positionals } = parseArgs({
      args: rest,
      allowPositionals: true,
      options: commonCookieOptions(),
    });

    if (positionals.length > 0) {
      throw new Error(expectedCommandShape("blockedList"));
    }

    return {
      kind: "blocked-list",
      options: parseCookieLikeOptions(values),
    };
  }
  if (action !== "block" && action !== "unblock") {
    throw new Error(expectedCommandShape("blocked"));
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
    throw new Error(expectedCommandShape("help"));
  }
  if (topic === undefined) {
    return { kind: "help" };
  }
  if (isHelpTopic(topic)) {
    return { kind: "help", topic };
  }
  throw new Error(`Unknown help topic: ${topic}.`);
}

function commandHelp(topic: HelpTopic): ParsedCommand {
  return { kind: "help", topic };
}

function relationshipRootCommand(topic: HelpTopic): RelationshipRootCommand {
  if (isRelationshipRootCommand(topic)) {
    return topic;
  }
  throw new Error(`Expected relationship command topic, received ${topic}.`);
}

function parseLikersCommand(
  helpTopic: HelpTopic,
  args: string[],
): ParsedCommand {
  if (args.includes("--help") || args.includes("-h")) {
    return commandHelp(helpTopic);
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
    throw new Error(expectedCommandShape("likers"));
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
  kind: RelationshipRootCommand,
  args: string[],
): ParsedCommand {
  if (args.includes("--help") || args.includes("-h")) {
    return commandHelp(kind);
  }

  prevalidateRelationshipLimit(args);

  const { values, positionals } = parseArgs({
    args,
    allowPositionals: true,
    options: {
      user: { type: "string" },
      limit: { type: "string", short: "n", default: "20" },
      ...commonCookieOptions(),
    },
  });

  if (positionals.length > 0) {
    throw new Error(expectedCommandShape(kind));
  }

  const limit = parseRelationshipLimit(values.limit);

  return {
    kind,
    options: {
      limit,
      ...(values.user === undefined ? {} : { user: values.user }),
      ...parseCookieLikeOptions(values),
    },
  };
}

function parseTimelineCommand(
  helpTopic: HelpTopic,
  args: string[],
): ParsedCommand {
  if (args.includes("--help") || args.includes("-h")) {
    return commandHelp(helpTopic);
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
      ...commonCookieOptions(),
    },
  });

  if (positionals.length > 0) {
    throw new Error(expectedCommandShape("timeline"));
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

function parsePostCommand(helpTopic: HelpTopic, args: string[]): ParsedCommand {
  if (args.includes("--help") || args.includes("-h")) {
    return commandHelp(helpTopic);
  }

  const { values, positionals } = parseArgs({
    args,
    allowPositionals: true,
    options: {
      "doc-id": { type: "string" },
      "full-caption": { type: "boolean", default: false },
      "media-links": { type: "boolean", default: false },
      verbose: { type: "boolean", default: false },
      ...commonCookieOptions(),
    },
  });

  if (positionals.length !== 1) {
    throw new Error(expectedCommandShape("post"));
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

function parseCommentsCommand(
  helpTopic: HelpTopic,
  args: string[],
): ParsedCommand {
  if (args.includes("--help") || args.includes("-h")) {
    return commandHelp(helpTopic);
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
      ...commonCookieOptions(),
    },
  });

  if (positionals.length !== 1) {
    throw new Error(expectedCommandShape("comments"));
  }

  const target = positionals[0];
  if (target === undefined || target.trim().length === 0) {
    throw new Error(expectedCommandShape("comments"));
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

function parseRepliesCommand(
  helpTopic: HelpTopic,
  args: string[],
): ParsedCommand {
  if (args.includes("--help") || args.includes("-h")) {
    return commandHelp(helpTopic);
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
      ...commonCookieOptions(),
    },
  });

  if (positionals.length !== 2) {
    throw new Error(expectedCommandShape("replies"));
  }

  const target = positionals[0];
  const commentId = positionals[1];
  if (
    target === undefined ||
    target.trim().length === 0 ||
    commentId === undefined ||
    commentId.trim().length === 0
  ) {
    throw new Error(expectedCommandShape("replies"));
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

function parseWhoamiCommand(
  helpTopic: HelpTopic,
  args: string[],
): ParsedCommand {
  if (args.includes("--help") || args.includes("-h")) {
    return commandHelp(helpTopic);
  }

  const { values, positionals } = parseArgs({
    args,
    allowPositionals: true,
    options: commonCookieOptions(),
  });

  if (positionals.length > 0) {
    throw new Error(expectedCommandShape("whoami"));
  }

  return {
    kind: "whoami",
    options: parseCookieLikeOptions(values),
  };
}

function parseSetupCommand(
  helpTopic: HelpTopic,
  args: string[],
): ParsedCommand {
  if (args.includes("--help") || args.includes("-h")) {
    return commandHelp(helpTopic);
  }

  const { values, positionals } = parseArgs({
    args,
    allowPositionals: true,
    options: commonBrowserOptions(),
  });

  if (positionals.length > 0) {
    throw new Error(expectedCommandShape("setup"));
  }

  return {
    kind: "setup",
    options: parseBrowserLikeOptions(values),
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
    ...commonBrowserOptions(),
    "cookie-header": { type: "string" },
    "user-agent": { type: "string" },
  } as const;
}

function commonBrowserOptions() {
  return {
    browser: { type: "string" },
    profile: { type: "string" },
  } as const;
}

type BrowserLikeValues = {
  browser?: string | undefined;
  profile?: string | undefined;
};

type CookieLikeValues = BrowserLikeValues & {
  "cookie-header"?: string | undefined;
  "user-agent"?: string | undefined;
};

function parseBrowserLikeOptions(values: BrowserLikeValues): {
  browser?: SupportedBrowser;
  profile?: string;
} {
  const browser =
    values.browser === undefined ? undefined : parseBrowser(values.browser);
  return {
    ...(browser === undefined ? {} : { browser }),
    ...(values.profile === undefined ? {} : { profile: values.profile }),
  };
}

function parseCookieLikeOptions(values: CookieLikeValues): {
  browser?: SupportedBrowser;
  profile?: string;
  cookieHeader?: string;
  userAgent?: string;
} {
  return {
    ...parseBrowserLikeOptions(values),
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
