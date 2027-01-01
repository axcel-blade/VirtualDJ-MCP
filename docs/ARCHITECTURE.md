# Architecture

```
AI client ──stdio──> MCP server ──> bridge (queue, allowlist) ──HTTP, 127.0.0.1──> Network Control plugin ──> VirtualDJ
```

[Network Control](https://virtualdj.com/wiki/NetworkControlPlugin.html) is a plugin by the makers of VirtualDJ. It takes
[VDJscript](https://virtualdj.com/manuals/virtualdj/appendix/vdjscriptverbs.html) at two addresses: `/execute` runs an action and
answers `true` or `false`, and `/query` answers with a value.

1. A tool checks its input and builds one or more scripts, such as `deck 1 pitch 126 bpm`.
2. The bridge refuses every script that is not exactly one verb from the list in `src/virtualdj/script.ts`.
3. After a change, the bridge reads the value back for up to 2 seconds, or 10 when loading a track. If it does not show, the tool
   fails with `NOT_CONFIRMED`.

Tool calls run one at a time, so the steps of two calls never mix. Some actions have no value to compare, such as playing a sample.
Their results hold `accepted`, which is VirtualDJ's own answer.

## VirtualDJ before 2023

Those versions have no Network Control. `virtualdj-scripts/` holds a small C++ plugin for them, built on
[VirtualDJ's plugin interface](https://virtualdj.com/wiki/Plugins_SDKv8.html). It offers the same two addresses, so the server needs no
other code. It listens on 127.0.0.1 only, does not start without a password, and has its own copy of the verb list
(`allowlist.h`), which a test compares with the server's. VirtualDJ gives numbers as numbers and texts as texts, so the plugin also
lists which verbs answer with text.

## Code

| Path | Purpose |
|---|---|
| `src/index.ts` | Command line entry |
| `src/server.ts` | Builds the MCP server |
| `src/virtualdj/script.ts` | The allowed verbs, and reading and writing VDJscript values |
| `src/virtualdj/bridge.ts` | Queue, allowlist check and reading back |
| `src/virtualdj/http-adapter.ts` | Connection to the Network Control plugin |
| `src/virtualdj/mock-adapter.ts` | Simulated VirtualDJ for tests |
| `src/virtualdj/state.ts` | Reads a deck, and protects playing tracks |
| `virtualdj-scripts/` | The plugin for VirtualDJ before 2023 |
| `src/mcp/` | Tools, resources and prompts |
| `src/schemas/` | Inputs shared by several tools |
| `src/config/` | Settings from the environment and `.env` |
| `src/utils/` | Errors, logging, finding tracks and the folder allowlist |

## Why this plugin

VirtualDJ also accepts OSC messages. They need the same Pro license, travel over UDP with no password, and some answers are
reported missing. The plugin answers every command and can ask for a password.

## Results

A successful call returns `ok`, `tool`, `source` (`virtualdj` or `mock`), `data` and `warnings`. A failed call returns `ok: false` and an
`error` with a `code` from `src/utils/errors.ts` and a `message`. Logs go to stderr and `logs/`, because stdout carries the protocol.
