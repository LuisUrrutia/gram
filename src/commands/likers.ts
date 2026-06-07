import type { LikersOptions } from "../cli/commandGrammar.js";
import { type CliContext, resolveCliCookies } from "../cli/shared.js";
import { DEFAULT_USER_AGENT } from "../lib/constants.js";
import {
  extractCookieTokens,
  mergeTokens,
  resolveWebTokens,
} from "../lib/graphql/tokens.js";
import {
  fetchAllPostLikers,
  fetchPostLikers,
  formatPostLikers,
  resolveInstagramPostReference,
} from "../lib/likers.js";

export async function runLikers(
  options: LikersOptions,
  ctx: CliContext,
): Promise<void> {
  if (options.after !== undefined) {
    throw new Error(
      "Instagram likers cursor pagination is not supported by the current doc_id transport.",
    );
  }
  const postReference = resolveInstagramPostReference(options.post);
  const cookies = await resolveCliCookies(options, ctx);
  const userAgent = options.userAgent ?? DEFAULT_USER_AGENT;
  const cookieTokens = extractCookieTokens(cookies.header);
  if (
    cookieTokens.sessionid === undefined ||
    cookieTokens.sessionid.length === 0
  ) {
    throw new Error("Likers requires cookies containing sessionid.");
  }
  const webTokens = await resolveWebTokens(cookies.header, userAgent);
  const tokens = mergeTokens(cookieTokens, webTokens, {});
  const input = {
    mediaId: postReference.mediaId,
    shortcode: postReference.shortcode,
    limit: options.limit,
    cookieHeader: cookies.header,
    tokens,
    userAgent,
  };
  const result = await (options.all === true
    ? fetchAllPostLikers(input)
    : fetchPostLikers(input));

  console.log(formatPostLikers(result));
}
