import type { SetupOptions } from "../cli/options.js";
import { type CliContext, formatCookieSourceLabel } from "../cli/shared.js";
import {
  resolveUserConfigPath,
  writeUserConfig,
} from "../lib/config/userConfig.js";
import type { UserConfig } from "../lib/config/userConfig.js";
import { detectCookieSources } from "../lib/cookies/detect.js";
import type { ResolvedCookies } from "../lib/cookies/types.js";
import { extractCookieTokens } from "../lib/graphql/tokens.js";
import { type WhoamiResult, fetchWhoami } from "../lib/whoami.js";

type SetupSource = Exclude<ResolvedCookies["source"], { kind: "manual" }>;

type ValidatedSetupSource = {
  label: string;
  source: SetupSource;
  user: WhoamiResult;
};

const REQUIRED_SETUP_COOKIE_NAMES = [
  "sessionid",
  "ds_user_id",
  "csrftoken",
] as const;

export async function runSetup(
  options: SetupOptions,
  ctx: CliContext,
): Promise<void> {
  const detections = await detectCookieSources(options);
  const validSources: ValidatedSetupSource[] = [];

  for (const detection of detections) {
    if (!isSetupSource(detection.cookies.source)) {
      continue;
    }

    const label = formatCookieSourceLabel(detection.cookies.source);
    try {
      const user = await fetchWhoami({
        cookieHeader: detection.cookies.header,
        tokens: extractCookieTokens(detection.cookies.header),
        credentials: label,
      });

      validSources.push({
        label,
        source: detection.cookies.source,
        user,
      });
    } catch (error) {
      if (options.browser !== undefined) {
        const reason =
          error instanceof Error ? error.message : "Unknown error.";
        throw new Error(
          formatExplicitValidationFailure(label, detection.cookies, reason),
        );
      }
    }
  }

  if (validSources.length === 0) {
    throw new Error(
      "No usable Instagram cookie source was found. Run `gram setup --browser <browser>` to target a specific browser source.",
    );
  }

  if (validSources.length > 1) {
    throw new Error(
      `Multiple usable Instagram cookie sources were found: ${validSources
        .map((source) => source.label)
        .join(
          ", ",
        )}. Re-run with \`--browser\` and optionally \`--profile\` to choose one.`,
    );
  }

  const selected = validSources[0];
  if (selected === undefined) {
    throw new Error("No usable Instagram cookie source was found.");
  }

  const config = toUserConfig(selected.source);

  await writeUserConfig(config, { env: ctx.env });

  console.log(
    [
      `Saved setup to ${resolveUserConfigPath(ctx.env)}`,
      formatSavedSource(config.cookies),
      `user: @${selected.user.username}${
        selected.user.fullName === undefined
          ? ""
          : ` (${selected.user.fullName})`
      }`,
      `user_id: ${selected.user.userId}`,
    ].join("\n"),
  );
}

function isSetupSource(
  source: ResolvedCookies["source"],
): source is SetupSource {
  return source.kind !== "manual";
}

function toUserConfig(source: SetupSource): UserConfig {
  return {
    cookies: {
      browser: source.kind === "browser" ? source.browser : "dia",
      ...(source.profile === undefined ? {} : { profile: source.profile }),
      ...(source.kind === "dia" && source.bridgePath !== undefined
        ? { bridgePath: source.bridgePath }
        : {}),
    },
  };
}

function formatSavedSource(config: UserConfig["cookies"]): string {
  const parts = [`browser: ${config.browser}`];
  if (config.profile !== undefined) {
    parts.push(`profile: ${config.profile}`);
  }
  if (config.bridgePath !== undefined) {
    parts.push(`bridgePath: ${config.bridgePath}`);
  }
  return parts.join(" | ");
}

function formatExplicitValidationFailure(
  label: string,
  cookies: ResolvedCookies,
  reason: string,
): string {
  return [
    `Instagram cookie source ${label} did not validate: ${reason}`,
    `source: ${label}`,
    `required cookies: ${formatCookiePresence(cookies.names)}`,
    `duplicate auth cookies: ${formatDuplicateAuthCookieCounts(cookies.names)}`,
    `Remediation: Sign in to Instagram in ${formatBrowserDisplayName(
      cookies.source,
    )} and re-run gram setup --browser ${toBrowserName(
      cookies.source,
    )}. If the problem persists, close and reopen the browser, then try again.`,
  ].join("\n");
}

function formatCookiePresence(names: string[]): string {
  const nameSet = new Set(names);
  return REQUIRED_SETUP_COOKIE_NAMES.map(
    (name) => `${name}: ${nameSet.has(name) ? "present" : "missing"}`,
  ).join("; ");
}

function formatDuplicateAuthCookieCounts(names: string[]): string {
  const counts = new Map<string, number>();
  for (const name of names) {
    if (isRequiredSetupCookieName(name)) {
      counts.set(name, (counts.get(name) ?? 0) + 1);
    }
  }

  const duplicates = [...counts]
    .filter((entry) => entry[1] > 1)
    .map(([name, count]) => `${name}=${count}`);

  return duplicates.length === 0 ? "none" : duplicates.join(", ");
}

function toBrowserName(source: ResolvedCookies["source"]): string {
  return source.kind === "browser" ? source.browser : source.kind;
}

function formatBrowserDisplayName(source: ResolvedCookies["source"]): string {
  const browser = toBrowserName(source);
  return browser === "dia" ? "Dia" : browser;
}

function isRequiredSetupCookieName(
  name: string,
): name is (typeof REQUIRED_SETUP_COOKIE_NAMES)[number] {
  return REQUIRED_SETUP_COOKIE_NAMES.some(
    (requiredName) => requiredName === name,
  );
}
