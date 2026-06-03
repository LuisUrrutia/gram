import type { ResolvedCookies } from "./types.js";

export function parseCookieHeaderNames(cookieHeader: string): string[] {
  return cookieHeader
    .split(";")
    .map((part) => part.trim())
    .filter((part) => part.length > 0)
    .map((part) => part.split("=", 1)[0]?.trim() ?? "")
    .filter((name) => name.length > 0)
    .sort((left, right) => left.localeCompare(right));
}

export function getCookieValue(
  cookieHeader: string,
  name: string,
): string | undefined {
  for (const part of cookieHeader.split(";")) {
    const trimmed = part.trim();
    const separatorIndex = trimmed.indexOf("=");
    if (separatorIndex === -1) {
      continue;
    }
    const cookieName = trimmed.slice(0, separatorIndex).trim();
    if (cookieName === name) {
      return trimmed.slice(separatorIndex + 1);
    }
  }
  return undefined;
}

export function resolveManualCookieHeader(
  cookieHeader: string,
  sourceLabel: "--cookie-header" | "INSTAGRAM_COOKIE_HEADER",
): ResolvedCookies {
  const trimmed = cookieHeader.trim();
  if (trimmed.length === 0) {
    throw new Error(`${sourceLabel} cannot be empty.`);
  }

  return {
    header: trimmed,
    names: parseCookieHeaderNames(trimmed),
    source: { kind: "manual", sourceLabel },
  };
}
