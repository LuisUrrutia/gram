import { describe, expect, it, vi } from "vitest";
import {
  detectCookieSources,
  supportedCookieSourceOrder,
} from "../src/lib/cookies/detect.js";
import type { CookieSourceCandidate } from "../src/lib/cookies/detect.js";
import type { ResolvedCookies } from "../src/lib/cookies/types.js";

describe("cookie source detection", () => {
  it("exports the supported detection order", () => {
    expect(supportedCookieSourceOrder).toEqual([
      "dia",
      "chrome",
      "arc",
      "brave",
      "safari",
      "firefox",
    ]);
  });

  it("scans every supported browser candidate and preserves source metadata", async () => {
    const resolver = vi.fn(async (candidate: CookieSourceCandidate) =>
      resolvedCookies(candidate),
    );

    const detections = await detectCookieSources(
      { profile: "Default", bridgePath: "/tmp/dia-bridge" },
      resolver,
    );

    expect(resolver.mock.calls.map(([candidate]) => candidate)).toEqual([
      { browser: "dia", profile: "Default", bridgePath: "/tmp/dia-bridge" },
      { browser: "chrome", profile: "Default" },
      { browser: "arc", profile: "Default" },
      { browser: "brave", profile: "Default" },
      { browser: "safari", profile: "Default" },
      { browser: "firefox", profile: "Default" },
    ]);

    expect(detections).toEqual([
      {
        candidate: {
          browser: "dia",
          profile: "Default",
          bridgePath: "/tmp/dia-bridge",
        },
        cookies: resolvedCookies({
          browser: "dia",
          profile: "Default",
          bridgePath: "/tmp/dia-bridge",
        }),
      },
      {
        candidate: { browser: "chrome", profile: "Default" },
        cookies: resolvedCookies({ browser: "chrome", profile: "Default" }),
      },
      {
        candidate: { browser: "arc", profile: "Default" },
        cookies: resolvedCookies({ browser: "arc", profile: "Default" }),
      },
      {
        candidate: { browser: "brave", profile: "Default" },
        cookies: resolvedCookies({ browser: "brave", profile: "Default" }),
      },
      {
        candidate: { browser: "safari", profile: "Default" },
        cookies: resolvedCookies({ browser: "safari", profile: "Default" }),
      },
      {
        candidate: { browser: "firefox", profile: "Default" },
        cookies: resolvedCookies({ browser: "firefox", profile: "Default" }),
      },
    ]);
  });

  it("keeps scanning when a browser candidate fails", async () => {
    const resolver = vi.fn(async (candidate: CookieSourceCandidate) => {
      if (candidate.browser === "chrome") {
        throw new Error("no chrome cookies");
      }

      return resolvedCookies(candidate);
    });

    const detections = await detectCookieSources({}, resolver);

    expect(detections.map(({ candidate }) => candidate.browser)).toEqual([
      "dia",
      "arc",
      "brave",
      "safari",
      "firefox",
    ]);
  });

  it("propagates explicit browser resolver errors", async () => {
    const resolver = vi.fn(async () => {
      throw new Error("no chrome cookies");
    });

    await expect(
      detectCookieSources({ browser: "chrome" }, resolver),
    ).rejects.toThrow("no chrome cookies");
  });
});

function resolvedCookies(candidate: CookieSourceCandidate): ResolvedCookies {
  return {
    header: "sessionid=fake-session",
    names: ["sessionid"],
    source: candidateToSource(candidate),
  };
}

function candidateToSource(
  candidate: CookieSourceCandidate,
): ResolvedCookies["source"] {
  if (candidate.browser === "dia") {
    return {
      kind: "dia",
      ...(candidate.profile === undefined
        ? {}
        : { profile: candidate.profile }),
      ...(candidate.bridgePath === undefined
        ? {}
        : { bridgePath: candidate.bridgePath }),
    };
  }

  return {
    kind: "browser",
    browser: candidate.browser,
    ...(candidate.profile === undefined ? {} : { profile: candidate.profile }),
  };
}
