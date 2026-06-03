export type SupportedBrowser =
  | "dia"
  | "chrome"
  | "arc"
  | "brave"
  | "safari"
  | "firefox";

export type CookieRecord = {
  domain: string;
  name: string;
  value: string;
  path?: string;
  expires?: number | null;
  isSecure?: boolean;
  isHTTPOnly?: boolean;
};

export type CookieSource =
  | {
      kind: "manual";
      sourceLabel: "--cookie-header" | "INSTAGRAM_COOKIE_HEADER";
    }
  | {
      kind: "browser";
      browser: Exclude<SupportedBrowser, "dia">;
      profile?: string;
    }
  | { kind: "dia"; profile?: string; bridgePath?: string };

export type ResolvedCookies = {
  header: string;
  names: string[];
  source: CookieSource;
};
