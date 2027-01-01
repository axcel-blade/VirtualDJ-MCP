# Test report

## 2027-01-02, VirtualDJ 2018 on Windows

VirtualDJ 2018 (8.3, build 4514, 32-bit, no license), Windows 11 Pro (10.0.26300), Node.js 26.3.1, this project's own plugin. The tools ran
through the built MCP server, as a client runs them.

| What | Result |
|---|---|
| VirtualDJ loads the plugin at start, and it listens on 127.0.0.1 only | Passed |
| Wrong or no password, verbs not on the list, chained scripts, backticks, oversized requests | Refused |
| `tests/e2e/live.mjs`: load, play, pause, seek, tempo, sync, key, mixer, crossfader, loops, cues, effects, library search | Passed |
| A mix of two tracks with sync, bass swap, echo and loop, and one of five tracks on alternating decks | Passed, heard on the speakers |
| Play and stop a sample | Accepted by VirtualDJ, which gives no value to compare |
| Automix: start, skip, stop, with three tracks added in VirtualDJ | Passed |
| Recording | Passed once a file was set. The MP3 held sound, and its cue file both tracks |
| Music files before and after the live test | Unchanged |

Found and fixed: the plugin returned `?` for "off", track length was read too early, unloading a playing deck did nothing, and automix
showed the same next track several times.

Sample files: the maintainer's own music collection. It is not in this repository.

## 2027-01-02, simulated

| What | Result |
|---|---|
| `pnpm test`: every tool on the simulation, and again through the plugin's HTTP interface | Passed |
| `find_tracks` in a real folder of 955 tracks, with accents, quotes and `&` in names | Passed, music files unchanged |
| A web server on the port instead of the plugin | Reported as `NOT_VIRTUALDJ` |

## Still untested

- **VirtualDJ 2023 and later, and its Network Control plugin**, because they need a Pro license
- Stems, which VirtualDJ 2018 does not have
- The 64-bit build of this project's plugin: it compiles, but was not run
- Loading tracks with quotes in their names in VirtualDJ
- Everything on macOS outside the automated tests
