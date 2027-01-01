<# Compiles the plugin for VirtualDJ versions before 2023 to dist\plugin\VirtualDJMCP.dll.
   Needs Visual Studio 2019 or later, or its Build Tools, with "Desktop development with C++".
   -Platform x86 is for 32-bit VirtualDJ such as 2018, x64 for 64-bit versions. #>
param([ValidateSet('x86', 'x64')][string]$Platform = 'x86')
. "$PSScriptRoot\common.ps1"
Write-Step "Compiling the plugin ($Platform)"
$vswhere = Join-Path ${env:ProgramFiles(x86)} 'Microsoft Visual Studio\Installer\vswhere.exe'
if (-not (Test-Path $vswhere)) { Write-Fail 'Visual Studio was not found'; exit 1 }
$vs = & $vswhere -latest -products * -requires Microsoft.VisualStudio.Component.VC.Tools.x86.x64 -property installationPath
if (-not $vs) { Write-Fail 'The C++ compiler is not installed in Visual Studio'; exit 1 }
$out = Join-Path $ProjectRoot 'dist\plugin'
New-Item -ItemType Directory -Force $out | Out-Null
$src = Join-Path $ProjectRoot 'virtualdj-scripts'
$vcvars = Join-Path $vs 'VC\Auxiliary\Build\vcvarsall.bat'
$arch = if ($Platform -eq 'x86') { 'x64_x86' } else { 'x64' }
$cl = "cl /nologo /std:c++17 /O2 /MT /EHsc /W4 /WX /wd4100 /DUNICODE /D_UNICODE /Fo`"$out\\`" /Fe`"$out\VirtualDJMCP.dll`" /LD `"$src\plugin.cpp`" /link /DEF:`"$src\plugin.def`" /DYNAMICBASE /NXCOMPAT ws2_32.lib version.lib"
$bat = Join-Path $out 'build.cmd'
"@echo off`r`nset `"PATH=%PATH%;$(Split-Path $vswhere)`"`r`ncall `"$vcvars`" $arch >nul`r`n$cl`r`n" | Set-Content $bat -Encoding Default
& $env:ComSpec /c $bat
$code = $LASTEXITCODE
Remove-Item $bat, (Join-Path $out '*.obj'), (Join-Path $out '*.exp'), (Join-Path $out '*.lib') -ErrorAction SilentlyContinue
if ($code) { Write-Fail 'The plugin did not compile'; exit 1 }
Write-Ok (Join-Path $out 'VirtualDJMCP.dll')
