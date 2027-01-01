# Configuration

## Settings

All are optional. Set them in your MCP client's `env` block, or in a `.env` file in the project folder (see `.env.example`).
The client's values win.

| Variable | Default | Purpose |
|---|---|---|
| `VIRTUALDJ_ADAPTER` | `auto` | `auto` uses the real VirtualDJ. `mock` simulates it, for testing. |
| `VIRTUALDJ_URL` | `http://127.0.0.1:80` | Address of the Network Control plugin. Must be on this computer. |
| `VIRTUALDJ_PASSWORD` | none | The authentication string set in the plugin |
| `VIRTUALDJ_TIMEOUT_MS` | `5000` | How long to wait for each answer from VirtualDJ |
| `ALLOWED_PATHS` | `~/Music` | Folders to find and load music from, separated by `;`. The server never writes to them. |
| `LOG_LEVEL` | `info` | `debug`, `info`, `warn` or `error` |
| `LOG_DIR` | `logs` | Log folder, relative to the project folder |

The installers do not ask for the address or password. Add them to `.env` in the install folder, which upgrades keep.

To add the server to a client, see [CLIENTS.md](CLIENTS.md).

## Installer options

| Windows | macOS | Environment variable | Effect |
|---|---|---|---|
| `-Version 1.0.0` | `--version 1.0.0` | `VIRTUALDJ_MCP_VERSION` | Install that version |
| `-InstallDir D:\Tools\VirtualDJMCP` | `--dir ~/tools/virtualdj` | `VIRTUALDJ_MCP_DIR` | Install folder |
| `-Archive file.zip` | `--archive file.zip` | | Install from a local release ZIP |
| `-NoClients` | `--no-clients` | `VIRTUALDJ_MCP_CONFIGURE_CLIENTS=0` | Leave MCP client configs alone |
| `-Uninstall` | `--uninstall` | `VIRTUALDJ_MCP_UNINSTALL=1` | Remove VirtualDJ MCP ([details](INSTALLATION.md#uninstall)) |

The install folder's contents are replaced on every run, except `.env`, `output` and `logs`. Use a folder of its own.
