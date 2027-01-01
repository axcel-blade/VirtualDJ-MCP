<#
.SYNOPSIS
  One-line installer for VirtualDJ MCP on Windows.
.DESCRIPTION
  Downloads a release of VirtualDJ MCP from GitHub, installs it to
  %LOCALAPPDATA%\VirtualDJMCP, installs production dependencies with pnpm and registers it with
  every MCP client it finds: Claude Desktop (incl. Microsoft Store), Claude Code, Cursor, Windsurf,
  VS Code / Insiders (Copilot), Cline, Roo Code, Gemini CLI and Codex. Existing configs are merged
  (other servers and settings kept) after a .virtualdj-mcp.bak backup.
  Re-running upgrades in place and keeps .env, output\ and logs\.

  irm https://axcel-blade.github.io/VirtualDJ-MCP/install.ps1 | iex

  Options when piped (environment variables):
    VIRTUALDJ_MCP_VERSION=1.0.0        install a specific version (default: latest release)
    VIRTUALDJ_MCP_DIR=D:\Tools\VirtualDJMCP   install folder
    VIRTUALDJ_MCP_CONFIGURE_CLIENTS=0   do not touch any MCP client config (prints the snippet)
    VIRTUALDJ_MCP_UNINSTALL=1           remove VirtualDJ MCP instead of installing it
.EXAMPLE
  powershell -ExecutionPolicy Bypass -File install.ps1 -Version 1.0.0 -NoClients
.EXAMPLE
  powershell -ExecutionPolicy Bypass -File install.ps1 -Uninstall
#>
[CmdletBinding()]
param(
  [string]$Version = $env:VIRTUALDJ_MCP_VERSION,
  [string]$InstallDir = $env:VIRTUALDJ_MCP_DIR,
  # Local release zip (used by CI and for offline installs) instead of downloading.
  [string]$Archive,
  # Skip all MCP client configuration.
  [switch]$NoClients,
  # Remove VirtualDJ MCP and its entries in MCP clients.
  [switch]$Uninstall
)
$fromSource = $false
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
$Repo = 'axcel-blade/VirtualDJ-MCP'

function Write-Step($m) { Write-Host "==> $m" -ForegroundColor Cyan }
function Write-Ok($m) { Write-Host "  ok  $m" -ForegroundColor Green }
function Stop-Install($m) { Write-Host "  !!  $m" -ForegroundColor Red; throw $m }

if (-not $InstallDir) { $InstallDir = Join-Path $env:LOCALAPPDATA 'VirtualDJMCP' }
$configureClients = (-not $NoClients) -and $env:VIRTUALDJ_MCP_CONFIGURE_CLIENTS -ne '0'
$ServerName = 'virtualdj'
# The [mcp_servers.virtualdj] table of Codex, with its sub-tables.
$TomlPattern = '(?ms)^\[mcp_servers\.' + $ServerName + '(?:\.[^\]]*)?\][^\r\n]*\r?\n.*?(?=^\[(?!mcp_servers\.' + $ServerName + '[\].])|\z)'

# ---------------------------------------------------------------- MCP client registration
function Save-JsonNoBom([string]$Path, $Object) {
  # Windows PowerShell's "Set-Content -Encoding utf8" writes a BOM, which JSON.parse (used by
  # Claude Desktop, Cursor, VS Code ...) rejects.
  $text = $Object | ConvertTo-Json -Depth 20
  [IO.File]::WriteAllText($Path, $text + [Environment]::NewLine, (New-Object Text.UTF8Encoding $false))
}

# Clients that are configured only when they are installed.
function Get-OptionalClients {
  $code = 'Code\User\globalStorage'
  @(
    @{ Label = 'Cursor'; Path = (Join-Path $env:USERPROFILE '.cursor\mcp.json'); Key = 'mcpServers' },
    @{ Label = 'Windsurf'; Path = (Join-Path $env:USERPROFILE '.codeium\windsurf\mcp_config.json'); Key = 'mcpServers' },
    @{ Label = 'Gemini CLI'; Path = (Join-Path $env:USERPROFILE '.gemini\settings.json'); Key = 'mcpServers' },
    @{ Label = 'Cline'; Path = (Join-Path $env:APPDATA "$code\saoudrizwan.claude-dev\settings\cline_mcp_settings.json"); Key = 'mcpServers' },
    @{ Label = 'Roo Code'; Path = (Join-Path $env:APPDATA "$code\rooveterinaryinc.roo-cline\settings\mcp_settings.json"); Key = 'mcpServers' },
    # VS Code / Insiders (Copilot agent mode) use "servers" with an explicit type.
    @{ Label = 'VS Code'; Path = (Join-Path $env:APPDATA 'Code\User\mcp.json'); Key = 'servers' },
    @{ Label = 'VS Code Insiders'; Path = (Join-Path $env:APPDATA 'Code - Insiders\User\mcp.json'); Key = 'servers' }
  )
}

