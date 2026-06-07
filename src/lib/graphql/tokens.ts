import { INSTAGRAM_HOME_URL } from "../constants.js";
import { getCookieValue } from "../cookies/manual.js";
import {
  buildPrivateWebHeaders,
  requestPrivateWebText,
} from "../privateWebRuntime.js";

export type InstagramTokens = {
  csrftoken?: string;
  dsUserId?: string;
  sessionid?: string;
  lsd?: string;
  fbDtsg?: string;
  jazoest?: string;
};

export type TokenOverrides = {
  lsd?: string | undefined;
  fbDtsg?: string | undefined;
  jazoest?: string | undefined;
};

export function deriveJazoest(token: string): string {
  const sum = Array.from(token).reduce(
    (total, character) => total + character.charCodeAt(0),
    0,
  );
  return `2${sum}`;
}

export function extractCookieTokens(cookieHeader: string): InstagramTokens {
  return compactTokens({
    csrftoken: getCookieValue(cookieHeader, "csrftoken"),
    dsUserId: getCookieValue(cookieHeader, "ds_user_id"),
    sessionid: getCookieValue(cookieHeader, "sessionid"),
  });
}

export function extractWebTokensFromHtml(
  html: string,
): Pick<InstagramTokens, "lsd" | "fbDtsg" | "jazoest"> {
  const fbDtsg = firstMatch(html, [
    /\["DTSGInitialData",\s*\[\],\s*\{\s*"token"\s*:\s*"([^"]+)"/,
    /"DTSGInitialData"\s*,\s*\[\]\s*,\s*\{\s*"token"\s*:\s*"([^"]+)"/,
    /"DTSGInitData"\s*,\s*\[\]\s*,\s*\{\s*"token"\s*:\s*"([^"]+)"/,
    /"fbDtsg"\s*:\s*"([^"]+)"/,
    /name=["']fb_dtsg["']\s+value=["']([^"']+)["']/i,
  ]);

  const jazoest = firstMatch(html, [
    /"jazoest"\s*:\s*"([^"]+)"/,
    /name=["']jazoest["']\s+value=["']([^"']+)["']/i,
    /[?&](?:amp;)?jazoest=([^&#"'<>\s]+)/,
  ]);

  return compactTokens({
    lsd: firstMatch(html, [
      /\["LSD",\s*\[\],\s*\{\s*"token"\s*:\s*"([^"]+)"/,
      /"LSD"\s*,\s*\[\]\s*,\s*\{\s*"token"\s*:\s*"([^"]+)"/,
      /"lsd"\s*:\s*"([^"]+)"/i,
      /name=["']lsd["']\s+value=["']([^"']+)["']/i,
    ]),
    fbDtsg,
    jazoest:
      jazoest ?? (fbDtsg === undefined ? undefined : deriveJazoest(fbDtsg)),
  });
}

export async function resolveWebTokens(
  cookieHeader: string,
  userAgent: string,
  fetchImpl?: typeof fetch,
): Promise<Pick<InstagramTokens, "lsd" | "fbDtsg" | "jazoest">> {
  const html = await requestPrivateWebText({
    endpoint: INSTAGRAM_HOME_URL,
    method: "GET",
    headers: buildPrivateWebHeaders({
      cookieHeader,
      userAgent,
      referer: INSTAGRAM_HOME_URL,
    }),
    ...(fetchImpl === undefined ? {} : { fetchImpl }),
    failureMessage: "Instagram token bootstrap GET",
  });

  return extractWebTokensFromHtml(html);
}

export function mergeTokens(
  cookieTokens: InstagramTokens,
  webTokens: Pick<InstagramTokens, "lsd" | "fbDtsg" | "jazoest">,
  overrides: TokenOverrides,
): InstagramTokens {
  return compactTokens({
    ...cookieTokens,
    lsd: overrides.lsd ?? webTokens.lsd,
    fbDtsg: overrides.fbDtsg ?? webTokens.fbDtsg,
    jazoest: overrides.jazoest ?? webTokens.jazoest,
  });
}

function compactTokens(tokens: {
  csrftoken?: string | undefined;
  dsUserId?: string | undefined;
  sessionid?: string | undefined;
  lsd?: string | undefined;
  fbDtsg?: string | undefined;
  jazoest?: string | undefined;
}): InstagramTokens {
  return Object.fromEntries(
    Object.entries(tokens).filter(
      (entry): entry is [string, string] => entry[1] !== undefined,
    ),
  );
}

function firstMatch(html: string, patterns: RegExp[]): string | undefined {
  for (const pattern of patterns) {
    const match = html.match(pattern);
    const value = match?.[1];
    if (value !== undefined && value.length > 0) {
      return value;
    }
  }
  return undefined;
}
