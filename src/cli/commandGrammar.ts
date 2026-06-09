import type { SupportedBrowser } from "../lib/cookies/types.js";
import type { HelpTopic } from "./commandCatalog.js";

export type {
  ExpectedCommandShapeKey,
  HelpTopic,
  RelationshipRootCommand,
  RootCommand,
  RootCommandDefinition,
} from "./commandCatalog.js";
export {
  expectedCommandShape,
  helpGuidance,
  helpTopicForRootCommand,
  isHelpTopic,
  isRelationshipRootCommand,
  ROOT_COMMAND_ROWS,
  ROOT_USAGE_ROWS,
  resolveRootCommand,
  SUPPORTED_HELP_TOPICS,
} from "./commandCatalog.js";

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

export type NoteGetOptions = {
  browser?: SupportedBrowser;
  profile?: string;
  cookieHeader?: string;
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
  | { kind: "note-get"; options: NoteGetOptions }
  | { kind: "note-set"; options: NoteSetOptions }
  | { kind: "setup"; options: SetupOptions };
