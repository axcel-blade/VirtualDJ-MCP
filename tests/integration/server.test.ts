import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import type { Server } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { call, connect } from "../helpers/client.js";
import { startPlugin } from "../helpers/plugin.js";

// Every test runs twice: straight to the simulated VirtualDJ, and over the plugin's HTTP interface.
describe.each(["mock", "virtualdj"])("server (%s)", (source) => {
  let client: Client;
  let plugin: Server | undefined;
  let scripts: string[] = [];
  let dir: string;
  let one: string;
  let two: string;
  const ok = async (name: string, args: Record<string, unknown> = {}) => {
    const body = await call(client, name, args);
    expect(body, name).toMatchObject({ ok: true, source });
    return body.data;
  };
  const code = async (name: string, args: Record<string, unknown> = {}) => (await call(client, name, args)).error?.code;

  beforeEach(async () => {
    dir = join(mkdtempSync(join(tmpdir(), "virtualdj-mcp-")), "Müller's music & more");
    mkdirSync(dir);
    [one, two] = [join(dir, "One 100%.mp3"), join(dir, "Zwölf.flac")];
    for (const f of [one, two, join(dir, "notes.txt")]) writeFileSync(f, "");
    const env: Record<string, string> = { ALLOWED_PATHS: dir };
    if (source === "virtualdj") {
      const started = await startPlugin("password");
      ({ server: plugin, scripts } = started);
      Object.assign(env, { VIRTUALDJ_ADAPTER: "auto", VIRTUALDJ_URL: started.url, VIRTUALDJ_PASSWORD: "password" });
    }
    client = await connect(env);
  });
  afterEach(async () => {
    await client.close();
    plugin?.closeAllConnections();
    plugin?.close();
    plugin = undefined;
    rmSync(join(dir, ".."), { recursive: true, force: true });
  });

  it("describes and annotates every tool", async () => {
    const { tools } = await client.listTools();
    expect(tools.length).toBeGreaterThan(25);
    for (const tool of tools) {
      expect(tool.description, tool.name).toBeTruthy();
      expect(tool.annotations?.readOnlyHint, tool.name).toBeTypeOf("boolean");
    }
  });

  it("finds, loads, plays and unloads a track", async () => {
    expect(await ok("virtualdj_status")).toMatchObject({ decks: 2, musicFolders: [dir] });
    expect((await ok("find_tracks", { query: "zwolf" })).tracks).toEqual([{ path: two, name: "Zwölf" }]);
    expect(await ok("load_track", { deck: 1, path: one })).toMatchObject({ loaded: true, title: "One 100%", playing: false });
    expect(await ok("play_deck", { deck: 1 })).toMatchObject({ playing: true, audible: true });
    expect((await ok("get_decks")).decks).toMatchObject([{ deck: 1, playing: true }, { deck: 2, loaded: false }]);
    for (const [tool, args] of [["load_track", { path: two }], ["unload_deck", {}], ["pause_deck", {}], ["seek", { beats: 4 }]] as const) {
      expect(await code(tool, { deck: 1, ...args }), tool).toBe("CONFIRMATION_REQUIRED");
    }
    expect(await ok("load_track", { deck: 1, path: two, confirm: true })).toMatchObject({ path: two });
    expect(await ok("unload_deck", { deck: 1 })).toEqual({ deck: 1, loaded: false });
    expect(await code("play_deck", { deck: 1 })).toBe("NOT_FOUND");
    if (source === "virtualdj") expect(scripts).toContain(`deck 1 load "${one}"`);
  });

  it("loads only music from the allowed folders", async () => {
    expect(await code("load_track", { deck: 1, path: join(dir, "..", "x.mp3") })).toBe("PATH_NOT_ALLOWED");
    expect(await code("load_track", { deck: 1, path: "notes.txt" })).toBe("VALIDATION_ERROR");
    expect(await code("load_track", { deck: 1, path: "no.mp3" })).toBe("FILE_NOT_FOUND");
    expect(await code("find_tracks", { folder: join(dir, "..") })).toBe("PATH_NOT_ALLOWED");
  });

  it("seeks, changes tempo and key, and syncs", async () => {
    await ok("load_track", { deck: 1, path: one });
    await ok("load_track", { deck: 2, path: two });
    expect(await ok("seek", { deck: 1, seconds: 50 })).toMatchObject({ elapsedSeconds: 50 });
    expect(await ok("seek", { deck: 1, percent: 50 })).toMatchObject({ elapsedSeconds: 100 });
    expect(await ok("seek", { deck: 1, beats: -4 })).toMatchObject({ secondsBefore: 100, elapsedSeconds: 98 });
    expect(await code("seek", { deck: 1, seconds: 5000 })).toBe("VALIDATION_ERROR");
    expect(await code("seek", { deck: 1, seconds: 5, beats: 1 })).toBe("VALIDATION_ERROR");
    expect(await ok("set_tempo", { deck: 1, bpm: 126 })).toMatchObject({ bpm: 126, originalBpm: 120, tempoPercent: 105 });
    expect(await ok("sync_deck", { deck: 2 })).toMatchObject({ accepted: true, synced: true, bpm: 126 });
    expect(await ok("set_tempo", { deck: 2, percent: 97.5 })).toMatchObject({ tempoPercent: 97.5, synced: false });
    expect(await code("set_tempo", { deck: 1 })).toBe("VALIDATION_ERROR");
    expect(await ok("set_key", { deck: 1, semitones: 3, keyLock: true })).toMatchObject({ keyShift: 3, keyLock: true });
    expect(await ok("set_key", { deck: 1, semitones: -2 })).toMatchObject({ keyShift: -2 });
    expect(await ok("set_key", { deck: 1, matchOtherDeck: true })).toMatchObject({ accepted: true, keyShift: 0 });
    expect(await code("set_key", { deck: 1 })).toBe("VALIDATION_ERROR");
  });

  it("works the mixer", async () => {
    const mixer = await ok("set_deck_mixer", { deck: 2, volume: 70, low: 0, filter: 30, headphones: true });
    expect(mixer.decks[1]).toEqual({ deck: 2, volume: 70, low: 0, mid: 50, high: 50, filter: 30, headphones: true });
    expect(await code("set_deck_mixer", { deck: 2 })).toBe("VALIDATION_ERROR");
    expect(await ok("set_crossfader", { position: 0 })).toEqual({ crossfader: 0, gliding: false });
    expect(await ok("set_crossfader", { position: 100, seconds: 2.5 })).toMatchObject({ gliding: true, target: 100 });
    expect(await ok("set_master_volume", { volume: 60 })).toEqual({ masterVolume: 60 });
    expect(await ok("get_mixer")).toMatchObject({ crossfader: 100, masterVolume: 60 });
    expect(await code("set_stem", { deck: 1, stem: "Vocal", action: "mute" })).toBe("NOT_FOUND");
    await ok("load_track", { deck: 1, path: one });
    expect(await ok("set_stem", { deck: 1, stem: "Vocal", action: "mute" })).toMatchObject({ on: true });
    expect(await ok("set_stem", { deck: 1, stem: "Vocal", action: "mute", on: false })).toMatchObject({ on: false });
  });

  it("sets loops, cues and effects", async () => {
    await ok("load_track", { deck: 1, path: one });
    expect(await ok("set_loop", { deck: 1, beats: 0.5 })).toMatchObject({ loopBeats: 0.5 });
    expect(await ok("set_loop", { deck: 1, beats: 0 })).toMatchObject({ loopBeats: null });
    await ok("seek", { deck: 1, seconds: 30 });
    expect(await ok("set_cue", { deck: 1, cue: 2 })).toEqual({ deck: 1, cue: 2, seconds: 30 });
    expect(await code("set_cue", { deck: 1, cue: 2 })).toBe("CONFIRMATION_REQUIRED");
    await ok("seek", { deck: 1, seconds: 0 });
    expect(await ok("goto_cue", { deck: 1, cue: 2 })).toMatchObject({ elapsedSeconds: 30 });
    expect((await ok("list_cues", { deck: 1 })).cues).toEqual([{ cue: 2, name: "Cue 2", seconds: 30 }]);
    expect(await code("delete_cue", { deck: 1, cue: 2 })).toBe("CONFIRMATION_REQUIRED");
    await ok("delete_cue", { deck: 1, cue: 2, confirm: true });
    expect(await code("goto_cue", { deck: 1, cue: 2 })).toBe("NOT_FOUND");
    expect(await ok("set_effect", { deck: 1, name: "Echo", on: true, slider: 1, amount: 40 })).toMatchObject({ name: "Echo", on: true, slider: { amount: 40 } });
    expect(await code("set_effect", { deck: 1, slider: 1 })).toBe("VALIDATION_ERROR");
    expect(await ok("disable_effects", { deck: 1 })).toEqual({ deck: 1, effectsOn: false });
    expect(await ok("set_effect", { deck: 1, on: false })).toMatchObject({ name: "Echo", on: false });
  });

  it("searches the library, and runs samples, automix and recording", async () => {
    expect(await ok("search_library", { query: "mock artist" })).toMatchObject({ total: 2, tracks: [{ title: "First Light" }, { title: "Second Wind" }] });
    expect(await ok("search_library", { query: "nothing" })).toEqual({ total: 0, tracks: [] });
    expect(await ok("get_sampler")).toEqual({ bank: "Mock bank", slots: 4, loadedSlots: [1] });
    expect(await ok("play_sample", { slot: 1 })).toEqual({ slot: 1, accepted: true });
    expect(await code("play_sample", { slot: 2 })).toBe("NOT_FOUND");
    expect(await ok("stop_samples")).toEqual({ slot: "all", accepted: true });
    expect(await code("skip_automix_track")).toBe("NOT_FOUND");
    expect(await code("set_automix", { on: true })).toBe("CONFIRMATION_REQUIRED");
    expect(await ok("set_automix", { on: true, confirm: true })).toMatchObject({ on: true, next: [{ title: "First Light" }, {}, {}] });
    expect((await ok("skip_automix_track")).next[0].title).toBe("Second Wind");
    expect((await ok("get_automix", { upcoming: 1 })).next).toHaveLength(1);
    expect(await ok("set_automix", { on: false })).toMatchObject({ on: false });
    expect(await ok("set_recording", { on: true })).toMatchObject({ recording: true });
    expect(await ok("set_recording", { on: false })).toMatchObject({ recording: false });
  });

  it("serves resources and prompts", async () => {
    const { contents } = await client.readResource({ uri: "virtualdj://decks" });
    expect(JSON.parse((contents[0] as { text: string }).text)).toMatchObject({ source, decks: [{ deck: 1, loaded: false }, { deck: 2 }] });
    const { messages } = await client.getPrompt({ name: "prepare_mix", arguments: { request: "something slower" } });
    expect(JSON.stringify(messages)).toContain("something slower");
  });
});

it("handles the differences of VirtualDJ 2018", async () => {
  const dir = mkdtempSync(join(tmpdir(), "virtualdj-mcp-"));
  const track = join(dir, "One.mp3");
  writeFileSync(track, "");
  const plugin = await startPlugin("password", "4514");
  const client = await connect({ ALLOWED_PATHS: dir, VIRTUALDJ_ADAPTER: "auto", VIRTUALDJ_URL: plugin.url, VIRTUALDJ_PASSWORD: "password" });
  try {
    await call(client, "load_track", { deck: 1, path: track });
    await call(client, "play_deck", { deck: 1 });
    expect((await call(client, "unload_deck", { deck: 1, confirm: true })).data).toEqual({ deck: 1, loaded: false });
    const { data } = await call(client, "set_automix", { on: true, confirm: true });
    expect(data).toMatchObject({ on: true, tracksInList: null });
    expect(data.next).toHaveLength(1);
  } finally {
    await client.close();
    plugin.server.closeAllConnections();
    plugin.server.close();
    rmSync(dir, { recursive: true, force: true });
  }
});
