// The same verbs as src/virtualdj/script.ts. tests/unit/plugin.test.ts checks that both lists match.
#pragma once
#include <set>
#include <string>

static const std::set<std::string> ACTIONS = {
    "auto_crossfade", "automix", "automix_skip", "browser_scroll", "browser_window", "crossfader", "delete_cue",
    "effect_active", "effect_disable_all", "effect_select", "effect_slider", "eq_high", "eq_low", "eq_mid", "filter",
    "goto", "goto_cue", "key_lock", "key_move", "level", "load", "loop", "loop_exit", "master_volume", "match_key",
    "mute_stem", "only_stem", "pause", "pfl", "pitch", "play", "record", "sampler_play", "sampler_stop", "search",
    "set_cue", "sync", "unload",
};
static const std::set<std::string> QUERIES = {
    "automix", "crossfader", "cue_name", "cue_pos", "effect_active", "effect_slider", "eq_high", "eq_low", "eq_mid",
    "file_count", "filter", "get_active_loop", "get_artist", "get_automix_song", "get_bpm", "get_browsed_filepath", "get_browsed_song",
    "get_build", "get_decks", "get_effect_name", "get_effect_slider_name", "get_filepath", "get_key",
    "get_key_modifier", "get_license", "get_pitch_value", "get_record_time", "get_sampler_bank", "get_sampler_count",
    "get_songlength", "get_time", "get_title", "get_version", "has_cue", "has_stems", "is_audible", "is_sync",
    "key_lock", "level", "loaded", "master_volume", "mute_stem", "only_stem", "pfl", "play", "record", "sampler_loaded",
};
// Queries that answer with text. All others answer with a number, where 1 means on.
static const std::set<std::string> TEXTS = {
    "cue_name", "get_artist", "get_automix_song", "get_browsed_filepath", "get_browsed_song", "get_build", "get_effect_name",
    "get_effect_slider_name", "get_filepath", "get_key", "get_license", "get_record_time", "get_sampler_bank", "get_title",
    "get_version",
};
