import { resolveCookies } from "./resolveCookies.js";
import type { ResolvedCookies, SupportedBrowser } from "./types.js";

export const supportedCookieSourceOrder = [
  "dia",
  "chrome",
  "arc",
  "brave",
  "safari",
  "firefox",
] as const satisfies readonly SupportedBrowser[];

export type CookieSourceCandidate = {
  browser: SupportedBrowser;
  profile?: string;
  bridgePath?: string;
};

export type CookieSourceDetectionOptions = {
  browser?: SupportedBrowser;
  profile?: string;
  bridgePath?: string;
};

export type CookieSourceDetection = {
  candidate: CookieSourceCandidate;
  cookies: ResolvedCookies;
};

export type CookieSourceResolver = (
  candidate: CookieSourceCandidate,
) => Promise<ResolvedCookies>;

export async function detectCookieSources(
  options: CookieSourceDetectionOptions,
  resolver: CookieSourceResolver = resolveCookiesFromCandidate,
): Promise<CookieSourceDetection[]> {
  const candidates = buildCookieSourceCandidates(options);
  const detections: CookieSourceDetection[] = [];

  for (const candidate of candidates) {
    try {
      const cookies = await resolver(candidate);
      detections.push({ candidate, cookies });
    } catch (error) {
      if (options.browser !== undefined) {
        throw error;
      }
    }
  }

  return detections;
}

function buildCookieSourceCandidates(
  options: CookieSourceDetectionOptions,
): CookieSourceCandidate[] {
  if (options.browser !== undefined) {
    return [
      buildCandidate(options.browser, options.profile, options.bridgePath),
    ];
  }

  return supportedCookieSourceOrder.map((browser) =>
    buildCandidate(browser, options.profile, options.bridgePath),
  );
}

function buildCandidate(
  browser: SupportedBrowser,
  profile?: string,
  bridgePath?: string,
): CookieSourceCandidate {
  return {
    browser,
    ...(profile === undefined ? {} : { profile }),
    ...(browser === "dia" && bridgePath !== undefined ? { bridgePath } : {}),
  };
}

async function resolveCookiesFromCandidate(
  candidate: CookieSourceCandidate,
): Promise<ResolvedCookies> {
  return resolveCookies(candidate);
}
