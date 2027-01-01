import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { ToolError } from "../../utils/errors.js";
import { quote } from "../../virtualdj/script.js";
import { defineTool, DESTRUCTIVE, READ_ONLY, requireConfirm, WRITE, type ToolContext } from "./registry.js";

/** VirtualDJ 2021 ended at build 7183. */
const FIRST_2023_BUILD = 7184;

export function registerSessionTools(server: McpServer, ctx: ToolContext): void {
  const vdj = ctx.bridge;

  defineTool(server, ctx, {
    name: "search_library",
    title: "Search library",
    description: "Search VirtualDJ's own browser and read the first results with artist, title, BPM, key and path. BPM and key are null until VirtualDJ has analyzed the track. Replaces what the user sees in the browser.",
    input: { query: z.string().min(1).max(200), limit: z.number().int().min(1).max(50).default(20) },
    annotations: WRITE,
    handler: async ({ query, limit }) => {
      await vdj.execute('browser_window "songs"');
      if (!(await vdj.execute(`search ${quote(query)}`))) throw new ToolError("APP_ERROR", "VirtualDJ refused the search");
      // The list fills in the background: wait until its size stops changing.
      let count = -1;
      await vdj.settle(async () => {
        await new Promise((r) => setTimeout(r, 200));
        const now = (await vdj.number("file_count")) ?? 0;
        const steady = now === count;
        count = now;
        return steady;
      }, (steady) => steady, 5000);
      await vdj.execute('browser_scroll "top"');
      const field = (name: string) => vdj.text(`get_browsed_song "${name}"`);
      const tracks = [];
      for (let n = 0; n < Math.min(limit, count); n++) {
        if (n) await vdj.execute("browser_scroll +1");
        tracks.push({ artist: await field("artist"), title: await field("title"), bpm: (await field("bpm")) || null, key: (await field("key")) || null, path: await vdj.text("get_browsed_filepath") });
      }
      return { total: count, tracks };
    },
  });

  const readAutomix = async (upcoming: number) => {
    const next = [];
    const old = Number.parseInt(await vdj.text("get_build"), 10) < FIRST_2023_BUILD;
    for (let n = 1; n <= upcoming; n++) {
      const title = await vdj.text(`get_automix_song "title" ${n}`);
      if (!title) break;
      const artist = await vdj.text(`get_automix_song "artist" ${n}`);
      // VirtualDJ 2018 ignores the position and always gives the next track.
      if (old && n > 1) break;
      next.push({ artist, title });
    }
    // There it also counts the browser's tracks instead of the automix list.
    return { on: await vdj.flag("automix"), tracksInList: old ? null : await vdj.number('file_count "automix"'), next };
  };

  defineTool(server, ctx, {
    name: "get_automix",
    title: "Get automix",
    description: "See whether automix is running and which tracks come next. Before VirtualDJ 2023 this shows only one coming track, only while automix runs, and no list size (null).",
    input: { upcoming: z.number().int().min(1).max(20).default(5).describe("How many coming tracks to read") },
    annotations: READ_ONLY,
    handler: ({ upcoming }) => readAutomix(upcoming),
  });

  defineTool(server, ctx, {
    name: "set_automix",
    title: "Set automix",
    description: "Start or stop mixing the automix list automatically. Starting takes over the decks, so ask the user first. Does nothing while the list is empty: the user adds tracks to it in VirtualDJ.",
    input: { on: z.boolean(), confirm: z.boolean().default(false).describe("Must be true to start automix") },
    annotations: DESTRUCTIVE,
    handler: async ({ on, confirm }) => {
      if (on) requireConfirm(confirm, "Automix loads and mixes tracks on the decks by itself.");
      if ((await vdj.flag("automix")) !== on) await vdj.change(`automix ${on ? "on" : "off"}`, () => vdj.flag("automix"), (now) => now === on);
      return readAutomix(5);
    },
  });

  defineTool(server, ctx, {
    name: "skip_automix_track",
    title: "Skip automix track",
    description: "Mix to the next track of the automix list now. Automix must be running.",
    input: {},
    annotations: WRITE,
    handler: async () => {
      if (!(await vdj.flag("automix"))) throw new ToolError("NOT_FOUND", "Automix is not running. Use set_automix.");
      return { accepted: await vdj.execute("automix_skip"), ...(await readAutomix(5)) };
    },
  });

  defineTool(server, ctx, {
    name: "set_recording",
    title: "Set recording",
    description: "Start or stop recording the mix to the file set in VirtualDJ's Record settings. If no file is set there, VirtualDJ opens a save window for the user and this fails. Returns whether it records and for how long.",
    input: { on: z.boolean() },
    annotations: WRITE,
    handler: async ({ on }) => {
      if ((await vdj.flag("record")) !== on) await vdj.change(`record ${on ? "on" : "off"}`, () => vdj.flag("record"), (now) => now === on);
      return { recording: on, time: await vdj.text("get_record_time") };
    },
  });
}
