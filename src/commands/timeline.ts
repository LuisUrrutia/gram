import type { TimelineOptions } from "../cli/commandGrammar.js";
import { type CliContext, resolveCliCookies } from "../cli/shared.js";
import { extractCookieTokens } from "../lib/graphql/tokens.js";
import { fetchTimeline, formatTimeline } from "../lib/timeline.js";

export async function runTimeline(
  options: TimelineOptions,
  ctx: CliContext,
): Promise<void> {
  const cookies = await resolveCliCookies(options, ctx);
  const tokens = extractCookieTokens(cookies.header);
  const result = await fetchTimeline({
    limit: options.limit,
    cookieHeader: cookies.header,
    tokens,
    ...(options.after === undefined ? {} : { after: options.after }),
    ...(options.docId === undefined ? {} : { docId: options.docId }),
    ...(options.userAgent === undefined
      ? {}
      : { userAgent: options.userAgent }),
  });

  console.log(
    formatTimeline(result, {
      fullCaptions: options.fullCaptions === true,
      mediaLinks: options.mediaLinks === true,
      verbose: options.verbose === true,
    }),
  );
}
