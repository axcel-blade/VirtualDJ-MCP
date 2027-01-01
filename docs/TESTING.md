# Testing

`pnpm test` runs everything that does not need VirtualDJ:

| Folder | What it covers |
|---|---|
| `tests/unit/` | Settings, VDJscript values, the HTTP connection and its errors, reading back, finding tracks, uninstalling |
| `tests/integration/` | Every tool, resource and prompt, once on the simulation and once through the plugin's documented HTTP interface |
| `tests/security/` | The folder allowlist and the script allowlist |

## In VirtualDJ

The simulation cannot show how VirtualDJ behaves, so test every new or changed tool in the real application too. VirtualDJ must be
running with [Network Control](INSTALLATION.md#set-up-virtualdj) on, and its decks must be empty.

```powershell
pnpm build
$env:TEST_MUSIC_DIR = 'C:\path\to\music'
pnpm test:e2e
```

This loads two tracks, plays them quietly for some seconds, then puts the mixer back and empties the decks. Music files are not changed.
It does not cover samples, automix and recording: try those by hand. Write the results in [TEST_REPORT.md](TEST_REPORT.md).
