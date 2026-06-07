import type { PostOptions } from "../cli/commandGrammar.js";
import { type CliContext, resolveCliCookies } from "../cli/shared.js";
import { extractCookieTokens } from "../lib/graphql/tokens.js";
import { fetchPost, formatPost } from "../lib/post.js";

export async function runPost(
  options: PostOptions,
  ctx: CliContext,
): Promise<void> {
  const cookies = await resolveCliCookies(options, ctx);
  const tokens = extractCookieTokens(cookies.header);
  const post = await fetchPost({
    shortcodeOrUrl: options.shortcodeOrUrl,
    cookieHeader: cookies.header,
    tokens,
    ...(options.docId === undefined ? {} : { docId: options.docId }),
    ...(options.userAgent === undefined
      ? {}
      : { userAgent: options.userAgent }),
  });

  console.log(
    formatPost(post, {
      fullCaption: options.fullCaption === true,
      mediaLinks: options.mediaLinks === true,
      verbose: options.verbose === true,
    }),
  );
}
