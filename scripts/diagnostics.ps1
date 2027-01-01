<# Checks the runtime, the build, the Claude Desktop config and the latest log. #>
. "$PSScriptRoot\common.ps1"
$ErrorActionPreference = 'Continue'

Write-Step 'Runtime'
Test-Node | Out-Null; Test-Pnpm | Out-Null
Write-Ok "Windows: $([Environment]::OSVersion.VersionString), PowerShell $($PSVersionTable.PSVersion)"

Write-Step 'VirtualDJ'
$keys = 'HKLM:\Software\Microsoft\Windows\CurrentVersion\Uninstall\*', 'HKLM:\Software\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall\*', 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\*'
$apps = @(Get-ItemProperty $keys -ErrorAction SilentlyContinue | Where-Object { $_.DisplayName -match '^VirtualDJ\b' -and $_.DisplayName -notmatch 'MCP' })
if (-not $apps) { Write-Warn2 'VirtualDJ is not installed' }
foreach ($app in $apps) {
  if ($app.DisplayName -match '(\d{4})' -and [int]$Matches[1] -lt 2023) { Write-Ok "$($app.DisplayName) ($($app.DisplayVersion)): needs this project's plugin, see docs\INSTALLATION.md#virtualdj-before-2023" }
  else { Write-Ok "$($app.DisplayName) ($($app.DisplayVersion))" }
}
if (Get-Process 'virtualdj*' -ErrorAction SilentlyContinue) { Write-Ok 'VirtualDJ is running' } else { Write-Warn2 'VirtualDJ is not running' }
$url = $env:VIRTUALDJ_URL
$envFile = Join-Path $ProjectRoot '.env'
if (-not $url -and (Test-Path $envFile)) { $url = (Get-Content $envFile | Where-Object { $_ -match '^VIRTUALDJ_URL=(.+)$' } | ForEach-Object { $Matches[1].Trim() } | Select-Object -Last 1) }
if (-not $url) { $url = 'http://127.0.0.1:80' }
try {
  $answer = Invoke-WebRequest "$($url.TrimEnd('/'))/query?script=get_version" -UseBasicParsing -TimeoutSec 5
  if ("$($answer.Headers['Content-Type'])" -match 'html') { Write-Warn2 "Another program answers at $url. Give the plugin a free port" } else { Write-Ok "The plugin answers at ${url}: $($answer.Content)" }
} catch {
  $status = if ($_.Exception.Response) { [int]$_.Exception.Response.StatusCode } else { 0 }
  if ($status -eq 401 -or $status -eq 403) { Write-Ok "The plugin answers at $url and asks for the password" }
  elseif ($status) { Write-Warn2 "$url answers HTTP $status, so it may be another program" }
  else { Write-Warn2 "Nothing answers at $url. Turn on the plugin (docs\INSTALLATION.md), or set VIRTUALDJ_URL" }
}

Write-Step 'Server'
$entry = Join-Path $ProjectRoot 'dist\index.js'
if (Test-Path $entry) { Write-Ok (& node $entry --version) } else { Write-Fail 'dist\index.js is missing - run: pnpm build' }

Write-Step 'Claude Desktop config'
$cfg = Join-Path $env:APPDATA 'Claude\claude_desktop_config.json'
if (Test-Path $cfg) {
  $server = (Get-Content $cfg -Raw | ConvertFrom-Json).mcpServers.'virtualdj'
  if ($server) { Write-Ok "virtualdj: $($server.args -join ' ')" } else { Write-Warn2 'No "virtualdj" server entry' }
} else { Write-Warn2 "$cfg not found" }

Write-Step 'Logs'
$latest = Get-ChildItem (Join-Path $ProjectRoot 'logs') -Filter '*.log' -ErrorAction SilentlyContinue | Sort-Object LastWriteTime -Descending | Select-Object -First 1
if ($latest) { Write-Ok $latest.FullName; Get-Content $latest.FullName -Tail 5 } else { Write-Warn2 'No logs yet' }
