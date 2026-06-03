import { readUserConfig } from "../lib/config/userConfig.js";
import {
  type ResolveCookiesOptions,
  resolveCookies,
} from "../lib/cookies/resolveCookies.js";
import type {
  CookieSource,
  ResolvedCookies,
  SupportedBrowser,
} from "../lib/cookies/types.js";

export type CliContext = {
  env: NodeJS.ProcessEnv;
};

export function createCliContext(
  env: NodeJS.ProcessEnv = process.env,
): CliContext {
  return { env };
}

export type CliCookieOptions = {
  browser?: SupportedBrowser | undefined;
  profile?: string | undefined;
  cookieHeader?: string | undefined;
  bridgePath?: string | undefined;
};

export async function resolveCliCookies(
  options: CliCookieOptions,
  ctx: CliContext,
): Promise<ResolvedCookies> {
  return resolveCookies(await resolveCliCookieOptions(options, ctx));
}

export async function resolveCliCookieOptions(
  options: CliCookieOptions,
  ctx: CliContext,
): Promise<ResolveCookiesOptions> {
  const explicitOptions = {
    browser: options.browser,
    profile: options.profile,
    cookieHeader: options.cookieHeader,
    envCookieHeader: ctx.env.INSTAGRAM_COOKIE_HEADER,
    bridgePath: options.bridgePath,
  } satisfies ResolveCookiesOptions;

  if (options.cookieHeader !== undefined) {
    return explicitOptions;
  }

  if (
    ctx.env.INSTAGRAM_COOKIE_HEADER !== undefined &&
    ctx.env.INSTAGRAM_COOKIE_HEADER.trim().length > 0
  ) {
    return explicitOptions;
  }

  if (options.browser !== undefined) {
    return explicitOptions;
  }

  const userConfig = await readUserConfig({ env: ctx.env });
  if (userConfig === undefined) {
    throw new Error(
      "Provide --cookie-header, INSTAGRAM_COOKIE_HEADER, --browser, or run gram setup --browser <browser>.",
    );
  }

  return {
    browser: userConfig.cookies.browser,
    profile: options.profile ?? userConfig.cookies.profile,
    cookieHeader: options.cookieHeader,
    envCookieHeader: ctx.env.INSTAGRAM_COOKIE_HEADER,
    bridgePath: options.bridgePath ?? userConfig.cookies.bridgePath,
  };
}

export function formatCookieSourceLabel(source: CookieSource): string {
  if (source.kind === "manual") {
    return source.sourceLabel;
  }

  if (source.kind === "dia") {
    return source.profile === undefined ? "dia" : `dia:${source.profile}`;
  }

  return source.profile === undefined
    ? source.browser
    : `${source.browser}:${source.profile}`;
}
