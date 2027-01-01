import { ToolError } from "../utils/errors.js";
import type { VdjBridge } from "./bridge.js";
import { onDeck } from "./script.js";

export interface DeckState {
  deck: number;
  loaded: boolean;
  [key: string]: unknown;
}

export async function deckCount(vdj: VdjBridge): Promise<number> {
  const count = await vdj.number("get_decks");
  if (!count || count < 1) throw new ToolError("APP_ERROR", "VirtualDJ did not report its number of decks");
  return Math.min(4, count);
}

/** What one deck holds and is doing. Times are in seconds, sliders in percent. */
export async function readDeck(vdj: VdjBridge, deck: number): Promise<DeckState> {
  const on = (script: string) => onDeck(deck, script);
  if (!(await vdj.flag(on("loaded")))) return { deck, loaded: false };
  const elapsedMs = await vdj.number(on('get_time "elapsed" "absolute"'));
  return {
    deck,
    loaded: true,
    artist: await vdj.text(on("get_artist")),
    title: await vdj.text(on("get_title")),
    path: await vdj.text(on("get_filepath")),
    playing: await vdj.flag(on("play")),
    audible: await vdj.flag(on("is_audible")),
    elapsedSeconds: elapsedMs === null ? null : Number((elapsedMs / 1000).toFixed(2)),
    lengthSeconds: await vdj.number(on("get_songlength")),
    bpm: await vdj.number(on("get_bpm")),
    originalBpm: await vdj.number(on('get_bpm "absolute"')),
    tempoPercent: await vdj.percent(on("get_pitch_value")),
    key: await vdj.text(on("get_key")),
    keyShift: await vdj.number(on("get_key_modifier")),
    keyLock: await vdj.flag(on("key_lock")),
    synced: await vdj.flag(on("is_sync")),
    loopBeats: (await vdj.number(on("get_active_loop"))) || null,
    volume: await vdj.percent(on("level")),
  };
}

export async function requireLoaded(vdj: VdjBridge, deck: number): Promise<void> {
  if (!(await vdj.flag(onDeck(deck, "loaded")))) throw new ToolError("NOT_FOUND", `Deck ${deck} is empty. Load a track with load_track first.`);
}

/** Stop before interrupting a track the audience may be hearing. */
export async function protectPlaying(vdj: VdjBridge, deck: number, confirmed: boolean, what: string): Promise<void> {
  if (!confirmed && (await vdj.flag(onDeck(deck, "play")))) {
    throw new ToolError("CONFIRMATION_REQUIRED", `Deck ${deck} is playing. ${what} Ask the user, then call again with confirm: true.`);
  }
}
