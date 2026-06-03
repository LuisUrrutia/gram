import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("../src/commands/setup.js", () => ({
  runSetup: vi.fn(async () => undefined),
}));

import { run } from "../src/cli/program.js";

describe("program setup command", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("routes gram setup through runSetup", async () => {
    const { runSetup } = await import("../src/commands/setup.js");

    await expect(run(["setup", "--browser", "chrome"], {})).resolves.toBe(0);

    expect(runSetup).toHaveBeenCalledOnce();
    expect(runSetup).toHaveBeenCalledWith({ browser: "chrome" }, { env: {} });
  });
});
