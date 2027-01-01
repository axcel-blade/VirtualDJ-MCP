# Troubleshooting

Run `scripts\diagnostics.ps1` (macOS: `bash scripts/diagnostics.sh`) first. For more detail, set `LOG_LEVEL=debug` and read the newest file in `logs/`.

| Problem | What to do |
|---|---|
| The client does not list the server | Use full paths in its config, check that `dist/index.js` exists, and restart the client |
| `APP_NOT_RUNNING` | Start VirtualDJ, turn on [Network Control](INSTALLATION.md#set-up-virtualdj), and check that `VIRTUALDJ_URL` has the plugin's port |
| Network Control is missing in VirtualDJ | Use VirtualDJ 2023 or later, signed in to an account with a Pro license |
| `NOT_VIRTUALDJ` | Another program, often a web server, uses the port. Give the plugin another one |
| `AUTH_FAILED` | Set `VIRTUALDJ_PASSWORD` to the plugin's authentication string |
| `NOT_CONFIRMED` | VirtualDJ did not show the change. Look for an open dialog, read the state again, and report it if it repeats |
| `CONFIRMATION_REQUIRED` | The call would interrupt music or lose a cue. Answer the assistant's question |
| `BRIDGE_TIMEOUT` | Look for an open dialog in VirtualDJ, or raise `VIRTUALDJ_TIMEOUT_MS` |
| `PATH_NOT_ALLOWED` | Add the folder to `ALLOWED_PATHS` |
| A deck plays but `audible` is false | Check its volume and the crossfader with `get_mixer` |
| Results say `MOCK` | Remove `VIRTUALDJ_ADAPTER=mock` from the client's `env` and from `.env` |
