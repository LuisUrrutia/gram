import type { RelationshipListOptions } from "../cli/commandGrammar.js";
import { type CliContext, resolveCliCookies } from "../cli/shared.js";
import { extractCookieTokens } from "../lib/graphql/tokens.js";
import {
  type InstagramAccessLimitedProfile,
  type InstagramProfileSummary,
  fetchUserIdByUsername,
} from "../lib/instagramUsers.js";
import {
  type RelationshipInaccessible,
  type RelationshipKind,
  type RelationshipList,
  fetchRelationships,
  formatRelationships,
} from "../lib/relationships.js";

export async function runRelationships(
  kind: RelationshipKind,
  options: RelationshipListOptions,
  ctx: CliContext,
): Promise<void> {
  const cookies = await resolveCliCookies(options, ctx);
  const tokens = extractCookieTokens(cookies.header);
  const target = await resolveTargetUser({
    optionUser: options.user,
    dsUserId: tokens.dsUserId,
    cookieHeader: cookies.header,
    tokens,
    ...(options.userAgent === undefined
      ? {}
      : { userAgent: options.userAgent }),
  });

  if (target.userId === undefined) {
    console.log(
      formatRelationships(buildInaccessibleRelationshipResult(kind, target)),
    );
    return;
  }
  const targetWithUserId = { ...target, userId: target.userId };

  const result = await fetchRelationshipDetails({
    kind,
    target: targetWithUserId,
    limit: options.limit,
    cookieHeader: cookies.header,
    tokens,
    ...(options.userAgent === undefined
      ? {}
      : { userAgent: options.userAgent }),
  });

  if ("access" in result) {
    console.log(formatRelationships(result));
    return;
  }
  const resultWithTotal = attachKnownRelationshipTotal(
    result,
    kind,
    target.profile,
  );

  if (
    resultWithTotal.users.length === 0 &&
    isProfileSummary(target.profile) &&
    target.profile.isPrivate === true
  ) {
    console.log(
      formatRelationships(
        buildInaccessibleRelationshipResult(kind, targetWithUserId),
      ),
    );
    return;
  }

  console.log(formatRelationships(resultWithTotal));
}

type ResolveTargetUserInput = {
  optionUser: string | undefined;
  dsUserId: string | undefined;
  cookieHeader: string;
  tokens: ReturnType<typeof extractCookieTokens>;
  userAgent?: string;
};

type ResolvedTargetUser = {
  userId?: string;
  profile?: InstagramProfileSummary | InstagramAccessLimitedProfile;
  username?: string;
};

type FetchRelationshipDetailsInput = {
  kind: RelationshipKind;
  target: ResolvedTargetUser & { userId: string };
  limit: number;
  cookieHeader: string;
  tokens: ReturnType<typeof extractCookieTokens>;
  userAgent?: string;
};

async function fetchRelationshipDetails(input: FetchRelationshipDetailsInput) {
  try {
    return await fetchRelationships({
      kind: input.kind,
      userId: input.target.userId,
      limit: input.limit,
      cookieHeader: input.cookieHeader,
      tokens: input.tokens,
      ...(input.userAgent === undefined ? {} : { userAgent: input.userAgent }),
    });
  } catch (error) {
    if (
      isProfileSummary(input.target.profile) &&
      input.target.profile.isPrivate
    ) {
      return buildInaccessibleRelationshipResult(input.kind, input.target);
    }
    throw error;
  }
}

async function resolveTargetUser(
  input: ResolveTargetUserInput,
): Promise<ResolvedTargetUser> {
  if (input.optionUser !== undefined && input.optionUser.length > 0) {
    const user = normalizeExplicitUser(input.optionUser);
    if (user.length === 0) {
      throw new Error("--user must be a username or numeric user id.");
    }
    if (/^\d+$/.test(user)) {
      return { userId: user };
    }
    const profile = await fetchUserIdByUsername({
      username: user,
      cookieHeader: input.cookieHeader,
      tokens: input.tokens,
      ...(input.userAgent === undefined ? {} : { userAgent: input.userAgent }),
    });
    if ("kind" in profile) {
      return { profile, username: profile.username };
    }
    return {
      userId: profile.userId,
      profile,
      username: profile.username ?? user,
    };
  }
  if (input.dsUserId !== undefined && input.dsUserId.length > 0) {
    return { userId: input.dsUserId };
  }
  throw new Error("Provide --user or cookies containing ds_user_id.");
}

function buildInaccessibleRelationshipResult(
  kind: RelationshipKind,
  target: ResolvedTargetUser,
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
      ...(target.userId === undefined ? {} : { userId: target.userId }),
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

function attachKnownRelationshipTotal(
  result: RelationshipList,
  kind: RelationshipKind,
  profile: InstagramProfileSummary | InstagramAccessLimitedProfile | undefined,
): RelationshipList {
  const totalCount = readProfileRelationshipCount(kind, profile);
  return totalCount === undefined ? result : { ...result, totalCount };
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

function normalizeExplicitUser(user: string): string {
  const trimmed = user.trim();
  const withoutAt = trimmed.startsWith("@") ? trimmed.slice(1) : trimmed;
  return /^\d+$/.test(withoutAt) ? withoutAt : withoutAt.toLowerCase();
}