# Merge our entry into <RootKey> of a JSON config. Clients that are not installed (folder missing)
# are skipped unless -Create; files that are not plain JSON (e.g. JSONC with comments) are skipped.
function Set-JsonMcpServer([string]$Label, [string]$ConfigPath, [string]$RootKey, $Entry, [switch]$Create) {
  $dir = Split-Path $ConfigPath -Parent
  if (-not (Test-Path $dir)) {
    if (-not $Create) { return $false }
    New-Item -ItemType Directory -Force $dir | Out-Null
  }
  $json = $null
  if (Test-Path $ConfigPath) {
    $raw = [IO.File]::ReadAllText($ConfigPath)
    if ($raw.Trim()) {
      try { $json = $raw | ConvertFrom-Json -ErrorAction Stop } catch {
        Write-Warning "${Label}: skipped $ConfigPath (not plain JSON, e.g. it has comments). Add '$ServerName' manually."
        return $false
      }
    }
    Copy-Item $ConfigPath "$ConfigPath.virtualdj-mcp.bak" -Force
  }
  if (-not $json) { $json = [pscustomobject]@{} }
  if (-not $json.PSObject.Properties[$RootKey]) { $json | Add-Member -NotePropertyName $RootKey -NotePropertyValue ([pscustomobject]@{}) -Force }
  $json.$RootKey | Add-Member -NotePropertyName $ServerName -NotePropertyValue $Entry -Force
  Save-JsonNoBom $ConfigPath $json
  Write-Ok "$Label ($ConfigPath)"
  return $true
}

function Invoke-Quiet([scriptblock]$Block) {
  $old = $ErrorActionPreference; $ErrorActionPreference = 'Continue'
  try { & $Block *> $null; return ($LASTEXITCODE -eq 0) } catch { return $false } finally { $ErrorActionPreference = $old }
}

