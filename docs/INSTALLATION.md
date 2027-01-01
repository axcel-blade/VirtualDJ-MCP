# Installation

## Requirements

| Component | Version |
|---|---|
| VirtualDJ | 2023 or later with a **Pro license**, or [an older version](#virtualdj-before-2023) on Windows |
| Plugin | VirtualDJ's own Network Control. Older versions use this project's plugin. |
| Windows or macOS | Any version your VirtualDJ supports |
| Node.js | 20.12 or later |
| pnpm | 10, through `corepack enable` |

## Set up VirtualDJ

1. Sign in to VirtualDJ with the account that holds your Pro license.
2. Open **Settings > Extensions**, choose **Effects > Other** and install **Network Control**.
3. On the **Master** panel, open the effect list. Under **Auto-Start**, turn on Network Control and click its cog wheel.
4. Set a port that no other program uses, such as `8082`. The default, 80, is often taken by a web server.
5. Set an authentication string. Without one, other programs that reach the port can control VirtualDJ.
6. Give the server the same values as `VIRTUALDJ_URL` (`http://127.0.0.1:8082`) and `VIRTUALDJ_PASSWORD`
   ([CONFIGURATION.md](CONFIGURATION.md)).

These steps follow [VirtualDJ's page about the plugin](https://virtualdj.com/wiki/NetworkControlPlugin.html).

## VirtualDJ before 2023

These versions have no Network Control, so this project has its own small plugin for them. It works on Windows only and was tested
with VirtualDJ 2018 (build 4514). It does not start in VirtualDJ 2023 or later: use Network Control there.

You need Visual Studio 2019 or later, or its free Build Tools, with *Desktop development with C++*. Install the server
[from source](#from-source) first. Then close VirtualDJ and run, in the project folder:

```powershell
powershell -ExecutionPolicy Bypass -File scripts\build-plugin.ps1
```

```powershell
powershell -ExecutionPolicy Bypass -File scripts\install-plugin.ps1
```

Use `-Platform x64` with the first command if your VirtualDJ is 64-bit. The second one copies the plugin to
`Documents\VirtualDJ\Plugins\AutoStart`, creates a password, and writes the address and password to `.env`. Options: `-Port` (8082) and
`-VirtualDJFolder`. Start VirtualDJ again, and the plugin runs by itself.

To remove it, close VirtualDJ and run `scripts\install-plugin.ps1 -Uninstall`.

## One-line installer

Read a script before you run it. The installers need a published release, and there is none yet: install from source for now.

Windows (PowerShell):

```powershell
irm https://axcel-blade.github.io/VirtualDJ-MCP/install.ps1 | iex
```

macOS (Terminal):

```bash
curl -fsSL https://axcel-blade.github.io/VirtualDJ-MCP/install.sh | bash
```

The installer downloads the latest release, checks its SHA-256, and installs it to `%LOCALAPPDATA%\VirtualDJMCP` or
`~/Library/Application Support/VirtualDJMCP`. It then adds the server to the [MCP clients it finds](CLIENTS.md).
On Windows it also installs Node.js and pnpm with winget if they are missing.

## From source

```powershell
git clone https://github.com/axcel-blade/VirtualDJ-MCP.git
cd VirtualDJ-MCP
corepack enable
pnpm install
pnpm build
```

Then add the server to your [MCP client](CLIENTS.md).

## Check it

Restart your MCP client and ask: *"Check the VirtualDJ status."* If it fails, run `scripts\diagnostics.ps1`
(macOS: `bash scripts/diagnostics.sh`) and see [TROUBLESHOOTING.md](TROUBLESHOOTING.md).

## Uninstall

Quit your AI clients first. The installer also removes what it installed.

Windows (PowerShell):

```powershell
& ([scriptblock]::Create((irm https://axcel-blade.github.io/VirtualDJ-MCP/install.ps1))) -Uninstall
```

macOS (Terminal):

```bash
curl -fsSL https://axcel-blade.github.io/VirtualDJ-MCP/install.sh | bash -s -- --uninstall
```

This removes the install folder and its `virtualdj` entries in your MCP clients. Client entries that start another copy of the server
stay, and so do your music, VirtualDJ's settings, files in the install folder's `output`, Node.js and pnpm. For a custom folder, add
`-InstallDir` (macOS: `--dir`).

If you installed from source, remove the `virtualdj` entry from your clients, then delete the project folder.
