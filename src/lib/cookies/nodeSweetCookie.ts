import { getCookies, toCookieHeader } from "@steipete/sweet-cookie";
import type { Cookie, GetCookiesOptions } from "@steipete/sweet-cookie";
import { parseCookieHeaderNames } from "./manual.js";
import type { ResolvedCookies, SupportedBrowser } from "./types.js";

type NodeSweetBrowser = Exclude<SupportedBrowser, "dia">;

function browserOptions(
  browser: NodeSweetBrowser,
  profile?: string,
): GetCookiesOptions {
  const base = {
    url: "https://www.instagram.com/",
    timeoutMs: 10_000,
    mode: "merge" as const,
  };

  if (browser === "arc" || browser === "brave") {
    return {
      ...base,
      browsers: ["chrome"],
      chromiumBrowser: browser,
      ...(profile === undefined ? {} : { chromeProfile: profile }),
    };
  }

  if (browser === "chrome") {
    return {
      ...base,
      browsers: ["chrome"],
      ...(profile === undefined ? {} : { chromeProfile: profile }),
    };
  }

  if (browser === "firefox") {
    return {
      ...base,
      browsers: ["firefox"],
      ...(profile === undefined ? {} : { firefoxProfile: profile }),
    };
  }

  return {
    ...base,
    browsers: [browser],
  };
}

export async function resolveNodeSweetCookieHeader(
  browser: NodeSweetBrowser,
  profile?: string,
): Promise<ResolvedCookies> {
  const result = await getCookies(browserOptions(browser, profile));
  const header = toCookieHeader(result.cookies as readonly Cookie[]).trim();
  if (header.length === 0) {
    throw new Error(`No instagram.com cookies found for ${browser}.`);
  }

  return {
    header,
    names: parseCookieHeaderNames(header),
    source: {
      kind: "browser",
      browser,
      ...(profile === undefined ? {} : { profile }),
    },
  };
}
