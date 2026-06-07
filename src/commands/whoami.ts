import type { WhoamiOptions } from "../cli/commandGrammar.js";
import {
  type CliContext,
  formatCookieSourceLabel,
  resolveCliCookies,
} from "../cli/shared.js";
import { extractCookieTokens } from "../lib/graphql/tokens.js";
import { fetchWhoami, formatWhoami } from "../lib/whoami.js";

export async function runWhoami(
  options: WhoamiOptions,
  ctx: CliContext,
): Promise<void> {
  const cookies = await resolveCliCookies(options, ctx);
  const tokens = extractCookieTokens(cookies.header);
  const result = await fetchWhoami({
    cookieHeader: cookies.header,
    tokens,
    credentials: formatCookieSourceLabel(cookies.source),
    ...(options.userAgent === undefined
      ? {}
      : { userAgent: options.userAgent }),
  });
  console.log(formatWhoami(result));
}
