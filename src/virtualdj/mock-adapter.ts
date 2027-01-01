import { basename, extname } from "node:path";
import type { VdjAdapter } from "./adapter.js";

interface Deck {
  path: string;
  title: string;
  artist: string;
  playing: boolean;
  position: number;
  speed: number;
  key: number;
  loop: number;
  cues: Map<number, number>;
  values: Map<string, number>;
  flags: Map<string, boolean>;
  effects: Map<number, { name: string; on: boolean }>;
}

const LENGTH = 200;
const BPM = 120;
const LIBRARY = [
  { artist: "Mock Artist", title: "First Light", bpm: "120.00", key: "Am", filepath: "C:\\Music\\First Light.mp3" },
  { artist: "Mock Artist", title: "Second Wind", bpm: "124.00", key: "Em", filepath: "C:\\Music\\Second Wind.mp3" },
  { artist: "Other Artist", title: "Third Rail", bpm: "128.00", key: "Dm", filepath: "C:\\Music\\Third Rail.mp3" },
];
const SLIDERS: Record<string, number> = { level: 100, eq_low: 50, eq_mid: 50, eq_high: 50, filter: 50 };
const FLAGS = new Set(["pfl", "key_lock"]);

const emptyDeck = (): Deck => ({
  path: "", title: "", artist: "", playing: false, position: 0, speed: 100, key: 0, loop: 0,
  cues: new Map(), values: new Map(Object.entries(SLIDERS)), flags: new Map(), effects: new Map(),
});

/**
 * In-memory stand-in for VirtualDJ, for automated tests. It follows the documented meaning of the verbs, which is
 * no proof that the real VirtualDJ behaves the same. Every track is 200 seconds long at 120 BPM, and time stands still.
 */
export class MockAdapter implements VdjAdapter {
  readonly source = "mock";
  private readonly decks = [emptyDeck(), emptyDeck()];
  private readonly master = new Map([["crossfader", 50], ["master_volume", 80]]);
  private readonly flags = new Map<string, boolean>();
  private results = LIBRARY;
  private row = 0;
  private automixAt = 0;

  /** With the build of VirtualDJ 2018, "4514", it copies that version's differences. */
  constructor(private readonly build = "9000") {}

  async execute(script: string): Promise<boolean> {
    const { deck, verb, args } = this.parse(script);
    const [a = "", b = "", c = ""] = args;
    const on = (text: string) => text !== "off";
    if (this.master.has(verb)) return Boolean(this.master.set(verb, parseFloat(a)));
    if (verb === "automix" || verb === "record") return Boolean(this.flags.set(verb, on(a)));
    if (verb === "browser_window" || verb === "sampler_stop") return true;
    if (verb === "sampler_play") return a === "1";
    if (verb === "auto_crossfade") return Boolean(this.master.set("crossfader", parseFloat(b)));
    if (verb === "automix_skip") return Boolean(++this.automixAt);
    if (verb === "browser_scroll") return (this.row = a === "top" ? 0 : this.row + Number(a)) < this.results.length;
    if (verb === "search") {
      this.results = LIBRARY.filter((t) => `${t.artist} ${t.title}`.toLowerCase().includes(a.toLowerCase()));
      return true;
    }
    if (!deck) return false;
    if (verb in SLIDERS) return Boolean(deck.values.set(verb, parseFloat(a)));
    if (FLAGS.has(verb)) return Boolean(deck.flags.set(verb, on(a)));
    const effect = deck.effects.get(Number(a)) ?? { name: "", on: false };
    switch (verb) {
      case "load":
        Object.assign(deck, emptyDeck(), { path: a, title: basename(a, extname(a)), artist: "Mock Artist", values: deck.values });
        return true;
      case "effect_select": return Boolean(deck.effects.set(Number(a), { name: b, on: false }));
      case "effect_active": return Boolean(deck.effects.set(Number(a), { ...effect, on: on(b) }));
      case "effect_slider": return Boolean(deck.values.set(`fx ${a} ${b}`, parseFloat(c)));
      case "effect_disable_all":
        for (const fx of deck.effects.values()) fx.on = false;
        return true;
    }
    if (!deck.path) return false;
    switch (verb) {
      case "unload": if (this.build === "4514" && deck.playing) return true;
        Object.assign(deck, emptyDeck(), { values: deck.values }); return true;
      case "play": deck.playing = true; return true;
      case "pause": deck.playing = false; return true;
      case "goto": deck.position = a.endsWith("%") ? (parseFloat(a) / 100) * LENGTH : Math.max(0, deck.position + (Number(a) * 60) / BPM); return true;
      case "pitch": deck.speed = b === "bpm" ? (Number(a) / BPM) * 100 : parseFloat(a); return true;
      case "sync": deck.speed = this.decks.find((d) => d !== deck && d.path)?.speed ?? deck.speed; return true;
      case "key_move": deck.key += Number(a); return true;
      case "match_key": deck.key = this.decks.find((d) => d !== deck && d.path)?.key ?? deck.key; return true;
      case "loop": deck.loop = Number(a); return true;
      case "loop_exit": deck.loop = 0; return true;
      case "set_cue": deck.cues.set(Number(a), deck.position); return true;
      case "delete_cue": return deck.cues.delete(Number(a));
      case "goto_cue": deck.position = deck.cues.get(Number(a)) ?? deck.position; return true;
      case "mute_stem": case "only_stem": deck.flags.set(`${verb} ${a}`, on(b)); return true;
      default: return false;
    }
  }

