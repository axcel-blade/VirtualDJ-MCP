import { describe, expect, it } from "vitest";
import type { VdjAdapter } from "../../src/virtualdj/adapter.js";
import { near, VdjBridge } from "../../src/virtualdj/bridge.js";

const bridge = (answers: string[], accepted = true) => {
  const adapter: VdjAdapter = { source: "mock", execute: async () => accepted, query: async () => (answers.length > 1 ? answers.shift()! : answers[0]!) };
  return new VdjBridge(adapter, 120);
};

describe("VdjBridge", () => {
  it("runs tool calls one at a time, in order, and continues after a failure", async () => {
    let active = 0;
    const order: number[] = [];
    const vdj = bridge(["true"]);
    const work = (n: number) => () => (async () => {
      expect(++active).toBe(1);
      await new Promise((r) => setTimeout(r, 5));
      active--;
      order.push(n);
      if (n === 1) throw new Error("boom");
    })();
    const results = await Promise.allSettled([vdj.exclusive(work(1)), vdj.exclusive(work(2))]);
    expect(results.map((r) => r.status)).toEqual(["rejected", "fulfilled"]);
    expect(order).toEqual([1, 2]);
  });

  it("waits for a change to show", async () => {
    const vdj = bridge(["false", "false", "true"]);
    await expect(vdj.change("deck 1 play", () => vdj.flag("deck 1 play"), (on) => on)).resolves.toBe(true);
  });

  it("does not report a change VirtualDJ does not show", async () => {
    for (const accepted of [true, false]) {
      const vdj = bridge(["20%"], accepted);
      await expect(vdj.change("crossfader 80%", () => vdj.percent("crossfader"), near(80))).rejects.toMatchObject({
        code: "NOT_CONFIRMED", message: expect.stringContaining(accepted ? "accepted" : "refused"),
      });
    }
  });
});
