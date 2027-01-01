/**
 * Runs the built server against the real VirtualDJ. VirtualDJ must be running with the Network Control plugin on,
 * and both decks must be empty. It plays for a few seconds, then puts the mixer back and empties the decks.
 *   pnpm build
 *   TEST_MUSIC_DIR="C:/path/to/music" pnpm test:e2e      (needs two tracks; they are loaded, never changed)
 *   TEST_VOLUME=10 is the master volume in percent, TEST_QUERY="artist" picks the tracks.
 */
import { resolve } from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

const music = process.env.TEST_MUSIC_DIR;
if (!music) {
  console.error("Set TEST_MUSIC_DIR to a folder with at least two tracks.");
  process.exit(1);
}
const client = new Client({ name: "e2e", version: "0" });
await client.connect(new StdioClientTransport({
  command: process.execPath,
  args: [resolve(import.meta.dirname, "../../dist/index.js")],
  env: { ...process.env, VIRTUALDJ_ADAPTER: "auto", ALLOWED_PATHS: music, LOG_LEVEL: "error" },
}));

async function call(name, args = {}) {
  const result = await client.callTool({ name, arguments: args });
  const body = JSON.parse(result.content[0].text);
  if (!body.ok) throw new Error(`${name}: ${body.error.code} ${body.error.message}`);
  if (body.source === "mock") throw new Error(`${name}: answered by the mock, not by VirtualDJ`);
  return body.data;
}

let failed = 0;
async function step(name, args, check = () => true) {
  try {
    const data = await call(name, args);
    if (!check(data)) throw new Error(`unexpected result ${JSON.stringify(data)}`);
    console.log(`ok      ${name} ${JSON.stringify(args)}`);
    return data;
  } catch (err) {
    failed++;
    console.log(`FAILED  ${name} ${JSON.stringify(args)}\n        ${err.message}`);
    return undefined;
  }
}
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

try {
  const status = await call("virtualdj_status");
  console.log(JSON.stringify(status));
  if ((await call("get_decks")).decks.some((d) => d.loaded)) throw new Error("A deck holds a track. Empty the decks first, so this test cannot disturb a set.");
  const { tracks } = await call("find_tracks", { limit: 2, query: process.env.TEST_QUERY ?? "" });
  if (tracks.length < 2) throw new Error("TEST_MUSIC_DIR needs at least two tracks");
  const before = await call("get_mixer");
  let cue, original;
  try {
    await step("set_master_volume", { volume: Number(process.env.TEST_VOLUME ?? 10) });
    for (const [i, t] of tracks.entries()) await step("load_track", { deck: i + 1, path: t.path }, (d) => d.loaded && !d.playing && d.lengthSeconds > 0);
    await wait(3000); // let VirtualDJ analyze the BPM
    await step("seek", { deck: 1, seconds: 30 }, (d) => Math.abs(d.elapsedSeconds - 30) < 3);
    original = (await call("get_decks")).decks[0];
    const used = (await call("list_cues", { deck: 1 })).cues.map((c) => c.cue);
    const free = [8, 7, 6, 5, 4, 3, 2, 1].find((n) => !used.includes(n));
    if (free && (await step("set_cue", { deck: 1, cue: free }, (d) => Math.abs(d.seconds - 30) < 3))) cue = free;
    await step("list_cues", { deck: 1 }, (d) => d.cues.some((c) => c.cue === cue && Math.abs(c.seconds - 30) < 3));
    await step("play_deck", { deck: 1 }, (d) => d.playing);
    await step("set_tempo", { deck: 1, percent: 103 });
    await step("set_key", { deck: 1, semitones: 2, keyLock: true }, (d) => d.keyShift === 2);
    await step("play_deck", { deck: 2 }, (d) => d.playing);
    await step("sync_deck", { deck: 2 }, (d) => d.synced);
    await step("set_loop", { deck: 1, beats: 4 }, (d) => d.loopBeats === 4);
    await step("set_loop", { deck: 1, beats: 0 }, (d) => d.loopBeats === null);
    await step("set_deck_mixer", { deck: 1, volume: 60, low: 20, mid: 40, high: 70, filter: 40, headphones: true });
    await step("set_crossfader", { position: 20 });
    await step("set_crossfader", { position: 80, seconds: 1 });
    await wait(1500);
    await step("get_mixer", {}, (d) => Math.abs(d.crossfader - 80) < 3);
    await step("set_effect", { deck: 1, name: "Echo", slider: 1, amount: 50, on: true });
    await step("disable_effects", { deck: 1 });
    if (Number.parseInt(status.build, 10) > 7183) {
      await step("set_stem", { deck: 1, stem: "Vocal", action: "mute" });
      await step("set_stem", { deck: 1, stem: "Vocal", action: "mute", on: false });
    } else console.log("skipped set_stem: this VirtualDJ has no stems");
    if (cue) await step("goto_cue", { deck: 1, cue, confirm: true }, (d) => Math.abs(d.elapsedSeconds - 30) < 3);
    await step("search_library", { query: original.title, limit: 50 }, (d) => d.tracks.some((t) => t.path === tracks[0].path));
    await step("get_sampler", {});
    await step("get_automix", {});
    for (const deck of [1, 2]) await step("pause_deck", { deck, confirm: true }, (d) => !d.playing);
  } finally {
    if (cue) await step("delete_cue", { deck: 1, cue, confirm: true });
    if (original) await step("set_key", { deck: 1, semitones: 0, keyLock: original.keyLock });
    for (const d of before.decks.slice(0, 2)) await step("set_deck_mixer", { deck: d.deck, volume: d.volume, low: d.low, mid: d.mid, high: d.high, filter: d.filter, headphones: d.headphones });
    await step("set_crossfader", { position: before.crossfader });
    for (const deck of [1, 2]) await step("unload_deck", { deck, confirm: true }, (d) => !d.loaded);
    await step("set_master_volume", { volume: before.masterVolume });
  }
  console.log("Not covered: play_sample, stop_samples, set_automix, skip_automix_track, set_recording.");
} catch (err) {
  failed++;
  console.error(`FAILED  ${err.message}`);
} finally {
  await client.close();
}
process.exitCode = failed ? 1 : 0;
