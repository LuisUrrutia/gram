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
import { resolveBlockedMutationTarget } from "../lib/relationshipTargets.js";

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
  const target = await resolveBlockedMutationTarget({
    target: options.target,
    cookieHeader: cookies.header,
    tokens,
    ...userAgent,
  });

  await executeBlockedMutation({
    action,
    userId: target.userId,
    cookieHeader: cookies.header,
    tokens,
    ...userAgent,
  });

  console.log(formatBlockedMutationSuccess(action, target.userId));
}

function formatBlockedMutationSuccess(
  action: BlockedMutationAction,
  userId: string,
): string {
  return action === "block"
    ? `Blocked user_id: ${userId}.`
    : `Unblocked user_id: ${userId}.`;
}
