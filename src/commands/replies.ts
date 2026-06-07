import type { RepliesOptions } from "../cli/commandGrammar.js";
import { type CliContext, resolveCliCookies } from "../cli/shared.js";
import { extractCookieTokens } from "../lib/graphql/tokens.js";
import {
  fetchReplies,
  formatReplies,
  resolveRepliesTarget,
} from "../lib/replies.js";

export async function runReplies(
  options: RepliesOptions,
  ctx: CliContext,
): Promise<void> {
  const cookies = await resolveCliCookies(options, ctx);
  const tokens = extractCookieTokens(cookies.header);
  const target = resolveRepliesTarget(options.target);
  const result = await fetchReplies({
    mediaId: target.mediaId,
    commentId: options.commentId,
    limit: options.limit,
    ...(options.all === undefined ? {} : { all: options.all }),
    ...(options.pageSize === undefined ? {} : { pageSize: options.pageSize }),
    cookieHeader: cookies.header,
    tokens,
    ...(options.minId === undefined ? {} : { minId: options.minId }),
    ...(target.referer === undefined ? {} : { referer: target.referer }),
    ...(options.userAgent === undefined
      ? {}
      : { userAgent: options.userAgent }),
  });

  console.log(formatReplies(result));
}
