import { mkdir, readFile, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import type { SupportedBrowser } from "../cookies/types.js";

const SUPPORTED_BROWSERS = new Set<SupportedBrowser>([
  "dia",
  "chrome",
  "arc",
  "brave",
  "safari",
  "firefox",
]);

const SENSITIVE_FIELD_NAMES = new Set([
  "cookieHeader",
  "sessionid",
  "csrftoken",
  "ds_user_id",
  "lsd",
  "fbDtsg",
  "fb_dtsg",
  "jazoest",
]);

export type UserConfig = {
  cookies: {
    browser: SupportedBrowser;
    profile?: string;
    bridgePath?: string;
  };
};

type UserConfigOptions = {
  env?: NodeJS.ProcessEnv;
  homeDir?: string;
};

export function resolveUserConfigPath(
  env: NodeJS.ProcessEnv = process.env,
  homeDir: string = homedir(),
): string {
  const xdgConfigHome = env.XDG_CONFIG_HOME?.trim();
  const baseDir =
    xdgConfigHome === undefined || xdgConfigHome.length === 0
      ? join(homeDir, ".config")
      : xdgConfigHome;

  return join(baseDir, "gram", "config.json");
}

export function parseUserConfig(text: string): UserConfig {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error("Invalid JSON in user config.");
  }

  return validateUserConfig(parsed);
}

export function validateUserConfig(value: unknown): UserConfig {
  if (!isPlainObject(value)) {
    throw new Error("User config must be an object.");
  }

  rejectSensitiveFields(value);

  if (!hasOwn(value, "cookies")) {
    throw new Error("Missing user config field: cookies.");
  }

  const cookies = value.cookies;
  if (!isPlainObject(cookies)) {
    throw new Error("User config cookies must be an object.");
  }

  const allowedTopLevelKeys = new Set(["cookies"]);
  for (const key of Object.keys(value)) {
    if (!allowedTopLevelKeys.has(key)) {
      throw new Error(`Unknown field: ${key}`);
    }
  }

  const allowedCookieKeys = new Set(["browser", "profile", "bridgePath"]);
  for (const key of Object.keys(cookies)) {
    if (!allowedCookieKeys.has(key)) {
      throw new Error(`Unknown field: cookies.${key}`);
    }
  }

  if (!hasOwn(cookies, "browser")) {
    throw new Error("cookies.browser is required.");
  }

  const browser = cookies.browser;
  if (
    typeof browser !== "string" ||
    !SUPPORTED_BROWSERS.has(browser as SupportedBrowser)
  ) {
    throw new Error("Unsupported browser in user config.");
  }

  const profile = cookies.profile;
  if (profile !== undefined && typeof profile !== "string") {
    throw new Error("cookies.profile must be a string.");
  }

  const bridgePath = cookies.bridgePath;
  if (bridgePath !== undefined && typeof bridgePath !== "string") {
    throw new Error("cookies.bridgePath must be a string.");
  }

  return {
    cookies: {
      browser: browser as SupportedBrowser,
      ...(profile === undefined ? {} : { profile }),
      ...(bridgePath === undefined ? {} : { bridgePath }),
    },
  };
}

export async function readUserConfig(
  options: UserConfigOptions = {},
): Promise<UserConfig | undefined> {
  const configPath = resolveUserConfigPath(options.env, options.homeDir);

  try {
    const raw = await readFile(configPath, "utf8");
    return parseUserConfig(raw);
  } catch (error) {
    if (isFileNotFoundError(error)) {
      return undefined;
    }

    if (error instanceof Error) {
      throw new Error(
        `Failed to read user config at ${configPath}: ${error.message}`,
      );
    }

    throw new Error(`Failed to read user config at ${configPath}.`);
  }
}

export async function writeUserConfig(
  config: UserConfig,
  options: UserConfigOptions = {},
): Promise<void> {
  const configPath = resolveUserConfigPath(options.env, options.homeDir);
  const validated = validateUserConfig(config);

  await mkdir(dirname(configPath), { recursive: true });
  await writeFile(
    configPath,
    `${JSON.stringify(validated, null, 2)}\n`,
    "utf8",
  );
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function hasOwn(object: Record<string, unknown>, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(object, key);
}

function rejectSensitiveFields(value: unknown, path = ""): void {
  if (Array.isArray(value)) {
    for (const item of value) {
      rejectSensitiveFields(item, path);
    }

    return;
  }

  if (!isPlainObject(value)) {
    return;
  }

  for (const [key, childValue] of Object.entries(value)) {
    const childPath = path.length === 0 ? key : `${path}.${key}`;
    if (SENSITIVE_FIELD_NAMES.has(key)) {
      throw new Error(`Sensitive field not allowed: ${childPath}`);
    }

    rejectSensitiveFields(childValue, childPath);
  }
}

function isFileNotFoundError(error: unknown): error is NodeJS.ErrnoException {
  return (
    error instanceof Error &&
    "code" in error &&
    (error as NodeJS.ErrnoException).code === "ENOENT"
  );
}
