import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { deck, level } from "../../schemas/common.js";
import { ToolError } from "../../utils/errors.js";
import { near } from "../../virtualdj/bridge.js";
import { onDeck, percent, quote } from "../../virtualdj/script.js";
import { deckCount, requireLoaded } from "../../virtualdj/state.js";
import { defineTool, READ_ONLY, WRITE, type ToolContext } from "./registry.js";

const STEMS = ["Vocal", "Instru", "Bass", "Kick", "HiHat", "Melody", "Rhythm", "MeloRhythm"] as const;

export function registerMixerTools(server: McpServer, ctx: ToolContext): void {
  const vdj = ctx.bridge;
  const slide = (script: string, value: number) => vdj.change(`${script} ${percent(value)}`, () => vdj.percent(script), near(value));

  const readMixer = async () => {
    const decks = [];
    for (let n = 1, count = await deckCount(vdj); n <= count; n++) {
      const read = (verb: string) => vdj.percent(onDeck(n, verb));
      decks.push({
        deck: n, volume: await read("level"), low: await read("eq_low"), mid: await read("eq_mid"), high: await read("eq_high"),
        filter: await read("filter"), headphones: await vdj.flag(onDeck(n, "pfl")),
      });
    }
    return { crossfader: await vdj.percent("crossfader"), masterVolume: await vdj.percent("master_volume"), decks };
  };

  defineTool(server, ctx, {
    name: "get_mixer",
    title: "Get mixer",
    description: "Read the crossfader, master volume, and each deck's volume, equalizer, filter and headphone cue. Sliders are in percent.",
    input: {},
    annotations: READ_ONLY,
    handler: readMixer,
  });

  defineTool(server, ctx, {
    name: "set_deck_mixer",
    title: "Set deck mixer",
    description: "Set a deck's volume, equalizer, filter or headphone cue. Only the inputs you give change.",
    input: {
      deck,
      volume: level.optional().describe("Percent"),
      low: level.optional().describe("Percent. 50 is neutral"),
      mid: level.optional().describe("Percent. 50 is neutral"),
      high: level.optional().describe("Percent. 50 is neutral"),
      filter: level.optional().describe("Percent. 50 is off"),
      headphones: z.boolean().optional().describe("Send the deck to the headphones"),
    },
    annotations: WRITE,
    handler: async ({ deck, headphones, ...sliders }) => {
      const verbs = { volume: "level", low: "eq_low", mid: "eq_mid", high: "eq_high", filter: "filter" } as const;
      const given = (Object.keys(verbs) as (keyof typeof verbs)[]).filter((k) => sliders[k] !== undefined);
      if (!given.length && headphones === undefined) throw new ToolError("VALIDATION_ERROR", "Give at least one setting to change");
      for (const key of given) await slide(onDeck(deck, verbs[key]), sliders[key]!);
      if (headphones !== undefined) await vdj.change(onDeck(deck, `pfl ${headphones ? "on" : "off"}`), () => vdj.flag(onDeck(deck, "pfl")), (on) => on === headphones);
      return readMixer();
    },
  });

  defineTool(server, ctx, {
    name: "set_crossfader",
    title: "Set crossfader",
    description: "Move the crossfader at once, or glide there over some seconds. 0 is fully left (deck 1), 100 fully right (deck 2).",
    input: { position: level.describe("Percent"), seconds: z.number().min(0).max(60).default(0).describe("Length of the glide. 0 moves at once") },
    annotations: WRITE,
    handler: async ({ position, seconds }) => {
      if (!seconds) return { crossfader: await slide("crossfader", position), gliding: false };
      const accepted = await vdj.execute(`auto_crossfade ${Math.round(seconds * 1000)}ms ${percent(position)}`);
      return { accepted, gliding: true, target: position, crossfader: await vdj.percent("crossfader"), note: `The glide takes ${seconds} s. Read get_mixer afterwards.` };
    },
  });

  defineTool(server, ctx, {
    name: "set_master_volume",
    title: "Set master volume",
    description: "Set the volume of everything VirtualDJ plays. Ask the user before making it louder.",
    input: { volume: level.describe("Percent") },
    annotations: WRITE,
    handler: async ({ volume }) => ({ masterVolume: await slide("master_volume", volume) }),
  });

  defineTool(server, ctx, {
    name: "set_stem",
    title: "Set stem",
    description: "Mute or isolate the vocals, instruments, bass, kick or hi-hat of a track. Separating a track for the first time takes a while.",
    input: {
      deck,
      stem: z.enum(STEMS).describe("Melody is Instru and Bass. Rhythm is HiHat and Kick. MeloRhythm is everything but vocals"),
      action: z.enum(["mute", "isolate"]).describe("mute removes the stem, isolate keeps only it"),
      on: z.boolean().default(true).describe("false brings the other sound back"),
    },
    annotations: WRITE,
    handler: async ({ deck, stem, action, on }) => {
      await requireLoaded(vdj, deck);
      if (!(await vdj.flag(onDeck(deck, "has_stems")))) throw new ToolError("NOT_FOUND", `VirtualDJ has no stems for the track on deck ${deck}. Separating can take a while, and VirtualDJ before 2021 has no stems`);
      const script = onDeck(deck, `${action === "mute" ? "mute_stem" : "only_stem"} ${quote(stem)}`);
      const active = await vdj.change(`${script} ${on ? "on" : "off"}`, () => vdj.flag(script), (now) => now === on);
      return { deck, stem, action, on: active };
    },
  });
}
