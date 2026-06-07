import type { RelationshipListOptions } from "../cli/commandGrammar.js";
import { type CliContext, resolveCliCookies } from "../cli/shared.js";
import { extractCookieTokens } from "../lib/graphql/tokens.js";
import {
  type ResolvedRelationshipTarget,
  attachKnownRelationshipTotal,
  buildInaccessibleRelationshipResult,
  hasPrivateProfileSignal,
  resolveRelationshipListTarget,
  shouldUsePrivateProfileFallback,
} from "../lib/relationshipTargets.js";
import {
  type RelationshipKind,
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
  const target = await resolveRelationshipListTarget({
    optionUser: options.user,
    dsUserId: tokens.dsUserId,
    cookieHeader: cookies.header,
    tokens,
    ...(options.userAgent === undefined
      ? {}
      : { userAgent: options.userAgent }),
  });

  if (target.status === "access-limited") {
    console.log(
      formatRelationships(buildInaccessibleRelationshipResult(kind, target)),
    );
    return;
  }

  const result = await fetchRelationshipDetails({
    kind,
    target,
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
  const resultWithTotal = attachKnownRelationshipTotal(result, kind, target);

  if (shouldUsePrivateProfileFallback(resultWithTotal, target)) {
    console.log(
      formatRelationships(buildInaccessibleRelationshipResult(kind, target)),
    );
    return;
  }

  console.log(formatRelationships(resultWithTotal));
}

type FetchRelationshipDetailsInput = {
  kind: RelationshipKind;
  target: ResolvedRelationshipTarget & { status: "resolved" };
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
    if (hasPrivateProfileSignal(input.target)) {
      return buildInaccessibleRelationshipResult(input.kind, input.target);
    }
    throw error;
  }
}
