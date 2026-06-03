import { describe, expect, it, vi } from "vitest";
import type { ResolveCookiesOptions } from "../src/lib/cookies/resolveCookies.js";

vi.mock("../src/lib/config/userConfig.js", async () => {
  const actual = await vi.importActual<
    typeof import("../src/lib/config/userConfig.js")
  >("../src/lib/config/userConfig.js");

  return {
    ...actual,
    readUserConfig: vi.fn(),
  };
});

vi.mock("../src/lib/cookies/resolveCookies.js", () => ({
  resolveCookies: vi.fn(),
}));

describe("resolveCliCookieOptions", () => {
  it("uses explicit cookie headers without reading invalid user config", async () => {
    const { resolveCliCookieOptions } = await import("../src/cli/shared.js");
    const { readUserConfig } = await import("../src/lib/config/userConfig.js");

    vi.mocked(readUserConfig).mockRejectedValue(new Error("invalid config"));

    await expect(
      resolveCliCookieOptions(
        {
          browser: "chrome",
          profile: "Default",
          cookieHeader: "sessionid=manual",
        },
        { env: { INSTAGRAM_COOKIE_HEADER: "sessionid=env" } },
      ),
    ).resolves.toEqual({
      browser: "chrome",
      profile: "Default",
      cookieHeader: "sessionid=manual",
      envCookieHeader: "sessionid=env",
      bridgePath: undefined,
    } satisfies ResolveCookiesOptions);
    expect(readUserConfig).not.toHaveBeenCalled();
  });

  it("uses non-empty env cookie headers without reading invalid user config", async () => {
    const { resolveCliCookieOptions } = await import("../src/cli/shared.js");
    const { readUserConfig } = await import("../src/lib/config/userConfig.js");

    vi.mocked(readUserConfig).mockRejectedValue(new Error("invalid config"));

    await expect(
      resolveCliCookieOptions(
        { browser: "chrome", profile: "Default" },
        { env: { INSTAGRAM_COOKIE_HEADER: "  sessionid=env  " } },
      ),
    ).resolves.toEqual({
      browser: "chrome",
      profile: "Default",
      cookieHeader: undefined,
      envCookieHeader: "  sessionid=env  ",
      bridgePath: undefined,
    } satisfies ResolveCookiesOptions);
    expect(readUserConfig).not.toHaveBeenCalled();
  });

  it("uses explicit browser options without reading invalid user config", async () => {
    const { resolveCliCookieOptions } = await import("../src/cli/shared.js");
    const { readUserConfig } = await import("../src/lib/config/userConfig.js");

    vi.mocked(readUserConfig).mockRejectedValue(new Error("invalid config"));

    await expect(
      resolveCliCookieOptions(
        { browser: "dia", profile: "Explicit", bridgePath: "/explicit/bridge" },
        { env: { INSTAGRAM_COOKIE_HEADER: "   " } },
      ),
    ).resolves.toEqual({
      browser: "dia",
      profile: "Explicit",
      cookieHeader: undefined,
      envCookieHeader: "   ",
      bridgePath: "/explicit/bridge",
    } satisfies ResolveCookiesOptions);
    expect(readUserConfig).not.toHaveBeenCalled();
  });

  it("falls back to saved user config and lets explicit profile and bridge path override saved values", async () => {
    const { resolveCliCookieOptions } = await import("../src/cli/shared.js");
    const { readUserConfig } = await import("../src/lib/config/userConfig.js");

    vi.mocked(readUserConfig).mockResolvedValue({
      cookies: {
        browser: "dia",
        profile: "Saved",
        bridgePath: "/saved/bridge",
      },
    });

    await expect(
      resolveCliCookieOptions(
        { profile: "Explicit", bridgePath: "/explicit/bridge" },
        { env: { XDG_CONFIG_HOME: "/tmp/xdg", INSTAGRAM_COOKIE_HEADER: "" } },
      ),
    ).resolves.toEqual({
      browser: "dia",
      profile: "Explicit",
      cookieHeader: undefined,
      envCookieHeader: "",
      bridgePath: "/explicit/bridge",
    } satisfies ResolveCookiesOptions);
    expect(readUserConfig).toHaveBeenCalledWith({
      env: { XDG_CONFIG_HOME: "/tmp/xdg", INSTAGRAM_COOKIE_HEADER: "" },
    });
  });

  it("returns an actionable error when no explicit or saved cookie source exists", async () => {
    const { resolveCliCookieOptions } = await import("../src/cli/shared.js");
    const { readUserConfig } = await import("../src/lib/config/userConfig.js");

    vi.mocked(readUserConfig).mockResolvedValue(undefined);

    await expect(resolveCliCookieOptions({}, { env: {} })).rejects.toThrow(
      "Provide --cookie-header, INSTAGRAM_COOKIE_HEADER, --browser, or run gram setup --browser <browser>.",
    );
  });
});

describe("resolveCliCookies", () => {
  it("passes saved config cookie options to resolveCookies", async () => {
    const { resolveCliCookies } = await import("../src/cli/shared.js");
    const { readUserConfig } = await import("../src/lib/config/userConfig.js");
    const { resolveCookies } = await import(
      "../src/lib/cookies/resolveCookies.js"
    );

    vi.mocked(readUserConfig).mockResolvedValue({
      cookies: { browser: "firefox", profile: "Saved" },
    });
    vi.mocked(resolveCookies).mockResolvedValue({
      header: "sessionid=fake",
      names: ["sessionid"],
      source: { kind: "browser", browser: "firefox", profile: "Saved" },
    });

    await expect(resolveCliCookies({}, { env: {} })).resolves.toEqual({
      header: "sessionid=fake",
      names: ["sessionid"],
      source: { kind: "browser", browser: "firefox", profile: "Saved" },
    });
    expect(resolveCookies).toHaveBeenCalledWith({
      browser: "firefox",
      profile: "Saved",
      cookieHeader: undefined,
      envCookieHeader: undefined,
      bridgePath: undefined,
    });
  });
});
