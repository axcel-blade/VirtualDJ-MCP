import { ToolError } from "../utils/errors.js";
import type { VdjAdapter } from "./adapter.js";
import { checkScript, parseFlag, parseNumber, parsePercent } from "./script.js";

/** Checks every script, and runs tool calls one at a time so their steps never mix. */
export class VdjBridge {
  private queue: Promise<unknown> = Promise.resolve();

  constructor(
    private readonly adapter: VdjAdapter,
    private readonly confirmMs = 2000,
  ) {}

  get source(): VdjAdapter["source"] {
    return this.adapter.source;
  }

  exclusive<T>(work: () => Promise<T>): Promise<T> {
    const result = this.queue.then(work);
    this.queue = result.catch(() => undefined);
    return result;
  }

  async execute(script: string): Promise<boolean> {
    checkScript("execute", script);
    return this.adapter.execute(script);
  }

  async text(script: string): Promise<string> {
    checkScript("query", script);
    return this.adapter.query(script);
  }

  flag = async (script: string) => parseFlag(await this.text(script));
  number = async (script: string) => parseNumber(await this.text(script)) ?? null;
  percent = async (script: string) => parsePercent(await this.text(script)) ?? null;

  /** Read until `ok` accepts the value or time runs out. Returns the last value and whether it was accepted. */
  async settle<T>(read: () => Promise<T>, ok: (value: T) => boolean, ms = this.confirmMs): Promise<{ value: T; ok: boolean }> {
    const end = Date.now() + ms;
    for (;;) {
      const value = await read();
      if (ok(value)) return { value, ok: true };
      if (Date.now() >= end) return { value, ok: false };
      await new Promise((r) => setTimeout(r, 50));
    }
  }

  /** Run an action, then read the result back. Fails when VirtualDJ does not show the change. */
  async change<T>(script: string, read: () => Promise<T>, ok: (value: T) => boolean, ms?: number): Promise<T> {
    const accepted = await this.execute(script);
    const result = await this.settle(read, ok, ms);
    if (result.ok) return result.value;
    throw new ToolError("NOT_CONFIRMED", `VirtualDJ ${accepted ? "accepted" : "refused"} "${script}", but the change does not show. It reads: ${JSON.stringify(result.value)}`);
  }
}

/** True when a slider reads back within 1.5 percentage points: controllers and skins round. */
export const near = (target: number, tolerance = 1.5) => (value: number | null) => value !== null && Math.abs(value - target) <= tolerance;
