import { afterEach, describe, expect, it, vi } from "vitest";
import { resolveUserConfigPath } from "../src/lib/config/userConfig.js";

vi.mock("../src/lib/cookies/detect.js", () => ({
  detectCookieSources: vi.fn(),
}));

vi.mock("../src/lib/whoami.js", () => ({
  fetchWhoami: vi.fn(),
}));

vi.mock("../src/lib/config/userConfig.js", async () => {
  const actual = await vi.importActual<
    typeof import("../src/lib/config/userConfig.js")
  >("../src/lib/config/userConfig.js");

  return {
    ...actual,
    writeUserConfig: vi.fn(),
  };
});

describe("setup command", () => {
  afterEach(() => {
    vi.clearAllMocks();
    vi.restoreAllMocks();
  });

  it("writes cookie-source metadata and prints a safe success summary", async () => {
    const { runSetup } = await import("../src/commands/setup.js");
    const { detectCookieSources } = await import(
      "../src/lib/cookies/detect.js"
    );
    const { fetchWhoami } = await import("../src/lib/whoami.js");
    const { writeUserConfig } = await import("../src/lib/config/userConfig.js");

    vi.mocked(detectCookieSources).mockResolvedValue([
      {
        candidate: { browser: "chrome", profile: "Default" },
        cookies: {
          header:
            "sessionid=fake-session; csrftoken=fake-csrf; ds_user_id=12345",
          names: ["sessionid", "csrftoken", "ds_user_id"],
          source: { kind: "browser", browser: "chrome", profile: "Default" },
        },
      },
    ]);
    vi.mocked(fetchWhoami).mockResolvedValue({
      username: "luisurrutiaf",
      fullName: "Luis Urrutia",
      userId: "12345",
      engine: "web",
      credentials: "chrome:Default",
    });

    const log = vi.spyOn(console, "log").mockImplementation(() => undefined);

    await expect(
      runSetup({ browser: "chrome" }, { env: { XDG_CONFIG_HOME: "/tmp/xdg" } }),
    ).resolves.toBeUndefined();

    expect(fetchWhoami).toHaveBeenCalledOnce();
    expect(writeUserConfig).toHaveBeenCalledWith(
      { cookies: { browser: "chrome", profile: "Default" } },
      { env: { XDG_CONFIG_HOME: "/tmp/xdg" } },
    );

    const output = String(log.mock.calls[0]?.[0]);
    expect(output).toContain(
      resolveUserConfigPath({ XDG_CONFIG_HOME: "/tmp/xdg" }),
    );
    expect(output).toContain("browser: chrome");
    expect(output).toContain("profile: Default");
    expect(output).toContain("user: @luisurrutiaf (Luis Urrutia)");
    expect(output).toContain("user_id: 12345");
    expect(output).not.toContain("fake-session");
    expect(output).not.toContain("fake-csrf");
    expect(output).not.toContain("ds_user_id");
  });

  it("fails with an actionable hint when no cookie source validates", async () => {
    const { runSetup } = await import("../src/commands/setup.js");
    const { detectCookieSources } = await import(
      "../src/lib/cookies/detect.js"
    );
    const { fetchWhoami } = await import("../src/lib/whoami.js");

    vi.mocked(detectCookieSources).mockResolvedValue([
      {
        candidate: { browser: "chrome" },
        cookies: {
          header: "sessionid=fake-session",
          names: ["sessionid"],
          source: { kind: "browser", browser: "chrome" },
        },
      },
    ]);
    vi.mocked(fetchWhoami).mockRejectedValue(new Error("whoami failed"));

    await expect(runSetup({}, { env: {} })).rejects.toThrow(
      "gram setup --browser <browser>",
    );
  });

  it("fails explicit browser validation with safe cookie diagnostics", async () => {
    const { runSetup } = await import("../src/commands/setup.js");
    const { detectCookieSources } = await import(
      "../src/lib/cookies/detect.js"
    );
    const { fetchWhoami } = await import("../src/lib/whoami.js");
    const { writeUserConfig } = await import("../src/lib/config/userConfig.js");

    vi.mocked(detectCookieSources).mockResolvedValue([
      {
        candidate: { browser: "chrome" },
        cookies: {
          header:
            "sessionid=fake-session-one; sessionid=fake-session-two; csrftoken=fake-csrf",
          names: ["sessionid", "sessionid", "csrftoken"],
          source: { kind: "browser", browser: "chrome" },
        },
      },
    ]);
    vi.mocked(fetchWhoami).mockRejectedValue(
      new Error(
        "Failed to determine current Instagram user. Lookup reasons: current-user HTTP 401; fallback skipped because ds_user_id cookie is missing.",
      ),
    );

    const error = await runSetup(
      { browser: "chrome" },
      { env: { XDG_CONFIG_HOME: "/tmp/xdg" } },
    ).catch((caught: unknown) => caught);

    const message = String(error);
    expect(message).toContain(
      "Instagram cookie source chrome did not validate",
    );
    expect(message).toContain("source: chrome");
    expect(message).toContain("sessionid: present");
    expect(message).toContain("ds_user_id: missing");
    expect(message).toContain("csrftoken: present");
    expect(message).toContain("duplicate auth cookies: sessionid=2");
    expect(message).toContain("current-user HTTP 401");
    expect(message).toContain(
      "fallback skipped because ds_user_id cookie is missing",
    );
    expect(message).toContain("Sign in to Instagram in chrome");
    expect(message).toContain("re-run gram setup --browser chrome");
    expect(message).not.toMatch(
      /fake-session-one|fake-session-two|fake-csrf|Cookie:|sessionid=fake|csrftoken=fake/i,
    );
    expect(writeUserConfig).not.toHaveBeenCalled();
  });

  it("fails with all valid source labels when more than one validates", async () => {
    const { runSetup } = await import("../src/commands/setup.js");
    const { detectCookieSources } = await import(
      "../src/lib/cookies/detect.js"
    );
    const { fetchWhoami } = await import("../src/lib/whoami.js");

    vi.mocked(detectCookieSources).mockResolvedValue([
      {
        candidate: { browser: "chrome" },
        cookies: {
          header: "sessionid=one",
          names: ["sessionid"],
          source: { kind: "browser", browser: "chrome", profile: "Default" },
        },
      },
      {
        candidate: { browser: "firefox" },
        cookies: {
          header: "sessionid=two",
          names: ["sessionid"],
          source: { kind: "browser", browser: "firefox" },
        },
      },
    ]);
    vi.mocked(fetchWhoami).mockResolvedValue({
      username: "luisurrutiaf",
      userId: "12345",
      engine: "web",
      credentials: "chrome:Default",
    });

    await expect(runSetup({}, { env: {} })).rejects.toThrow(
      "chrome:Default, firefox",
    );
    await expect(runSetup({}, { env: {} })).rejects.toThrow("--browser");
    await expect(runSetup({}, { env: {} })).rejects.toThrow("--profile");
  });
});