  async query(script: string): Promise<string> {
    const { deck, verb, args } = this.parse(script);
    const [a = "", b = ""] = args;
    const flag = (value: boolean | undefined) => (value ? "true" : "false");
    if (this.master.has(verb)) return `${this.master.get(verb)}%`;
    if (verb === "automix" || verb === "record") return flag(this.flags.get(verb));
    switch (verb) {
      case "get_version": return "0000-mock";
      case "get_build": return this.build;
      case "get_license": return "mock";
      case "get_decks": return String(this.decks.length);
      case "file_count": return String(a === "automix" && this.build !== "4514" ? LIBRARY.length : this.results.length);
      case "get_browsed_filepath": return this.results[this.row]?.filepath ?? "";
      case "get_browsed_song": return this.results[this.row]?.[a as "title"] ?? "";
      case "get_automix_song": return LIBRARY[this.automixAt + (this.build === "4514" ? 0 : Number(b) - 1)]?.[a as "title"] ?? "";
      case "get_record_time": return this.flags.get("record") ? "00:00:01" : "00:00:00";
      case "get_sampler_bank": return "Mock bank";
      case "get_sampler_count": return "4";
      case "sampler_loaded": return flag(a === "1");
    }
    if (!deck) return "";
    if (verb in SLIDERS) return `${deck.values.get(verb)}%`;
    if (FLAGS.has(verb)) return flag(deck.flags.get(verb));
    const bpm = (BPM * deck.speed) / 100;
    switch (verb) {
      case "loaded": case "has_stems": return flag(Boolean(deck.path));
      case "play": return flag(deck.playing);
      case "is_audible": return flag(deck.playing && deck.values.get("level")! > 0);
      case "is_sync": return flag(this.decks.every((d) => d.path && d.speed === deck.speed));
      case "get_artist": return deck.artist;
      case "get_title": return deck.title;
      case "get_filepath": return deck.path;
      case "get_time": return String(Math.round(deck.position * 1000));
      case "get_songlength": return String(LENGTH);
      case "get_bpm": return (a === "absolute" ? BPM : bpm).toFixed(2);
      case "get_pitch_value": return `${deck.speed}%`;
      case "get_key": return "Am";
      case "get_key_modifier": return String(deck.key);
      case "get_active_loop": return String(deck.loop);
      case "has_cue": return flag(deck.cues.has(Number(a)));
      case "cue_name": return `Cue ${a}`;
      case "cue_pos": return String((deck.cues.get(Number(a)) ?? 0) * 1000);
      case "mute_stem": case "only_stem": return flag(deck.flags.get(`${verb} ${a}`));
      case "get_effect_name": return deck.effects.get(Number(a))?.name ?? "";
      case "effect_active": return flag(deck.effects.get(Number(a))?.on);
      case "effect_slider": return `${deck.values.get(`fx ${a} ${b}`) ?? 0}%`;
      case "get_effect_slider_name": return `Slider ${b}`;
      default: return "";
    }
  }

  private parse(script: string): { deck: Deck | undefined; verb: string; args: string[] } {
    const words = [...script.matchAll(/"([^"]*)"|'([^']*)'|(\S+)/g)].map((m) => m[1] ?? m[2] ?? m[3]!);
    const deck = words[0] === "deck" ? this.decks[Number(words.splice(0, 2)[1]) - 1] : undefined;
    return { deck, verb: words.shift()!, args: words };
  }
}
