import type { InstagramTokens } from "./graphql/tokens.js";
import {
  type InstagramAccessLimitedProfile,
  type InstagramProfileSummary,
  fetchUserIdByUsername,
} from "./instagramUsers.js";
import type {
  RelationshipInaccessible,
  RelationshipKind,
  RelationshipList,
} from "./relationships.js";

export type ResolvedRelationshipTarget =
  | {
      status: "resolved";
      userId: string;
      username?: string;
      profile?: InstagramProfileSummary;
    }
  | {
      status: "access-limited";
      username: string;
      profile: InstagramAccessLimitedProfile;
    };

export type ResolveRelationshipListTargetInput = {
  optionUser: string | undefined;
  dsUserId: string | undefined;
  cookieHeader: string;
  tokens: InstagramTokens;
  userAgent?: string | undefined;
  fetchImpl?: typeof fetch | undefined;
};

export type ResolveBlockedMutationTargetInput = {
  target: string;
  cookieHeader: string;
  tokens: InstagramTokens;
  userAgent?: string | undefined;
  fetchImpl?: typeof fetch | undefined;
};

type ResolveExplicitTargetInput = {
  target: string;
  cookieHeader: string;
  tokens: InstagramTokens;
  userAgent?: string | undefined;
  fetchImpl?: typeof fetch | undefined;
  emptyTargetMessage: string;
};

export async function resolveRelationshipListTarget(
  input: ResolveRelationshipListTargetInput,
): Promise<ResolvedRelationshipTarget> {
  if (input.optionUser !== undefined && input.optionUser.length > 0) {
    return resolveExplicitRelationshipTarget({
      target: input.optionUser,
      cookieHeader: input.cookieHeader,
      tokens: input.tokens,
      ...(input.userAgent === undefined ? {} : { userAgent: input.userAgent }),
      ...(input.fetchImpl === undefined ? {} : { fetchImpl: input.fetchImpl }),
      emptyTargetMessage: "--user must be a username or numeric user id.",
    });
  }

  if (input.dsUserId !== undefined && input.dsUserId.length > 0) {
    return { status: "resolved", userId: input.dsUserId };
  }

  throw new Error("Provide --user or cookies containing ds_user_id.");
}

export async function resolveBlockedMutationTarget(
  input: ResolveBlockedMutationTargetInput,
): Promise<ResolvedRelationshipTarget & { status: "resolved" }> {
  const target = await resolveExplicitRelationshipTarget({
    target: input.target,
    cookieHeader: input.cookieHeader,
    tokens: input.tokens,
    ...(input.userAgent === undefined ? {} : { userAgent: input.userAgent }),
    ...(input.fetchImpl === undefined ? {} : { fetchImpl: input.fetchImpl }),
    emptyTargetMessage:
      "Blocked user target must be a username or numeric user id.",
  });

  if (target.status === "access-limited") {
    throw new Error(blockedTargetResolutionError(target.username));
  }

  return target;
}

export function buildInaccessibleRelationshipResult(
  kind: RelationshipKind,
  target: ResolvedRelationshipTarget,
): RelationshipInaccessible {
  if (target.username === undefined) {
    throw new Error(
      "Cannot format inaccessible relationships without a username.",
    );
  }

  return {
    access: "inaccessible",
    kind,
    target: {
      ...(target.status === "resolved" ? { userId: target.userId } : {}),
      username: target.username,
      ...(isProfileSummary(target.profile) &&
      target.profile.followersCount !== undefined
        ? { followersCount: target.profile.followersCount }
        : {}),
      ...(isProfileSummary(target.profile) &&
      target.profile.followingCount !== undefined
        ? { followingCount: target.profile.followingCount }
        : {}),
    },
  };
}

export function attachKnownRelationshipTotal(
  result: RelationshipList,
  kind: RelationshipKind,
  target: ResolvedRelationshipTarget,
): RelationshipList {
  const totalCount = readProfileRelationshipCount(kind, target.profile);
  return totalCount === undefined ? result : { ...result, totalCount };
}

export function shouldUsePrivateProfileFallback(
  result: RelationshipList,
  target: ResolvedRelationshipTarget,
): boolean {
  return (
    result.users.length === 0 &&
    isProfileSummary(target.profile) &&
    target.profile.isPrivate === true
  );
}

export function hasPrivateProfileSignal(
  target: ResolvedRelationshipTarget,
): boolean {
  return isProfileSummary(target.profile) && target.profile.isPrivate === true;
}

async function resolveExplicitRelationshipTarget(
  input: ResolveExplicitTargetInput,
): Promise<ResolvedRelationshipTarget> {
  const target = normalizeRelationshipTarget(input.target);
  if (target.length === 0) {
    throw new Error(input.emptyTargetMessage);
  }
  if (/^\d+$/.test(target)) {
    return { status: "resolved", userId: target };
  }

  const profile = await fetchUserIdByUsername({
    username: target,
    cookieHeader: input.cookieHeader,
    tokens: input.tokens,
    ...(input.userAgent === undefined ? {} : { userAgent: input.userAgent }),
    ...(input.fetchImpl === undefined ? {} : { fetchImpl: input.fetchImpl }),
  });

  if ("kind" in profile) {
    return {
      status: "access-limited",
      username: profile.username,
      profile,
    };
  }

  return {
    status: "resolved",
    userId: profile.userId,
    profile,
    username: profile.username ?? target,
  };
}

function normalizeRelationshipTarget(target: string): string {
  const trimmed = target.trim();
  const withoutAt = trimmed.startsWith("@") ? trimmed.slice(1) : trimmed;
  return /^\d+$/.test(withoutAt) ? withoutAt : withoutAt.toLowerCase();
}

function readProfileRelationshipCount(
  kind: RelationshipKind,
  profile: InstagramProfileSummary | InstagramAccessLimitedProfile | undefined,
): number | undefined {
  if (!isProfileSummary(profile)) {
    return undefined;
  }
  return kind === "following" ? profile.followingCount : profile.followersCount;
}

function isProfileSummary(
  profile: InstagramProfileSummary | InstagramAccessLimitedProfile | undefined,
): profile is InstagramProfileSummary {
  return profile !== undefined && !("kind" in profile);
}

function blockedTargetResolutionError(username: string): string {
  return `Could not resolve Instagram username: ${username}. This profile has blocked the account querying this data.`;
}
