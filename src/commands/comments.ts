import type { CommentsOptions } from "../cli/commandGrammar.js";
import { type CliContext, resolveCliCookies } from "../cli/shared.js";
import {
  fetchComments,
  formatComments,
  resolveCommentsTarget,
} from "../lib/comments.js";
import { extractCookieTokens } from "../lib/graphql/tokens.js";

export async function runComments(
  options: CommentsOptions,
  ctx: CliContext,
): Promise<void> {
  const cookies = await resolveCliCookies(options, ctx);
  const tokens = extractCookieTokens(cookies.header);
  const target = resolveCommentsTarget(options.target);
  const result = await fetchComments({
    mediaId: target.mediaId,
    limit: options.limit,
    ...(options.all === undefined ? {} : { all: options.all }),
    ...(options.pageSize === undefined ? {} : { pageSize: options.pageSize }),
    cookieHeader: cookies.header,
    tokens,
    ...(options.minId === undefined ? {} : { minId: options.minId }),
    ...(options.maxId === undefined ? {} : { maxId: options.maxId }),
    ...(target.referer === undefined ? {} : { referer: target.referer }),
    ...(options.userAgent === undefined
      ? {}
      : { userAgent: options.userAgent }),
  });

  console.log(formatComments(result));
}
