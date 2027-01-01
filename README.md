# VirtualDJ MCP

[![CI](https://github.com/axcel-blade/VirtualDJ-MCP/actions/workflows/ci.yml/badge.svg?branch=develop)](https://github.com/axcel-blade/VirtualDJ-MCP/actions/workflows/ci.yml)
[![CD](https://github.com/axcel-blade/VirtualDJ-MCP/actions/workflows/cd.yml/badge.svg)](https://github.com/axcel-blade/VirtualDJ-MCP/actions/workflows/cd.yml)
[![Latest release](https://img.shields.io/github/v/release/axcel-blade/VirtualDJ-MCP?display_name=tag&logo=github)](https://github.com/axcel-blade/VirtualDJ-MCP/releases/latest)
[![License: MIT](https://img.shields.io/badge/license-MIT-c4f82a)](LICENSE)
[![Node.js](https://img.shields.io/badge/node-20.12%2B-5FA04E?logo=nodedotjs&logoColor=white)](https://nodejs.org/)
[![pnpm](https://img.shields.io/badge/packaging-pnpm-F69220?logo=pnpm&logoColor=white)](https://pnpm.io/)
[![VirtualDJ](https://img.shields.io/badge/VirtualDJ-2018%20%7C%202023%2B%20Pro-E2231A)](https://virtualdj.com/)
[![MCP](https://img.shields.io/badge/protocol-MCP-555)](docs/ARCHITECTURE.md)
[![Local only](https://img.shields.io/badge/bridge-localhost%20default-555)](SECURITY.md)

An MCP server that lets AI assistants (Claude Desktop, Claude Code, Cursor, any MCP client) work in **VirtualDJ**: find and load
tracks, sync, mix, loop, set cues, apply effects, mute stems and search the library.

This project is not affiliated with Atomix Productions, the makers of VirtualDJ.

```
AI client ──stdio──> MCP server ──HTTP, 127.0.0.1──> plugin in VirtualDJ
```

> **Not released yet.** Tested in VirtualDJ 2018 on Windows. Not tested in VirtualDJ 2023 or later, or on macOS, where it follows
> VirtualDJ's documentation and a simulation. See the [test report](docs/TEST_REPORT.md).

## Install

You need Node.js 20.12+, pnpm and one of these:

- **VirtualDJ 2023 or later with a Pro license.** VirtualDJ's own Network Control plugin makes the connection:
  [turn it on](docs/INSTALLATION.md#set-up-virtualdj).
- **An older VirtualDJ on Windows**, such as 2018. No license is needed: [build and install this project's plugin](docs/INSTALLATION.md#virtualdj-before-2023).

Then install [from source](docs/INSTALLATION.md#from-source).
After the first release, these one-line installers will work too:

Windows (PowerShell):

```powershell
irm https://axcel-blade.github.io/VirtualDJ-MCP/install.ps1 | iex
```

macOS (Terminal):

```bash
curl -fsSL https://axcel-blade.github.io/VirtualDJ-MCP/install.sh | bash
```

Then restart your AI client and ask: *"Check the VirtualDJ status."*
The server loads music only from your Music folder. To allow others, set [`ALLOWED_PATHS`](docs/CONFIGURATION.md).

## Tools

| Area | Tools |
|---|---|
| Decks | `virtualdj_status`, `get_decks`, `load_track`, `unload_deck`, `play_deck`, `pause_deck`, `seek` |
| Tempo and key | `set_tempo`, `sync_deck`, `set_key` |
| Mixer | `get_mixer`, `set_deck_mixer`, `set_crossfader`, `set_master_volume`, `set_stem` |
| Loops, cues and effects | `set_loop`, `list_cues`, `set_cue`, `goto_cue`, `delete_cue`, `set_effect`, `disable_effects` |
| Samples | `get_sampler`, `play_sample`, `stop_samples` |
| Music | `find_tracks`, `search_library` |
| Automix and recording | `get_automix`, `set_automix`, `skip_automix_track`, `set_recording` |

Interrupting a playing track needs your confirmation. Every input is described in [docs/TOOLS.md](docs/TOOLS.md).

## Documentation

- **Start:** [Installation](docs/INSTALLATION.md), [Clients](docs/CLIENTS.md), [Configuration](docs/CONFIGURATION.md), [Examples](docs/EXAMPLES.md), [Troubleshooting](docs/TROUBLESHOOTING.md)
- **Reference:** [Tools](docs/TOOLS.md), [Supported features](docs/SUPPORTED_FEATURES.md), [Limitations](docs/LIMITATIONS.md)
- **Project:** [Architecture](docs/ARCHITECTURE.md), [Security](docs/SECURITY.md), [Development](docs/DEVELOPMENT.md), [Testing](docs/TESTING.md), [Test report](docs/TEST_REPORT.md)
- **Community:** [Contributing](CONTRIBUTING.md), [Support](SUPPORT.md), [Report a vulnerability](SECURITY.md)

## License

[MIT](LICENSE)
