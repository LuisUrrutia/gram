import { afterEach, describe, expect, it, vi } from "vitest";
import { run } from "../src/cli/program.js";

describe("relationship target resolution through CLI commands", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("normalizes numeric relationship targets without username lookup", async () => {
    const fetchImpl = vi.fn<typeof fetch>(async () =>
      responseJson({ users: [] }),
    );
    vi.stubGlobal("fetch", fetchImpl);
    const log = vi.spyOn(console, "log").mockImplementation(() => undefined);

    await expect(
      run([
        "following",
        "--user",
        "@12345678",
        "--cookie-header",
        "sessionid=fake-session; csrftoken=fake-csrf",
      ]),
    ).resolves.toBe(0);

    expect(fetchImpl).toHaveBeenCalledOnce();
    expect(fetchImpl.mock.calls[0]?.[0]).toBe(
      "https://www.instagram.com/api/v1/friendships/12345678/following/?count=12",
    );
    expect(String(log.mock.calls[0]?.[0])).toContain(
      "following for user_id: 12345678",
    );
  });

  it("normalizes numeric blocked mutation targets without username lookup", async () => {
    const fetchImpl = vi.fn<typeof fetch>(async () =>
      responseJson({ status: "ok", responseSecret: "server-response" }),
    );
    vi.stubGlobal("fetch", fetchImpl);
    const log = vi.spyOn(console, "log").mockImplementation(() => undefined);

    await expect(
      run([
        "blocked",
        "block",
        "@12345",
        "--yes",
        "--cookie-header",
        "sessionid=fake-session; csrftoken=fake-csrf",
      ]),
    ).resolves.toBe(0);

    expect(fetchImpl).toHaveBeenCalledOnce();
    expect(fetchImpl.mock.calls[0]?.[0]).toBe(
      "https://www.instagram.com/web/friendships/12345/block/",
    );
    const output = String(log.mock.calls[0]?.[0]);
    expect(output).toContain("Blocked user_id: 12345.");
    expect(output).not.toContain("server-response");
  });
});

function responseJson(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status });
}
