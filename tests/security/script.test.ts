import { describe, expect, it } from "vitest";
import { MockAdapter } from "../../src/virtualdj/mock-adapter.js";
import { VdjBridge } from "../../src/virtualdj/bridge.js";

describe("script allowlist", () => {
  const vdj = new VdjBridge(new MockAdapter());

  it.each([
    "system \"calc.exe\"", "settings", "setting \"oscPort\" 9000", "browsed_file_rename", "deck 1 sampler_pad_shift 1", "close",
    "play & close", "deck 1 play ? close : close", "deck 1 level `get_var x`", "deck 9 play", "deck 1 deck 2 play", "PLAY", "",
    'deck 1 load "a" & close', 'deck 1 load "a\' & close', "play\nclose", "get_title",
  ])("refuses %j", async (script) => {
    await expect(vdj.execute(script)).rejects.toMatchObject({ code: "SCRIPT_NOT_ALLOWED" });
  });

  it("does not run actions through a query", async () => {
    await expect(vdj.text("deck 1 unload")).rejects.toMatchObject({ code: "SCRIPT_NOT_ALLOWED" });
  });

  it("allows script characters inside quoted text", async () => {
    await expect(vdj.execute('search "rock & roll ? : close"')).resolves.toBe(true);
  });
});
