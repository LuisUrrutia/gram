import type {
  BlockedListOptions,
  BlockedMutationOptions,
} from "../cli/commandGrammar.js";
import { type CliContext, resolveCliCookies } from "../cli/shared.js";
import {
  type BlockedMutationAction,
  executeBlockedMutation,
  fetchBlockedAccounts,
  formatBlockedAccounts,
} from "../lib/blocking.js";
import { extractCookieTokens } from "../lib/graphql/tokens.js";
import { fetchUserIdByUsername } from "../lib/instagramUsers.js";

export async function runBlockedList(
  options: BlockedListOptions,
  ctx: CliContext,
): Promise<void> {
  const cookies = await resolveCliCookies(options, ctx);
  const tokens = extractCookieTokens(cookies.header);
  const result = await fetchBlockedAccounts({
    cookieHeader: cookies.header,
    tokens,
    ...(options.userAgent === undefined
      ? {}
      : { userAgent: options.userAgent }),
  });

  console.log(formatBlockedAccounts(result));
}

export async function runBlockedMutation(
  action: BlockedMutationAction,
  options: BlockedMutationOptions,
  ctx: CliContext,
): Promise<void> {
  if (options.yes !== true) {
    throw new Error("Blocked user mutations require --yes.");
  }

  const cookies = await resolveCliCookies(options, ctx);
  const tokens = extractCookieTokens(cookies.header);
  const userAgent =
    options.userAgent === undefined ? {} : { userAgent: options.userAgent };
  const userId = await resolveBlockedMutationUserId({
    target: options.target,
    cookieHeader: cookies.header,
    tokens,
    ...userAgent,
  });

  await executeBlockedMutation({
    action,
    userId,
    cookieHeader: cookies.header,
    tokens,
    ...userAgent,
  });

  console.log(formatBlockedMutationSuccess(action, userId));
}

type ResolveBlockedMutationUserIdInput = {
  target: string;
  cookieHeader: string;
  tokens: ReturnType<typeof extractCookieTokens>;
  userAgent?: string;
};

async function resolveBlockedMutationUserId(
  input: ResolveBlockedMutationUserIdInput,
): Promise<string> {
  const target = normalizeBlockedMutationTarget(input.target);
  if (target.length === 0) {
    throw new Error(
      "Blocked user target must be a username or numeric user id.",
    );
  }
  if (/^\d+$/.test(target)) {
    return target;
  }

  const profile = await fetchUserIdByUsername({
    username: target,
    cookieHeader: input.cookieHeader,
    tokens: input.tokens,
    ...(input.userAgent === undefined ? {} : { userAgent: input.userAgent }),
  });
  if ("kind" in profile) {
    throw new Error(
      `Could not resolve Instagram username: ${profile.username}. This profile has blocked the account querying this data.`,
    );
  }
  return profile.userId;
}

function normalizeBlockedMutationTarget(target: string): string {
  const trimmed = target.trim();
  const withoutAt = trimmed.startsWith("@") ? trimmed.slice(1) : trimmed;
  return /^\d+$/.test(withoutAt) ? withoutAt : withoutAt.toLowerCase();
}

function formatBlockedMutationSuccess(
  action: BlockedMutationAction,
  userId: string,
): string {
  return action === "block"
    ? `Blocked user_id: ${userId}.`
    : `Unblocked user_id: ${userId}.`;
}
