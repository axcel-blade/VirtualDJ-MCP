import { ToolError } from "../utils/errors.js";

/**
 * Every VDJscript verb the server may send. Tools build scripts from checked values, and this list is
 * enforced again on the finished script, so no input can reach another verb. Never add one that runs
 * programs, changes settings, or renames or deletes files.
 */
const ACTIONS = [
  "auto_crossfade", "automix", "automix_skip", "browser_scroll", "browser_window", "crossfader", "delete_cue", "effect_active",
  "effect_disable_all", "effect_select", "effect_slider", "eq_high", "eq_low", "eq_mid", "filter", "goto", "goto_cue", "key_lock",
  "key_move", "level", "load", "loop", "loop_exit", "master_volume", "match_key", "mute_stem", "only_stem", "pause", "pfl", "pitch",
  "play", "record", "sampler_play", "sampler_stop", "search", "set_cue", "sync", "unload",
];
const QUERIES = [
  "automix", "crossfader", "cue_name", "cue_pos", "effect_active", "effect_slider", "eq_high", "eq_low", "eq_mid", "file_count",
  "filter", "get_active_loop", "get_artist", "get_automix_song", "get_bpm", "get_browsed_filepath", "get_browsed_song", "get_build", "get_decks",
  "get_effect_name", "get_effect_slider_name", "get_filepath", "get_key", "get_key_modifier", "get_license", "get_pitch_value",
  "get_record_time", "get_sampler_bank", "get_sampler_count", "get_songlength", "get_time", "get_title", "get_version", "has_cue",
  "has_stems", "is_audible", "is_sync", "key_lock", "level", "loaded", "master_volume", "mute_stem", "only_stem", "pfl",
  "play", "record", "sampler_loaded",
];
const ALLOWED = { execute: new Set(ACTIONS), query: new Set(QUERIES) };

/** Refuse anything that is not exactly one allowed verb with plain arguments. */
export function checkScript(kind: "execute" | "query", script: string): void {
  // Chaining (&), conditions (? :) and nested scripts (`) have a meaning only outside quotes.
  const bare = script.replace(/"[^"]*"|'[^']*'/g, '""');
  const match = /^(?:deck [1-4] )?([a-z_]+)(?: [a-z0-9_ .%+"-]+)?$/.exec(bare);
  if (!match || !ALLOWED[kind].has(match[1]!)) throw new ToolError("SCRIPT_NOT_ALLOWED", `This ${kind} is not on the server's list: ${script}`);
}

/** Quote text for VDJscript. The language has no documented escape, so text it cannot hold is refused. */
export function quote(text: string): string {
  // eslint-disable-next-line no-control-regex
  if (/[\u0000-\u001f\u007f`]/.test(text)) throw new ToolError("VALIDATION_ERROR", "Line breaks, control characters and ` cannot be sent to VirtualDJ");
  if (!text.includes('"')) return `"${text}"`;
  if (!text.includes("'")) return `'${text}'`;
  throw new ToolError("VALIDATION_ERROR", "Text with both \" and ' cannot be sent to VirtualDJ");
}

export const onDeck = (deck: number, script: string) => `deck ${deck} ${script}`;
/** At most 4 decimals, and never an exponent, which VDJscript does not document. */
export const num = (n: number) => String(Number(n.toFixed(4)));
export const signed = (n: number) => (n < 0 ? num(n) : `+${num(n)}`);
export const percent = (n: number) => `${num(n)}%`;

export function parseFlag(text: string): boolean {
  return /^(?:true|on|yes|1)$/i.test(text.trim());
}

/** The number in an answer such as "128.5", "128,5" or "128.5 BPM". Undefined when there is none. */
export function parseNumber(text: string): number | undefined {
  const match = /^\s*([+-]?\d+(?:[.,]\d+)?)/.exec(text);
  return match ? Number(match[1]!.replace(",", ".")) : undefined;
}

/** A slider position in percent. VirtualDJ may answer "75%" or 0.75. */
export function parsePercent(text: string): number | undefined {
  const n = parseNumber(text);
  if (n === undefined) return undefined;
  return Number((text.includes("%") || Math.abs(n) > 2 ? n : n * 100).toFixed(2));
}
