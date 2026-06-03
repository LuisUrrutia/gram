import { describe, expect, it } from "vitest";
import { resolveManualCookieHeader } from "../src/lib/cookies/manual.js";
import {
  buildDryRunSummary,
  validateRequiredExecutionInputs,
} from "../src/lib/graphql/client.js";
import { redactHeaders } from "../src/lib/redaction.js";

describe("redaction", () => {
  it("redacts sensitive headers and leaves harmless headers visible", () => {
    expect(
      redactHeaders({
        cookie: "csrftoken=fake-csrf; sessionid=fake-session",
        "x-csrftoken": "fake-csrf",
        "x-fb-lsd": "fake-lsd",
        "x-ig-app-id": "936619743392459",
      }),
    ).toEqual({
      cookie: "[redacted]",
      "x-csrftoken": "[redacted]",
      "x-fb-lsd": "[redacted]",
      "x-ig-app-id": "936619743392459",
    });
  });

  it("keeps raw cookie and token values out of dry-run summaries", () => {
    const summary = buildDryRunSummary({
      text: "hello",
      actorId: "12345",
      actorSource: "ds_user_id",
      cookies: resolveManualCookieHeader(
        "csrftoken=fake-csrf; ds_user_id=12345; sessionid=fake-session",
        "--cookie-header",
      ),
      tokens: {
        csrftoken: "fake-csrf",
        dsUserId: "12345",
        sessionid: "fake-session",
        lsd: "fake-lsd",
      },
    });

    const serialized = JSON.stringify(summary);
    expect(summary.willExecute).toBe(false);
    expect(summary.cookieNamesPresent).toEqual([
      "csrftoken",
      "ds_user_id",
      "sessionid",
    ]);
    expect(summary.tokenNamesPresent).toEqual(["csrftoken", "lsd"]);
    expect(serialized).not.toContain("fake-csrf");
    expect(serialized).not.toContain("fake-session");
    expect(serialized).not.toContain("fake-lsd");
    expect(serialized).not.toContain("hello");
  });

  it("requires sessionid before live execution", () => {
    expect(() =>
      validateRequiredExecutionInputs({
        text: "hello",
        actorId: "12345",
        actorSource: "ds_user_id",
        cookies: resolveManualCookieHeader(
          "csrftoken=fake-csrf; ds_user_id=12345",
          "--cookie-header",
        ),
        tokens: {
          csrftoken: "fake-csrf",
          dsUserId: "12345",
          lsd: "fake-lsd",
        },
      }),
    ).toThrow("sessionid");
  });
});