function Register-McpClients([string]$Entry) {
  $envBlock = [pscustomobject]@{ VIRTUALDJ_ADAPTER = 'auto' }
  $std = [pscustomobject]@{ command = 'node'; args = @($Entry); env = $envBlock }
  $vsc = [pscustomobject]@{ type = 'stdio'; command = 'node'; args = @($Entry); env = $envBlock }
  $done = New-Object System.Collections.Generic.List[string]

  # Claude Desktop is the primary client: always written, even before its first launch.
  if (Set-JsonMcpServer 'Claude Desktop' (Join-Path $env:APPDATA 'Claude\claude_desktop_config.json') 'mcpServers' $std -Create) { $done.Add('Claude Desktop') }
  # The Microsoft Store build keeps its config in a virtualized AppData folder.
  $pkgs = Join-Path $env:LOCALAPPDATA 'Packages'
  if (Test-Path $pkgs) {
    foreach ($pkg in (Get-ChildItem $pkgs -Directory -Filter 'Claude_*' -ErrorAction SilentlyContinue)) {
      if (Set-JsonMcpServer 'Claude Desktop (Store)' (Join-Path $pkg.FullName 'LocalCache\Roaming\Claude\claude_desktop_config.json') 'mcpServers' $std -Create) { $done.Add('Claude Desktop (Store)') }
    }
  }
  foreach ($c in Get-OptionalClients) {
    if (Set-JsonMcpServer $c.Label $c.Path $c.Key $(if ($c.Key -eq 'servers') { $vsc } else { $std })) { $done.Add($c.Label) }
  }

  # CLI-managed clients. VIRTUALDJ_MCP_SKIP_CLI_CLIENTS=1 skips the CLIs (tests).
  $useCli = $env:VIRTUALDJ_MCP_SKIP_CLI_CLIENTS -ne '1'
  if ($useCli -and (Get-Command claude -ErrorAction SilentlyContinue)) {
    [void](Invoke-Quiet { claude mcp remove --scope user $ServerName })
    if (Invoke-Quiet { claude mcp add --scope user $ServerName -e VIRTUALDJ_ADAPTER=auto -- node $Entry }) { Write-Ok 'Claude Code (user scope)'; $done.Add('Claude Code') }
    else { Write-Warning "Claude Code: 'claude mcp add' failed. Add '$ServerName' manually." }
  }
  $codexDone = $false
  if ($useCli -and (Get-Command codex -ErrorAction SilentlyContinue)) {
    [void](Invoke-Quiet { codex mcp remove $ServerName })
    if (Invoke-Quiet { codex mcp add $ServerName --env VIRTUALDJ_ADAPTER=auto -- node $Entry }) { Write-Ok 'Codex'; $done.Add('Codex'); $codexDone = $true }
  }
  $toml = Join-Path $env:USERPROFILE '.codex\config.toml'
  if (-not $codexDone -and (Test-Path (Split-Path $toml))) {
    $text = ''
    if (Test-Path $toml) { $text = [IO.File]::ReadAllText($toml); Copy-Item $toml "$toml.virtualdj-mcp.bak" -Force }
    # Replace a previous table so reinstalls update the path.
    $text = [regex]::Replace($text, $TomlPattern, '').TrimEnd()
    if ($text) { $text += "`n`n" }
    $p = $Entry -replace '\\', '/'
    $text += "[mcp_servers.$ServerName]`ncommand = `"node`"`nargs = [`"$p`"]`nenv = { VIRTUALDJ_ADAPTER = `"auto`" }`n"
    [IO.File]::WriteAllText($toml, $text, (New-Object Text.UTF8Encoding $false))
    Write-Ok "Codex ($toml)"
    $done.Add('Codex')
  }
  return ,$done
}
# ---------------------------------------------------------------- uninstall
function ConvertTo-PlainPath([string]$Path) { return ($Path -replace '[\\/]+', '/').ToLowerInvariant() }

# Removes our entry from a JSON config, if it starts the server that is being removed.
function Remove-JsonMcpServer([string]$Label, [string]$ConfigPath, [string]$RootKey, [string]$Entry) {
  if (-not (Test-Path $ConfigPath)) { return }
  $raw = [IO.File]::ReadAllText($ConfigPath)
  if ($raw -notmatch "`"$ServerName`"") { return }
  try { $json = $raw | ConvertFrom-Json -ErrorAction Stop } catch {
    Write-Warning "${Label}: $ConfigPath is not plain JSON. Remove '$ServerName' there yourself."
    return
  }
  $servers = $json.$RootKey
  if (-not $servers -or -not $servers.PSObject.Properties[$ServerName]) { return }
  if ((ConvertTo-PlainPath "$($servers.$ServerName.args)") -ne (ConvertTo-PlainPath $Entry)) {
    Write-Warning "${Label}: kept '$ServerName', because it starts another copy of the server ($ConfigPath)."
    return
  }
  Copy-Item $ConfigPath "$ConfigPath.virtualdj-mcp.bak" -Force
  $servers.PSObject.Properties.Remove($ServerName)
  Save-JsonNoBom $ConfigPath $json
  Write-Ok "$Label ($ConfigPath)"
}

function Unregister-McpClients([string]$Entry) {
  Remove-JsonMcpServer 'Claude Desktop' (Join-Path $env:APPDATA 'Claude\claude_desktop_config.json') 'mcpServers' $Entry
  $pkgs = Join-Path $env:LOCALAPPDATA 'Packages'
  if (Test-Path $pkgs) {
    foreach ($pkg in (Get-ChildItem $pkgs -Directory -Filter 'Claude_*' -ErrorAction SilentlyContinue)) {
      Remove-JsonMcpServer 'Claude Desktop (Store)' (Join-Path $pkg.FullName 'LocalCache\Roaming\Claude\claude_desktop_config.json') 'mcpServers' $Entry
    }
  }
  foreach ($c in Get-OptionalClients) { Remove-JsonMcpServer $c.Label $c.Path $c.Key $Entry }
  if ($env:VIRTUALDJ_MCP_SKIP_CLI_CLIENTS -ne '1' -and (Get-Command claude -ErrorAction SilentlyContinue)) {
    $old = $ErrorActionPreference; $ErrorActionPreference = 'Continue'
    try { $known = (& claude mcp get $ServerName 2>$null) -join ' ' } catch { $known = '' } finally { $ErrorActionPreference = $old }
    if ((ConvertTo-PlainPath $known).Contains((ConvertTo-PlainPath $Entry)) -and (Invoke-Quiet { claude mcp remove --scope user $ServerName })) { Write-Ok 'Claude Code (user scope)' }
  }
  $toml = Join-Path $env:USERPROFILE '.codex\config.toml'
  if (Test-Path $toml) {
    $text = [IO.File]::ReadAllText($toml)
    $table = [regex]::Match($text, $TomlPattern).Value
    if ($table -and (ConvertTo-PlainPath $table).Contains((ConvertTo-PlainPath $Entry))) {
      Copy-Item $toml "$toml.virtualdj-mcp.bak" -Force
      [IO.File]::WriteAllText($toml, [regex]::Replace($text, $TomlPattern, '').TrimEnd() + "`n", (New-Object Text.UTF8Encoding $false))
      Write-Ok "Codex ($toml)"
    } elseif ($table) { Write-Warning "Codex: kept '$ServerName', because it starts another copy of the server ($toml)." }
  }
}

