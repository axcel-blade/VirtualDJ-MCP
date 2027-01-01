# Test report

**Nothing has been tested in the real VirtualDJ yet**, on Windows or macOS. The Network Control plugin needs VirtualDJ 2023 or later
with a Pro license, and none was available. The first release waits for that test.

## 2027-01-02, simulated

Windows 11 Pro (10.0.26300), Node.js 26.3.1, no connection to VirtualDJ.

| What | Result |
|---|---|
| `pnpm test`: every tool on the simulation, and again through the plugin's documented HTTP interface | Passed |
| `tests/e2e/live.mjs` with the built server, against the same simulated plugin | Passed, which checks the script and not VirtualDJ |
| `find_tracks` in a real folder of 955 tracks, with accents, quotes and `&` in names | Passed, music files unchanged |
| A web server on port 80 instead of the plugin | Reported as `NOT_VIRTUALDJ` |
| `scripts/diagnostics.ps1` with VirtualDJ 2018 installed | Reports that it is too old |

Sample files: the maintainer's own music collection. It is not in this repository.

## Still untested

- Every tool in VirtualDJ except `find_tracks`, and the form of VirtualDJ's answers, such as `75%` or `0.75`
- Loading tracks with accents or quotes in their names in VirtualDJ
- The plugin's setup steps
- Everything on macOS outside the automated tests
