import { mkdtemp, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  parseUserConfig,
  readUserConfig,
  resolveUserConfigPath,
  validateUserConfig,
  writeUserConfig,
} from "../src/lib/config/userConfig.js";

describe("user config", () => {
  it("resolves the XDG config path and falls back to home config", () => {
    expect(
      resolveUserConfigPath(
        { XDG_CONFIG_HOME: "  /tmp/xdg-config  " },
        "/home/alice",
      ),
    ).toBe("/tmp/xdg-config/gram/config.json");

    expect(resolveUserConfigPath({}, "/home/alice")).toBe(
      "/home/alice/.config/gram/config.json",
    );

    expect(
      resolveUserConfigPath({ XDG_CONFIG_HOME: "   " }, "/home/alice"),
    ).toBe("/home/alice/.config/gram/config.json");
  });

  it("parses and validates strict cookie-source metadata only", () => {
    expect(
      parseUserConfig('{"cookies":{"browser":"chrome","profile":"Default"}}'),
    ).toEqual({
      cookies: {
        browser: "chrome",
        profile: "Default",
      },
    });

    expect(() => parseUserConfig("[")).toThrow("Invalid JSON in user config");
    expect(() => parseUserConfig("[]")).toThrow("must be an object");
    expect(() => parseUserConfig("null")).toThrow("must be an object");

    expect(() => validateUserConfig({})).toThrow(
      "Missing user config field: cookies",
    );
    expect(() => validateUserConfig({ cookies: {} })).toThrow(
      "cookies.browser is required",
    );
    expect(() => validateUserConfig({ cookies: { browser: "opera" } })).toThrow(
      "Unsupported browser",
    );
    expect(() => validateUserConfig({ cookies: { browser: "dia" } })).toThrow(
      "Unsupported browser",
    );
    expect(() =>
      validateUserConfig({
        cookies: { browser: "chrome", bridgePath: "/tmp/bridge" },
      }),
    ).toThrow("Unknown field: cookies.bridgePath");
    expect(() =>
      validateUserConfig({
        cookies: { browser: "chrome", profileName: "Default" },
      }),
    ).toThrow("Unknown field: cookies.profileName");
    expect(() =>
      validateUserConfig({
        cookies: { browser: "chrome" },
        sessionid: "fake",
      }),
    ).toThrow("Sensitive field not allowed: sessionid");
  });

  it("reads missing configs as undefined and round-trips valid configs", async () => {
    const tempDir = await mkdtemp(join(tmpdir(), "gram-user-config-"));
    const env = { XDG_CONFIG_HOME: tempDir };
    const configPath = resolveUserConfigPath(env, "/home/alice");

    await expect(
      readUserConfig({ env, homeDir: "/home/alice" }),
    ).resolves.toBeUndefined();

    await writeUserConfig(
      {
        cookies: {
          browser: "firefox",
          profile: "Default",
        },
      },
      { env, homeDir: "/home/alice" },
    );

    await expect(
      readUserConfig({ env, homeDir: "/home/alice" }),
    ).resolves.toEqual({
      cookies: {
        browser: "firefox",
        profile: "Default",
      },
    });
  });

  it("writes pretty JSON with a trailing newline and creates the parent directory", async () => {
    const tempDir = await mkdtemp(join(tmpdir(), "gram-user-config-"));
    const env = { XDG_CONFIG_HOME: tempDir };
    const configPath = resolveUserConfigPath(env, "/home/alice");

    await writeUserConfig(
      {
        cookies: {
          browser: "brave",
          profile: "Default",
        },
      },
      { env, homeDir: "/home/alice" },
    );

    await expect(readFile(configPath, "utf8")).resolves.toBe(
      '{\n  "cookies": {\n    "browser": "brave",\n    "profile": "Default"\n  }\n}\n',
    );
  });
});
