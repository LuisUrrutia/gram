import { resolveDiaCookieHeader } from "./diaBridge.js";
import { resolveManualCookieHeader } from "./manual.js";
import { resolveNodeSweetCookieHeader } from "./nodeSweetCookie.js";
import type { ResolvedCookies, SupportedBrowser } from "./types.js";

export type ResolveCookiesOptions = {
  browser?: SupportedBrowser | undefined;
  profile?: string | undefined;
  cookieHeader?: string | undefined;
  envCookieHeader?: string | undefined;
  bridgePath?: string | undefined;
};

export async function resolveCookies(
  options: ResolveCookiesOptions,
): Promise<ResolvedCookies> {
  if (options.cookieHeader !== undefined) {
    return resolveManualCookieHeader(options.cookieHeader, "--cookie-header");
  }

  if (
    options.envCookieHeader !== undefined &&
    options.envCookieHeader.trim().length > 0
  ) {
    return resolveManualCookieHeader(
      options.envCookieHeader,
      "INSTAGRAM_COOKIE_HEADER",
    );
  }

  const browser = options.browser;
  if (browser === undefined) {
    throw new Error(
      "Provide --cookie-header, INSTAGRAM_COOKIE_HEADER, or --browser.",
    );
  }

  if (browser === "dia") {
    return resolveDiaCookieHeader(options.profile, options.bridgePath);
  }

  return resolveNodeSweetCookieHeader(browser, options.profile);
}
