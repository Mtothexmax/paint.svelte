# Packs the built Tauri app (src-tauri/target/release/Paint.svelte.exe) into an
# MSIX for the Microsoft Store. The Store signs MSIX uploads itself, so the
# package stays unsigned here.
#
#   pwsh scripts/build-msix.ps1 -IdentityName ... -Publisher "CN=..." -PublisherDisplayName ...
#
# Identity values: Partner Center → Product management → Product identity.
# Output: dist/msix/Paint_<version>_x64.msix
param(
  [Parameter(Mandatory = $true)] [string] $IdentityName,
  [Parameter(Mandatory = $true)] [string] $Publisher,
  [Parameter(Mandatory = $true)] [string] $PublisherDisplayName,
  [string] $Exe = 'src-tauri/target/release/Paint.svelte.exe'
)
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root

# Store versions are a.b.c.0 (the last part is reserved for the Store).
$version = (Get-Content src-tauri/tauri.conf.json -Raw | ConvertFrom-Json).version
$msixVersion = "$version.0"

$makeappx = Get-ChildItem "${env:ProgramFiles(x86)}\Windows Kits\10\bin\*\x64\makeappx.exe" |
  Sort-Object FullName -Descending | Select-Object -First 1
if (-not $makeappx) { throw 'makeappx.exe not found (install the Windows 10/11 SDK).' }

$stage = Join-Path $root 'dist/msix/stage'
if (Test-Path $stage) { Remove-Item -Recurse -Force $stage }
New-Item -ItemType Directory -Force -Path "$stage/Assets" | Out-Null
Copy-Item $Exe "$stage/Paint.svelte.exe"
Copy-Item packaging/msix/Assets/* "$stage/Assets/"

$escape = { param($s) [System.Security.SecurityElement]::Escape($s) }
(Get-Content packaging/msix/AppxManifest.xml -Raw) `
  -replace '\{\{IDENTITY_NAME\}\}', (& $escape $IdentityName) `
  -replace '\{\{PUBLISHER\}\}', (& $escape $Publisher) `
  -replace '\{\{PUBLISHER_DISPLAY_NAME\}\}', (& $escape $PublisherDisplayName) `
  -replace '\{\{VERSION\}\}', $msixVersion |
  Set-Content -Encoding utf8 "$stage/AppxManifest.xml"

$out = Join-Path $root "dist/msix/Paint_${version}_x64.msix"
if (Test-Path $out) { Remove-Item -Force $out }
& $makeappx.FullName pack /d $stage /p $out /o
if ($LASTEXITCODE -ne 0) { throw "makeappx failed ($LASTEXITCODE)" }
Write-Host "MSIX: $out"