function Uninstall-Server {
  if (-not (Test-Path $InstallDir)) { Stop-Install "VirtualDJ MCP is not installed in $InstallDir. For another folder use -InstallDir or VIRTUALDJ_MCP_DIR." }
  $dir = (Resolve-Path $InstallDir).Path
  $package = Join-Path $dir 'package.json'
  # Never delete a folder that is not ours, or somebody's source code.
  $name = if (Test-Path $package) { (Get-Content $package -Raw | ConvertFrom-Json).name }
  if ($name -ne 'virtualdj-mcp') { Stop-Install "$dir does not hold VirtualDJ MCP. Nothing was removed." }
  if (Test-Path (Join-Path $dir '.git')) { Stop-Install "$dir is a source checkout. Nothing was removed. Delete it yourself." }

  if ($configureClients) {
    Write-Step 'Removing from MCP clients'
    Unregister-McpClients (Join-Path $dir 'dist\index.js')
  }

  Write-Step "Removing $dir"
  $output = Join-Path $dir 'output'
  $keepOutput = [bool](Get-ChildItem $output -Recurse -File -Force -ErrorAction SilentlyContinue | Where-Object { $_.Name -ne '.gitkeep' })
  try {
    Get-ChildItem $dir -Force | Where-Object { -not ($keepOutput -and $_.Name -eq 'output') } | Remove-Item -Recurse -Force
    if (-not $keepOutput) { Remove-Item $dir -Recurse -Force }
  } catch { Stop-Install "Some files are in use. Quit your AI clients and run this again. ($_)" }

  Write-Host ''
  Write-Host 'VirtualDJ MCP was removed. Restart your AI clients.' -ForegroundColor Green
  if ($keepOutput) { Write-Host "Kept, because it has files: $output" }
  Write-Host 'Not touched: your music, VirtualDJ and its settings, Node.js, pnpm, and the .virtualdj-mcp.bak copies of client configs.'
}

if ($Uninstall -or $env:VIRTUALDJ_MCP_UNINSTALL -eq '1') {
  Uninstall-Server
  return
}

[Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12

# ---------------------------------------------------------------- prerequisites
function Refresh-Path {
  $paths = @(
    [System.Environment]::GetEnvironmentVariable('Path', 'Machine'),
    [System.Environment]::GetEnvironmentVariable('Path', 'User'),
    (Join-Path $env:USERPROFILE '.local\bin'),
    (Join-Path $env:ProgramFiles 'Git\cmd'),
    (Join-Path $env:ProgramFiles 'nodejs'),
    (Join-Path $env:APPDATA 'npm'),
    (Join-Path $env:LOCALAPPDATA 'pnpm')
  ) | Where-Object { $_ -and ((Test-Path $_ -ErrorAction SilentlyContinue) -or ($_ -match ';')) }
  $env:Path = ($paths -join ';')
}

function Install-WithWinget([string]$PackageId, [string]$DisplayName) {
  if (-not (Get-Command winget -ErrorAction SilentlyContinue)) { return $false }
  Write-Step "Installing $DisplayName via winget ($PackageId)"
  winget install --id=$PackageId -e --accept-package-agreements --accept-source-agreements
  Refresh-Path
  return ($LASTEXITCODE -eq 0)
}

Write-Step 'Checking Node.js'
$node = Get-Command node -ErrorAction SilentlyContinue
if (-not $node) {
  [void](Install-WithWinget 'OpenJS.NodeJS.LTS' 'Node.js LTS')
  $node = Get-Command node -ErrorAction SilentlyContinue
}
if (-not $node) { Stop-Install 'Node.js 20+ is required and could not be auto-installed: https://nodejs.org (or: winget install OpenJS.NodeJS.LTS)' }
$nodeVersion = (& node -v).TrimStart('v')
if ([int]($nodeVersion.Split('.')[0]) -lt 20) {
  Write-Step "Node.js $nodeVersion is older than 20; installing Node.js LTS"
  [void](Install-WithWinget 'OpenJS.NodeJS.LTS' 'Node.js LTS')
  $nodeVersion = (& node -v).TrimStart('v')
  if ([int]($nodeVersion.Split('.')[0]) -lt 20) { Stop-Install "Node.js 20+ is required (found $nodeVersion)" }
}
Write-Ok "node $nodeVersion"

Write-Step 'Checking pnpm'
if (-not (Get-Command pnpm -ErrorAction SilentlyContinue)) {
  try { & corepack enable 2>$null | Out-Null } catch { }
  Refresh-Path
}
if (-not (Get-Command pnpm -ErrorAction SilentlyContinue)) {
  [void](Install-WithWinget 'pnpm.pnpm' 'pnpm')
}
if (-not (Get-Command pnpm -ErrorAction SilentlyContinue) -and (Get-Command npm -ErrorAction SilentlyContinue)) {
  Write-Step 'Installing pnpm via npm'
  npm install -g pnpm
  Refresh-Path
}
if (-not (Get-Command pnpm -ErrorAction SilentlyContinue)) { Stop-Install 'pnpm is required: run "corepack enable" as administrator or see https://pnpm.io/installation' }
Write-Ok ("pnpm " + (& pnpm -v))

# ---------------------------------------------------------------- download
$tmp = Join-Path ([IO.Path]::GetTempPath()) ("virtualdj-mcp-" + [guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Force $tmp | Out-Null
try {
  if ($Archive) {
    $zip = (Resolve-Path $Archive).Path
    Write-Step "Using local archive $zip"
  } else {
    Write-Step 'Finding release'
    $api = if ($Version) { "https://api.github.com/repos/$Repo/releases/tags/v$($Version.TrimStart('v'))" } else { "https://api.github.com/repos/$Repo/releases/latest" }
    $headers = @{ 'User-Agent' = 'virtualdj-mcp-installer'; Accept = 'application/vnd.github+json' }
    # Anonymous API calls are limited to 60/hour per IP (shared CI runners and office NATs hit that).
    # Use a token when one is set; it is sent only to api.github.com.
    $token = if ($env:GITHUB_TOKEN) { $env:GITHUB_TOKEN } else { $env:GH_TOKEN }
    if ($token) { $headers.Authorization = "Bearer $token" }
    try { $rel = Invoke-RestMethod -Uri $api -Headers $headers }
    catch {
      $msg = "$_"
      if ($msg -match 'rate limit') { Stop-Install 'GitHub API rate limit reached for this network. Wait an hour, or set GITHUB_TOKEN and run again.' }
      if ($msg -match 'Not Found') { Stop-Install "No release found$(if ($Version) { " for version $Version" })." }
      throw
    }
    $asset = $rel.assets | Where-Object { $_.name -like 'virtualdj-mcp-*.zip' } | Select-Object -First 1
    if (-not $asset) {
      # Releases made before the CD workflow carry no prebuilt zip: build from the source archive.
      Write-Step "$($rel.tag_name) has no prebuilt package; downloading source to build locally"
      $asset = [pscustomobject]@{ name = "source-$($rel.tag_name).zip"; browser_download_url = $rel.zipball_url }
      $fromSource = $true
    }
    $zip = Join-Path $tmp $asset.name
    Write-Step "Downloading $($asset.name) ($($rel.tag_name))"
    Invoke-WebRequest -Uri $asset.browser_download_url -OutFile $zip -UseBasicParsing
    $sumAsset = $rel.assets | Where-Object { $_.name -eq "$($asset.name).sha256" } | Select-Object -First 1
    if ($sumAsset) {
      # GitHub serves .sha256 assets as application/octet-stream, for which Windows PowerShell 5.1
      # returns .Content as byte[] (splitting that yields numbers, not the hash). Decode explicitly.
      $sumContent = (Invoke-WebRequest -Uri $sumAsset.browser_download_url -UseBasicParsing).Content
      if ($sumContent -is [byte[]]) { $sumContent = [Text.Encoding]::ASCII.GetString($sumContent) }
      $expected = ([string]$sumContent).Trim() -split '\s+' | Select-Object -First 1
      if ($expected -notmatch '^[0-9a-fA-F]{64}$') { Stop-Install "Could not read the checksum for $($asset.name)" }
      $actual = (Get-FileHash $zip -Algorithm SHA256).Hash.ToLower()
      if ($expected.ToLower() -ne $actual) { Stop-Install "Checksum mismatch for $($asset.name)" }
      Write-Ok 'checksum verified'
    }
  }

  Write-Step 'Extracting'
  $extract = Join-Path $tmp 'x'
  Expand-Archive -Path $zip -DestinationPath $extract -Force
  $src = Get-ChildItem $extract -Directory | Select-Object -First 1
  if (-not $src) { Stop-Install 'Archive is empty' }
  if (-not (Test-Path (Join-Path $src.FullName 'dist\index.js'))) {
    if (-not (Test-Path (Join-Path $src.FullName 'package.json'))) { Stop-Install 'Archive contains neither dist\index.js nor package.json' }
    Write-Step 'Building from source (pnpm install + build)'
    Push-Location $src.FullName
    try {
      $env:CI = 'true'
      & pnpm install --frozen-lockfile --ignore-scripts; if ($LASTEXITCODE -ne 0) { Stop-Install 'pnpm install failed' }
      & pnpm build; if ($LASTEXITCODE -ne 0) { Stop-Install 'pnpm build failed' }
      Remove-Item node_modules -Recurse -Force
    } finally { Pop-Location }
    $fromSource = $true
  }

  # ---------------------------------------------------------------- install / upgrade
  Write-Step "Installing to $InstallDir"
  New-Item -ItemType Directory -Force $InstallDir | Out-Null
  # Replace program files; keep user data (.env, output, logs).
  $keep = @('.env', 'output', 'logs', 'node_modules')
  Get-ChildItem $InstallDir -Force | Where-Object { $keep -notcontains $_.Name } | Remove-Item -Recurse -Force
  Get-ChildItem $src.FullName -Force | Where-Object { -not (($_.Name -eq 'output' -or $_.Name -eq 'logs') -and (Test-Path (Join-Path $InstallDir $_.Name))) } |
    Copy-Item -Destination $InstallDir -Recurse -Force

  Push-Location $InstallDir
  try {
    $env:CI = 'true'  # non-interactive pnpm
    & pnpm install --prod --frozen-lockfile --ignore-scripts
    if ($LASTEXITCODE -ne 0) { Stop-Install 'pnpm install failed' }
  } finally { Pop-Location }

  if (-not (Test-Path (Join-Path $InstallDir '.env'))) { Copy-Item (Join-Path $InstallDir '.env.example') (Join-Path $InstallDir '.env') }

  $entry = Join-Path $InstallDir 'dist\index.js'
  # Check the build loads (syntax/deps) without starting the stdio server.
  & node -e "import(process.argv[1]).catch(e=>{console.error(e);process.exit(1)})" "file:///$((Join-Path $InstallDir 'dist\config\index.js') -replace '\\','/')"
  if ($LASTEXITCODE -ne 0) { Stop-Install 'The installed server does not load' }
  $installed = (Get-Content (Join-Path $InstallDir 'package.json') -Raw | ConvertFrom-Json).version
  Write-Ok "VirtualDJ MCP $installed$(if ($fromSource) { ' (built from source)' })"

  # ---------------------------------------------------------------- MCP clients
  if ($configureClients) {
    Write-Step 'Registering with MCP clients'
    $configured = Register-McpClients $entry
    Write-Host "  Configured: $($configured -join ', '). Fully quit and reopen them to load VirtualDJ MCP."
  } else {
    Write-Step 'Add this to your MCP client config (e.g. %APPDATA%\Claude\claude_desktop_config.json):'
    $server = [pscustomobject]@{ command = 'node'; args = @($entry); env = [pscustomobject]@{ VIRTUALDJ_ADAPTER = 'auto' } }
    Write-Host ([pscustomobject]@{ mcpServers = [pscustomobject]@{ 'virtualdj' = $server } } | ConvertTo-Json -Depth 10)
  }

  Write-Host ''
  Write-Host "VirtualDJ MCP installed in $InstallDir" -ForegroundColor Green
  Write-Host 'Next: turn on the Network Control plugin in VirtualDJ (needs a Pro license). See docs\INSTALLATION.md.'
  Write-Host "Check the setup with: powershell -ExecutionPolicy Bypass -File `"$InstallDir\scripts\diagnostics.ps1`""
} finally {
  Remove-Item $tmp -Recurse -Force -ErrorAction SilentlyContinue
}
