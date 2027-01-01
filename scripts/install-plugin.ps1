<# Installs the plugin for VirtualDJ versions before 2023 (build it first with build-plugin.ps1), or removes it.
   Close VirtualDJ first. Writes the same new password to the plugin's settings and to this project's .env. #>
param([int]$Port = 8082, [string]$VirtualDJFolder = (Join-Path ([Environment]::GetFolderPath('MyDocuments')) 'VirtualDJ'), [switch]$Uninstall)
. "$PSScriptRoot\common.ps1"
if (Get-Process 'virtualdj*' -ErrorAction SilentlyContinue) { Write-Fail 'Close VirtualDJ first'; exit 1 }
$folder = Join-Path $VirtualDJFolder 'Plugins\AutoStart'
$dll = Join-Path $folder 'VirtualDJMCP.dll'
$ini = Join-Path $folder 'VirtualDJMCP.ini'
if ($Uninstall) {
  Remove-Item $dll, $ini -ErrorAction SilentlyContinue
  Write-Ok "Removed the plugin from $folder. Remove VIRTUALDJ_URL and VIRTUALDJ_PASSWORD from .env too."
  exit 0
}
$built = Join-Path $ProjectRoot 'dist\plugin\VirtualDJMCP.dll'
if (-not (Test-Path $built)) { Write-Fail 'The plugin is not built. Run scripts\build-plugin.ps1'; exit 1 }
if (-not (Test-Path (Join-Path $VirtualDJFolder 'Plugins'))) { Write-Fail "$VirtualDJFolder is not a VirtualDJ folder. Start VirtualDJ once, or pass -VirtualDJFolder"; exit 1 }
New-Item -ItemType Directory -Force $folder | Out-Null
$bytes = New-Object byte[] 24
$random = [Security.Cryptography.RandomNumberGenerator]::Create()
$random.GetBytes($bytes); $random.Dispose()
$password = -join ($bytes | ForEach-Object { $_.ToString('x2') })
Copy-Item $built $dll -Force
$utf8 = New-Object Text.UTF8Encoding $false
[IO.File]::WriteAllText($ini, "[server]`r`nport=$Port`r`npassword=$password`r`n", $utf8)
$envFile = Join-Path $ProjectRoot '.env'
$lines = @(if (Test-Path $envFile) { [IO.File]::ReadAllLines($envFile) | Where-Object { $_ -notmatch '^\s*VIRTUALDJ_(URL|PASSWORD)\s*=' } })
[IO.File]::WriteAllLines($envFile, [string[]]($lines + "VIRTUALDJ_URL=http://127.0.0.1:$Port" + "VIRTUALDJ_PASSWORD=$password"), $utf8)
Write-Ok "Installed in $folder. Start VirtualDJ. The address and password are in .env"
