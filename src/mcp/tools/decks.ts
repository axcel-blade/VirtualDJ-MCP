import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { confirm, deck } from "../../schemas/common.js";
import { ToolError } from "../../utils/errors.js";
import { findTracks, TRACK_TYPES } from "../../utils/tracks.js";
import { near } from "../../virtualdj/bridge.js";
import { num, onDeck, percent, quote, signed } from "../../virtualdj/script.js";
import { deckCount, protectPlaying, readDeck, requireLoaded } from "../../virtualdj/state.js";
import { defineTool, DESTRUCTIVE, READ_ONLY, WRITE, type ToolContext } from "./registry.js";

/** Windows paths ignore case and mix slashes; macOS may store accents in another form. */
const samePath = (a: string, b: string) => {
  const norm = (p: string) => p.normalize("NFC").replaceAll("\\", "/").toLowerCase();
  return norm(a) === norm(b);
};

export function registerDeckTools(server: McpServer, ctx: ToolContext): void {
  const vdj = ctx.bridge;

  defineTool(server, ctx, {
    name: "virtualdj_status",
    title: "VirtualDJ status",
    description: "Check the connection to VirtualDJ. Returns its version, build, license, number of decks and the music folders this server may use.",
    input: {},
    annotations: READ_ONLY,
    handler: async () => {
      const version = await vdj.text("get_version");
      if (!/^\D{0,20}\d/.test(version)) throw new ToolError("NOT_VIRTUALDJ", `The answer does not look like a VirtualDJ version: ${JSON.stringify(version.slice(0, 80))}. Check VIRTUALDJ_URL.`);
      return { version, build: await vdj.text("get_build"), license: (await vdj.text("get_license")) || null, decks: await deckCount(vdj), musicFolders: ctx.paths.allowedRoots };
    },
  });

  defineTool(server, ctx, {
    name: "get_decks",
    title: "Get decks",
    description: "See what every deck holds and is doing: track, playing, audible, position, BPM, key, sync, loop and volume.",
    input: {},
    annotations: READ_ONLY,
    handler: async () => {
      const decks = [];
      for (let n = 1, count = await deckCount(vdj); n <= count; n++) decks.push(await readDeck(vdj, n));
      return { decks };
    },
  });

  defineTool(server, ctx, {
    name: "find_tracks",
    title: "Find tracks",
    description: "Find audio and video files in the allowed music folders by words in their folder or file name. Does not touch VirtualDJ.",
    input: {
      query: z.string().max(200).default("").describe("Words that must all appear, in any order. Empty lists everything"),
      folder: z.string().max(1000).optional().describe("Search only this folder. Default: every allowed folder"),
      limit: z.number().int().min(1).max(200).default(50),
    },
    annotations: READ_ONLY,
    handler: async ({ query, folder, limit }) => {
      const folders = folder ? [ctx.paths.resolve(folder, { mustExist: true })] : ctx.paths.allowedRoots.map((r) => ctx.paths.resolve(r, { mustExist: true }));
      const tracks: { path: string; name: string }[] = [];
      let total = 0;
      for (const dir of folders) {
        const found = findTracks(dir, query, limit - tracks.length);
        tracks.push(...found.tracks);
        total += found.total;
      }
      return { total, tracks };
    },
  });

  defineTool(server, ctx, {
    name: "load_track",
    title: "Load track",
    description: "Load a file onto a deck. It does not start playing. Refuses to replace a playing track without confirm: true.",
    input: { deck, path: z.string().min(1).max(1000).describe("File in an allowed music folder, such as a path from find_tracks"), confirm },
    annotations: DESTRUCTIVE,
    handler: async ({ deck, path, confirm }) => {
      const file = ctx.paths.resolve(path, { extensions: TRACK_TYPES, mustExist: true });
      const script = onDeck(deck, `load ${quote(file)}`);
      await protectPlaying(vdj, deck, confirm, "Loading another track replaces it.");
      // Large files and network drives take a while to open.
      await vdj.change(script, () => vdj.text(onDeck(deck, "get_filepath")), (loaded) => samePath(loaded, file), 10_000);
      // VirtualDJ first reports a short, provisional length. Wait until it stays the same.
      let last: number | null = null;
      await vdj.settle(async () => {
        await new Promise((r) => setTimeout(r, 500));
        const now = await vdj.number(onDeck(deck, "get_songlength"));
        const steady = Boolean(now) && now === last;
        last = now;
        return steady;
      }, (steady) => steady, 8000);
      return readDeck(vdj, deck);
    },
  });

  defineTool(server, ctx, {
    name: "unload_deck",
    title: "Unload deck",
    description: "Take the track off a deck. Refuses while it is playing without confirm: true.",
    input: { deck, confirm },
    annotations: DESTRUCTIVE,
    handler: async ({ deck, confirm }) => {
      await protectPlaying(vdj, deck, confirm, "Unloading stops it.");
      // VirtualDJ 2018 accepts unloading a playing deck but leaves the track on it.
      if (await vdj.flag(onDeck(deck, "play"))) await vdj.change(onDeck(deck, "pause"), () => vdj.flag(onDeck(deck, "play")), (playing) => !playing);
      await vdj.change(onDeck(deck, "unload"), () => vdj.flag(onDeck(deck, "loaded")), (loaded) => !loaded);
      return readDeck(vdj, deck);
    },
  });

  defineTool(server, ctx, {
    name: "play_deck",
    title: "Play deck",
    description: "Start a deck. It is heard only if its volume and the crossfader let it through: check audible in the result.",
    input: { deck },
    annotations: WRITE,
    handler: async ({ deck }) => {
      await requireLoaded(vdj, deck);
      await vdj.change(onDeck(deck, "play"), () => vdj.flag(onDeck(deck, "play")), (playing) => playing);
      return readDeck(vdj, deck);
    },
  });

  defineTool(server, ctx, {
    name: "pause_deck",
    title: "Pause deck",
    description: "Pause a deck at its current position. Needs confirm: true while it is playing, because the music stops.",
    input: { deck, confirm },
    annotations: DESTRUCTIVE,
    handler: async ({ deck, confirm }) => {
      await requireLoaded(vdj, deck);
      await protectPlaying(vdj, deck, confirm, "Pausing stops the music on it.");
      await vdj.change(onDeck(deck, "pause"), () => vdj.flag(onDeck(deck, "play")), (playing) => !playing);
      return readDeck(vdj, deck);
    },
  });

  defineTool(server, ctx, {
    name: "seek",
    title: "Seek",
    description: "Move a deck to a position, or jump by beats. Give exactly one of seconds, percent or beats. Needs confirm: true while the deck is playing.",
    input: {
      deck,
      seconds: z.number().min(0).max(86400).optional().describe("Position from the start of the track"),
      percent: z.number().min(0).max(100).optional().describe("Position as a share of the track"),
      beats: z.number().min(-512).max(512).optional().describe("Jump this many beats forward, or backward when negative"),
      confirm,
    },
    annotations: DESTRUCTIVE,
    handler: async ({ deck, seconds, percent: share, beats, confirm }) => {
      if ([seconds, share, beats].filter((v) => v !== undefined).length !== 1) throw new ToolError("VALIDATION_ERROR", "Give exactly one of seconds, percent or beats");
      await requireLoaded(vdj, deck);
      const length = await vdj.number(onDeck(deck, "get_songlength"));
      if (seconds !== undefined && (!length || seconds > length)) throw new ToolError("VALIDATION_ERROR", `The track is ${length ?? "an unknown number of"} seconds long`);
      await protectPlaying(vdj, deck, confirm, "Seeking jumps in the music the audience may be hearing.");
      if (beats !== undefined) {
        const before = (await readDeck(vdj, deck)).elapsedSeconds;
        const accepted = await vdj.execute(onDeck(deck, `goto ${signed(beats)}`));
        return { accepted, secondsBefore: before, ...(await readDeck(vdj, deck)) };
      }
      const target = share ?? (seconds! / length!) * 100;
      const script = onDeck(deck, `goto ${percent(target)}`);
      if (!length) return { accepted: await vdj.execute(script), ...(await readDeck(vdj, deck)) };
      const read = async () => (await vdj.number(onDeck(deck, 'get_time "elapsed" "absolute"')) ?? NaN) / 1000;
      // A playing deck moves on while it is read, so allow a few seconds.
      await vdj.change(script, read, (at) => Math.abs(at - (target / 100) * length) <= 3);
      return readDeck(vdj, deck);
    },
  });

  defineTool(server, ctx, {
    name: "set_tempo",
    title: "Set tempo",
    description: "Change a deck's speed. Give exactly one of bpm or percent. The pitch follows unless key_lock is on.",
    input: {
      deck,
      bpm: z.number().min(20).max(400).optional().describe("Target beats per minute"),
      percent: z.number().min(50).max(150).optional().describe("Speed. 100 is the original, 103 is 3% faster"),
    },
    annotations: WRITE,
    handler: async ({ deck, bpm, percent: speed }) => {
      if ((bpm === undefined) === (speed === undefined)) throw new ToolError("VALIDATION_ERROR", "Give exactly one of bpm or percent");
      await requireLoaded(vdj, deck);
      if (bpm !== undefined) await vdj.change(onDeck(deck, `pitch ${num(bpm)} bpm`), () => vdj.number(onDeck(deck, "get_bpm")), near(bpm, 0.5));
      else await vdj.change(onDeck(deck, `pitch ${percent(speed!)}`), () => vdj.percent(onDeck(deck, "get_pitch_value")), near(speed!, 0.2));
      return readDeck(vdj, deck);
    },
  });

  defineTool(server, ctx, {
    name: "sync_deck",
    title: "Sync deck",
    description: "Match a deck's tempo and beats to the other deck. Check synced in the result: VirtualDJ cannot sync every pair of tracks.",
    input: { deck },
    annotations: WRITE,
    handler: async ({ deck }) => {
      await requireLoaded(vdj, deck);
      const accepted = await vdj.execute(onDeck(deck, "sync"));
      await vdj.settle(() => vdj.flag(onDeck(deck, "is_sync")), (synced) => synced);
      return { accepted, ...(await readDeck(vdj, deck)) };
    },
  });

  defineTool(server, ctx, {
    name: "set_key",
    title: "Set key",
    description: "Shift a deck's key without changing its speed, make it compatible with the other deck, or turn key lock on or off. Give at least one input besides deck.",
    input: {
      deck,
      semitones: z.number().int().min(-12).max(12).optional().describe("Shift from the original key. 0 restores it"),
      matchOtherDeck: z.literal(true).optional().describe("Use the smallest shift that fits the other deck's key"),
      keyLock: z.boolean().optional().describe("Keep the key when the tempo changes"),
    },
    annotations: WRITE,
    handler: async ({ deck, semitones, matchOtherDeck, keyLock }) => {
      if (semitones !== undefined && matchOtherDeck) throw new ToolError("VALIDATION_ERROR", "Give semitones or matchOtherDeck, not both");
      if (semitones === undefined && !matchOtherDeck && keyLock === undefined) throw new ToolError("VALIDATION_ERROR", "Give semitones, matchOtherDeck or keyLock");
      await requireLoaded(vdj, deck);
      if (keyLock !== undefined) await vdj.change(onDeck(deck, `key_lock ${keyLock ? "on" : "off"}`), () => vdj.flag(onDeck(deck, "key_lock")), (on) => on === keyLock);
      const readShift = () => vdj.number(onDeck(deck, "get_key_modifier"));
      if (semitones !== undefined) {
        const move = semitones - Math.round((await readShift()) ?? 0);
        if (move) await vdj.change(onDeck(deck, `key_move ${signed(move)}`), readShift, near(semitones, 0.1));
      }
      const accepted = matchOtherDeck ? await vdj.execute(onDeck(deck, "match_key")) : undefined;
      return { ...(accepted === undefined ? {} : { accepted }), ...(await readDeck(vdj, deck)) };
    },
  });
}
