import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { deck, level } from "../../schemas/common.js";
import { ToolError } from "../../utils/errors.js";
import { near } from "../../virtualdj/bridge.js";
import { num, onDeck, percent, quote } from "../../virtualdj/script.js";
import { protectPlaying, readDeck, requireLoaded } from "../../virtualdj/state.js";
import { defineTool, DESTRUCTIVE, READ_ONLY, requireConfirm, WRITE, type ToolContext } from "./registry.js";

const cue = z.number().int().min(1).max(64).describe("Cue number");
const slot = z.number().int().min(1).max(3).default(1).describe("Effect slot");

export function registerPerformanceTools(server: McpServer, ctx: ToolContext): void {
  const vdj = ctx.bridge;

  defineTool(server, ctx, {
    name: "set_loop",
    title: "Set loop",
    description: "Loop a number of beats from the current position, or leave the loop.",
    input: { deck, beats: z.number().min(0).max(256).describe("Length, such as 4 or 0.5. 0 leaves the loop") },
    annotations: WRITE,
    handler: async ({ deck, beats }) => {
      await requireLoaded(vdj, deck);
      const read = async () => (await vdj.number(onDeck(deck, "get_active_loop"))) ?? 0;
      await vdj.change(onDeck(deck, beats ? `loop ${num(beats)}` : "loop_exit"), read, near(beats, 0.01));
      return readDeck(vdj, deck);
    },
  });

  defineTool(server, ctx, {
    name: "list_cues",
    title: "List cues",
    description: "List the cue points of the track on a deck, with their names and positions.",
    input: { deck, max: z.number().int().min(1).max(64).default(16).describe("Check cue numbers up to this one") },
    annotations: READ_ONLY,
    handler: async ({ deck, max }) => {
      await requireLoaded(vdj, deck);
      const cues = [];
      for (let n = 1; n <= max; n++) {
        if (!(await vdj.flag(onDeck(deck, `has_cue ${n}`)))) continue;
        const ms = await vdj.number(onDeck(deck, `cue_pos ${n} "mseconly"`));
        cues.push({ cue: n, name: await vdj.text(onDeck(deck, `cue_name ${n}`)), seconds: ms === null ? null : ms / 1000 });
      }
      return { deck, cues };
    },
  });

  defineTool(server, ctx, {
    name: "set_cue",
    title: "Set cue",
    description: "Store the deck's current position as a cue point. Replacing one needs confirm: true.",
    input: { deck, cue, confirm: z.boolean().default(false).describe("Must be true to replace a cue. Ask the user first") },
    annotations: DESTRUCTIVE,
    handler: async ({ deck, cue, confirm }) => {
      await requireLoaded(vdj, deck);
      if (await vdj.flag(onDeck(deck, `has_cue ${cue}`))) requireConfirm(confirm, `Cue ${cue} already exists and would be replaced.`);
      await vdj.change(onDeck(deck, `set_cue ${cue}`), () => vdj.flag(onDeck(deck, `has_cue ${cue}`)), (set) => set);
      const ms = await vdj.number(onDeck(deck, `cue_pos ${cue} "mseconly"`));
      return { deck, cue, seconds: ms === null ? null : ms / 1000 };
    },
  });

  defineTool(server, ctx, {
    name: "goto_cue",
    title: "Go to cue",
    description: "Jump to a cue point. Needs confirm: true while the deck is playing.",
    input: { deck, cue, confirm: z.boolean().default(false).describe("Must be true when the deck is playing. Ask the user first") },
    annotations: DESTRUCTIVE,
    handler: async ({ deck, cue, confirm }) => {
      await requireLoaded(vdj, deck);
      if (!(await vdj.flag(onDeck(deck, `has_cue ${cue}`)))) throw new ToolError("NOT_FOUND", `Deck ${deck} has no cue ${cue}. Use list_cues.`);
      await protectPlaying(vdj, deck, confirm, "Jumping changes the music the audience may be hearing.");
      const accepted = await vdj.execute(onDeck(deck, `goto_cue ${cue}`));
      return { accepted, ...(await readDeck(vdj, deck)) };
    },
  });

  defineTool(server, ctx, {
    name: "delete_cue",
    title: "Delete cue",
    description: "Delete a cue point from the track. This cannot be undone.",
    input: { deck, cue, confirm: z.boolean().default(false).describe("Must be true. Ask the user first") },
    annotations: DESTRUCTIVE,
    handler: async ({ deck, cue, confirm }) => {
      await requireLoaded(vdj, deck);
      if (!(await vdj.flag(onDeck(deck, `has_cue ${cue}`)))) throw new ToolError("NOT_FOUND", `Deck ${deck} has no cue ${cue}. Use list_cues.`);
      requireConfirm(confirm, `Cue ${cue} would be deleted from the track.`);
      await vdj.change(onDeck(deck, `delete_cue ${cue}`), () => vdj.flag(onDeck(deck, `has_cue ${cue}`)), (set) => !set);
      return { deck, cue, deleted: true };
    },
  });

  defineTool(server, ctx, {
    name: "set_effect",
    title: "Set effect",
    description: "Choose the effect in a deck's slot, turn it on or off, or move one of its sliders. Give at least one of name, on or slider.",
    input: {
      deck,
      slot,
      name: z.string().min(1).max(80).optional().describe("Effect name as VirtualDJ shows it, such as Echo, Flanger or Reverb"),
      on: z.boolean().optional(),
      slider: z.number().int().min(1).max(20).optional().describe("Slider number. Needs amount"),
      amount: level.optional().describe("Slider position in percent"),
    },
    annotations: WRITE,
    handler: async ({ deck, slot, name, on, slider, amount }) => {
      if ((slider === undefined) !== (amount === undefined)) throw new ToolError("VALIDATION_ERROR", "slider and amount go together");
      if (name === undefined && on === undefined && slider === undefined) throw new ToolError("VALIDATION_ERROR", "Give name, on or slider");
      const readName = () => vdj.text(onDeck(deck, `get_effect_name ${slot}`));
      const active = onDeck(deck, `effect_active ${slot}`);
      if (name !== undefined) await vdj.change(onDeck(deck, `effect_select ${slot} ${quote(name)}`), readName, (now) => now.toLowerCase() === name.toLowerCase());
      if (slider !== undefined) {
        const script = onDeck(deck, `effect_slider ${slot} ${slider}`);
        await vdj.change(`${script} ${percent(amount!)}`, () => vdj.percent(script), near(amount!));
      }
      if (on !== undefined) await vdj.change(`${active} ${on ? "on" : "off"}`, () => vdj.flag(active), (now) => now === on);
      const result = { deck, slot, name: await readName(), on: await vdj.flag(active) };
      if (slider === undefined) return result;
      return { ...result, slider: { number: slider, name: await vdj.text(onDeck(deck, `get_effect_slider_name ${slot} ${slider}`)), amount } };
    },
  });

  defineTool(server, ctx, {
    name: "disable_effects",
    title: "Disable effects",
    description: "Turn off every effect on a deck.",
    input: { deck },
    annotations: WRITE,
    handler: async ({ deck }) => {
      const read = async () => {
        for (const n of [1, 2, 3]) if (await vdj.flag(onDeck(deck, `effect_active ${n}`))) return true;
        return false;
      };
      await vdj.change(onDeck(deck, "effect_disable_all"), read, (active) => !active);
      return { deck, effectsOn: false };
    },
  });

  defineTool(server, ctx, {
    name: "get_sampler",
    title: "Get sampler",
    description: "See the current sampler bank and which of its slots hold a sample.",
    input: {},
    annotations: READ_ONLY,
    handler: async () => {
      const count = Math.min(64, (await vdj.number("get_sampler_count")) ?? 0);
      const loadedSlots = [];
      for (let n = 1; n <= count; n++) if (await vdj.flag(`sampler_loaded ${n}`)) loadedSlots.push(n);
      return { bank: await vdj.text("get_sampler_bank"), slots: count, loadedSlots };
    },
  });

  defineTool(server, ctx, {
    name: "play_sample",
    title: "Play sample",
    description: "Play a sample from the current sampler bank. The audience hears it at once.",
    input: { slot: z.number().int().min(1).max(64).describe("Slot from get_sampler") },
    annotations: WRITE,
    handler: async ({ slot }) => {
      if (!(await vdj.flag(`sampler_loaded ${slot}`))) throw new ToolError("NOT_FOUND", `Sampler slot ${slot} is empty. Use get_sampler.`);
      return { slot, accepted: await vdj.execute(`sampler_play ${slot}`) };
    },
  });

  defineTool(server, ctx, {
    name: "stop_samples",
    title: "Stop samples",
    description: "Stop one sample, or all of them.",
    input: { slot: z.number().int().min(1).max(64).optional().describe("Leave out to stop every sample") },
    annotations: WRITE,
    handler: async ({ slot }) => ({ slot: slot ?? "all", accepted: await vdj.execute(`sampler_stop ${slot ?? "all"}`) }),
  });
}
