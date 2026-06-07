import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it, vi } from "vitest";
import {
  deriveJazoest,
  extractCookieTokens,
  extractWebTokensFromHtml,
  mergeTokens,
  resolveWebTokens,
} from "../src/lib/graphql/tokens.js";

const fixturesDir = join(dirname(fileURLToPath(import.meta.url)), "fixtures");

describe("token extraction", () => {
  it("extracts csrf, actor, and session cookie values without logging them", () => {
    expect(
      extractCookieTokens(
        "csrftoken=fake-csrf; ds_user_id=12345; sessionid=fake-session",
      ),
    ).toEqual({
      csrftoken: "fake-csrf",
      dsUserId: "12345",
      sessionid: "fake-session",
    });
  });

  it("extracts synthetic web tokens from bootstrapped HTML patterns", () => {
    const html = readFileSync(join(fixturesDir, "instagram-home.html"), "utf8");

    expect(extractWebTokensFromHtml(html)).toEqual({
      lsd: "fake-lsd-token",
      fbDtsg: "fake-fb-dtsg-token",
      jazoest: "fake-jazoest-token",
    });
  });

  it("extracts jazoest from Instagram URL bootstrap params", () => {
    expect(
      extractWebTokensFromHtml(
        '<script src="/async/bootstrap/?__a=1&jazoest=fake-query-jazoest"></script>',
      ),
    ).toEqual({ jazoest: "fake-query-jazoest" });
  });

  it("derives jazoest from fb_dtsg when html does not include a literal value", () => {
    expect(deriveJazoest("abc")).toBe("2294");
    expect(
      extractWebTokensFromHtml('<input name="fb_dtsg" value="abc" />'),
    ).toEqual({ fbDtsg: "abc", jazoest: "2294" });
  });

  it("keeps a literal jazoest instead of deriving one from fb_dtsg", () => {
    expect(
      extractWebTokensFromHtml(
        '<input name="fb_dtsg" value="abc" /><input name="jazoest" value="literal-jazoest" />',
      ),
    ).toEqual({ fbDtsg: "abc", jazoest: "literal-jazoest" });
  });

  it("lets CLI overrides replace resolved web tokens", () => {
    expect(
      mergeTokens(
        { csrftoken: "fake-csrf", dsUserId: "12345" },
        { lsd: "html-lsd", fbDtsg: "html-dtsg", jazoest: "html-jazoest" },
        { lsd: "cli-lsd", fbDtsg: "cli-dtsg" },
      ),
    ).toEqual({
      csrftoken: "fake-csrf",
      dsUserId: "12345",
      lsd: "cli-lsd",
      fbDtsg: "cli-dtsg",
      jazoest: "html-jazoest",
    });
  });

  it("resolves web tokens through the provided fetch adapter", async () => {
    const fetchImpl = vi.fn<typeof fetch>(async () =>
      responseText(
        '<input name="fb_dtsg" value="fake-fb-dtsg" /><input name="jazoest" value="fake-jazoest" />',
      ),
    );

    await expect(
      resolveWebTokens(
        "sessionid=fake-session; csrftoken=fake-csrf",
        "fake-agent",
        fetchImpl,
      ),
    ).resolves.toEqual({ fbDtsg: "fake-fb-dtsg", jazoest: "fake-jazoest" });

    expect(fetchImpl).toHaveBeenCalledOnce();
    expect(fetchImpl.mock.calls[0]?.[0]).toBe("https://www.instagram.com/");
    expect(fetchImpl.mock.calls[0]?.[1]).toMatchObject({
      method: "GET",
      headers: {
        cookie: "sessionid=fake-session; csrftoken=fake-csrf",
        referer: "https://www.instagram.com/",
        "user-agent": "fake-agent",
      },
    });
  });
});

function responseText(body: string, status = 200): Response {
  return new Response(body, { status });
}
