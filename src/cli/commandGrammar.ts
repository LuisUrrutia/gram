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

export const SUPPORTED_HELP_TOPICS = [
  "note",
  "whoami",
  "setup",
  "following",
  "followers",
  "likers",
  "timeline",
  "post",
  "comments",
  "replies",
  "profile",
  "blocked",
] as const;

export type HelpTopic = (typeof SUPPORTED_HELP_TOPICS)[number];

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

export const ROOT_USAGE_ROWS = [
  "gram note set <text> [options]",
  "gram whoami [options]",
  "gram following [options]",
  "gram followers [options]",
  "gram likers <post-url-or-shortcode> [options]",
  "gram timeline [options]",
  "gram post <shortcode-or-url> [options]",
  "gram comments <media-id|post-url|shortcode> [options]",
  "gram replies <media-id|post-url|shortcode> <comment-id> [options]",
  "gram profile bio set <text> --yes [options]",
  "gram blocked list [options]",
  "gram blocked block <id|handle> --yes [options]",
  "gram blocked unblock <id|handle> --yes [options]",
  "gram setup [options]",
  "gram help [command]",
] as const;

export const ROOT_COMMAND_ROWS = [
  "note set <text>    Prepare or send an Instagram Note update",
  "whoami             Show the logged-in Instagram account",
  "following          List accounts the target user follows",
  "followers          List accounts following the target user",
  "likers             List accounts that liked one media item",
  "timeline           List safe fields from the logged-in home timeline",
  "post               Show safe details for one Instagram post or reel",
  "comments           List safe fields from a media comments page",
  "replies            List safe fields from a comment replies page",
  "profile bio set    Update the logged-in profile biography",
  "blocked list       List blocked accounts for the logged-in user",
  "blocked block      Block an Instagram user id or handle",
  "blocked unblock    Unblock an Instagram user id or handle",
  "setup              Detect and save the active Instagram cookie source",
  "help [command]     Show root or command-specific help",
] as const;

export const EXPECTED_COMMAND_SHAPES = {
  root: "gram note set <text>, gram whoami, gram following, gram followers, gram likers <post-url-or-shortcode>, gram timeline, gram post <shortcode-or-url>, gram comments <media-id|post-url|shortcode> [options], gram replies <media-id|post-url|shortcode> <comment-id> [options], gram profile bio set <text> --yes, gram blocked list, gram blocked block <id|handle> --yes, gram blocked unblock <id|handle> --yes, or gram setup.",
  help: "gram help [command].",
  setup: "gram setup [options].",
  whoami: "gram whoami [options].",
  following: "gram following [options].",
  followers: "gram followers [options].",
  likers: "gram likers <post-url-or-shortcode> [options].",
  timeline: "gram timeline [options].",
  post: "gram post <shortcode-or-url> [options].",
  comments: "gram comments <media-id|post-url|shortcode> [options].",
  replies: "gram replies <media-id|post-url|shortcode> <comment-id> [options].",
  profileBioSet: "gram profile bio set <text> --yes.",
  blockedList: "gram blocked list [options].",
  blocked:
    "gram blocked list, gram blocked block <id|handle> --yes, or gram blocked unblock <id|handle> --yes.",
} as const;

const HELP_GUIDANCE_BY_COMMAND = {
  note: "Run `gram help note` for note usage, cookie options, execution behavior, and dry-run guidance.",
  whoami: "Run `gram help whoami` for whoami usage and cookie requirements.",
  setup: "Run `gram help setup` for setup usage and browser-source options.",
  following:
    "Run `gram help following` for following usage, cookie requirements, and limit options.",
  followers:
    "Run `gram help followers` for followers usage, cookie requirements, and limit options.",
  likers:
    "Run `gram help likers` for likers usage, cookie requirements, and post URL or shortcode requirements.",
  timeline:
    "Run `gram help timeline` for timeline usage, cookie requirements, pagination, and safety notes.",
  post: "Run `gram help post` for post usage, cookie requirements, and safety notes.",
  comments:
    "Run `gram help comments` for comments usage, cookie requirements, pagination, and safety notes.",
  replies:
    "Run `gram help replies` for replies usage, cookie requirements, pagination, and safety notes.",
  profile:
    "Run `gram help profile` for profile bio usage, cookie requirements, and confirmation guidance.",
  blocked:
    "Run `gram help blocked` for list usage, block/unblock usage, and target requirements.",
} as const;

export function isHelpTopic(topic: string): topic is HelpTopic {
  return SUPPORTED_HELP_TOPICS.includes(topic as HelpTopic);
}

export function expectedCommandShape(
  shape: keyof typeof EXPECTED_COMMAND_SHAPES,
): string {
  return `Expected command shape: ${EXPECTED_COMMAND_SHAPES[shape]}`;
}

export function helpGuidance(command: string | undefined): string {
  if (command !== undefined && command in HELP_GUIDANCE_BY_COMMAND) {
    return HELP_GUIDANCE_BY_COMMAND[
      command as keyof typeof HELP_GUIDANCE_BY_COMMAND
    ];
  }
  return "Run `gram help` for available commands.";
}
