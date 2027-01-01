# Development

```powershell
pnpm install
```

| Command | Purpose |
|---|---|
| `pnpm dev` | Run the server from source, with reload |
| `pnpm build` | Compile `src/` to `dist/` |
| `pnpm typecheck`, `pnpm lint` | Static checks |
| `pnpm test` | All tests that do not need VirtualDJ |
| `pnpm test:e2e` | Live test in the real VirtualDJ ([TESTING.md](TESTING.md)) |
| `pnpm docs:tools` | Regenerate [TOOLS.md](TOOLS.md). CI fails if it is out of date. |
| `pnpm pack:release` | Build the release ZIP in `release/`. Run `pnpm build` first. |
| `pnpm smoke` | Check that the built server starts |
| `scripts\build-plugin.ps1` | Compile the [plugin for VirtualDJ before 2023](INSTALLATION.md#virtualdj-before-2023) |
| `pnpm --dir site install`, then `pnpm --dir site dev` | Run the install site |

The folders are described in [ARCHITECTURE.md](ARCHITECTURE.md#code).

## Adding a tool

1. Find the verb in the [VDJscript list](https://virtualdj.com/manuals/virtualdj/appendix/vdjscriptverbs.html) and add it to `src/virtualdj/script.ts`
   and `virtualdj-scripts/allowlist.h` (also to `TEXTS` there if it answers with text).
   Never add one that runs programs, changes settings, or renames or deletes files.
2. Simulate it in `mock-adapter.ts`.
3. Add the tool with `defineTool` in `src/mcp/tools/`. Pick `READ_ONLY`, `WRITE` or `DESTRUCTIVE`. Use `vdj.change` to read
   the result back. Pass file paths through `ctx.paths`, text through `quote`, and call `protectPlaying` before anything that interrupts a track.
4. Add a test to `tests/integration/`, and try the tool in VirtualDJ.
5. Run `pnpm docs:tools`, add the tool to the README table, and update `CHANGELOG.md`.
