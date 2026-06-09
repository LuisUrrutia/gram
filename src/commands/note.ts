import type { NoteGetOptions, NoteSetOptions } from "../cli/commandGrammar.js";
import { type CliContext, resolveCliCookies } from "../cli/shared.js";
import { DEFAULT_USER_AGENT } from "../lib/constants.js";
import type { ActorSource } from "../lib/graphql/client.js";
import { executeNoteMutation } from "../lib/graphql/client.js";
import {
  fetchCurrentNote,
  formatCurrentNote,
} from "../lib/graphql/noteQuery.js";
import {
  extractCookieTokens,
  mergeTokens,
  resolveWebTokens,
} from "../lib/graphql/tokens.js";

export async function runNoteGet(
  options: NoteGetOptions,
  ctx: CliContext,
): Promise<void> {
  const cookies = await resolveCliCookies(options, ctx);
  const tokens = extractCookieTokens(cookies.header);
  if (tokens.sessionid === undefined || tokens.sessionid.length === 0) {
    throw new Error("Note lookup requires cookies containing sessionid.");
  }
  if (tokens.dsUserId === undefined || tokens.dsUserId.length === 0) {
    throw new Error("Note lookup requires cookies containing ds_user_id.");
  }
  const webTokens = await resolveWebTokens(
    cookies.header,
    options.userAgent ?? DEFAULT_USER_AGENT,
  );
  const mergedTokens = mergeTokens(tokens, webTokens, {});
  const note = await fetchCurrentNote({
    cookieHeader: cookies.header,
    tokens: mergedTokens,
    ...(options.userAgent === undefined
      ? {}
      : { userAgent: options.userAgent }),
  });

  console.log(formatCurrentNote(note));
}

export async function runNoteSet(
  options: NoteSetOptions,
  ctx: CliContext,
): Promise<void> {
  const cookies = await resolveCliCookies(options, ctx);

  const cookieTokens = extractCookieTokens(cookies.header);
  const shouldResolveWebTokens =
    !options.dryRun && (options.resolveWebTokens || options.lsd === undefined);
  const webTokens = shouldResolveWebTokens
    ? await resolveWebTokens(
        cookies.header,
        options.userAgent ?? DEFAULT_USER_AGENT,
      )
    : {};
  const tokens = mergeTokens(cookieTokens, webTokens, {
    lsd: options.lsd,
    fbDtsg: options.fbDtsg,
    jazoest: options.jazoest,
  });
  const actor = resolveActor(options.actorId, tokens.dsUserId);

  const request = {
    text: options.text,
    actorId: actor.actorId,
    actorSource: actor.actorSource,
    cookies,
    tokens,
    ...(options.docId === undefined ? {} : { docId: options.docId }),
    ...(options.userAgent === undefined
      ? {}
      : { userAgent: options.userAgent }),
  };

  if (options.dryRun) {
    console.log(formatDryRunPreview(options.text));
    return;
  }

  await executeNoteMutation(request);
  console.log("Instagram Note sent successfully.");
}

function resolveActor(
  actorId: string | undefined,
  dsUserId: string | undefined,
): { actorId: string; actorSource: ActorSource } {
  if (actorId !== undefined && actorId.length > 0) {
    return { actorId, actorSource: "--actor-id" };
  }

  if (dsUserId !== undefined && dsUserId.length > 0) {
    return { actorId: dsUserId, actorSource: "ds_user_id" };
  }

  throw new Error("Provide --actor-id or cookies containing ds_user_id.");
}

function formatDryRunPreview(text: string): string {
  return [
    "Dry run: no Instagram Note was sent.",
    `Would send: ${JSON.stringify(text)}`,
    "Run without --dry-run to send it.",
  ].join("\n");
}
