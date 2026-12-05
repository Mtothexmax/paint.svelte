# Builds the Linux packages (.deb, .rpm, .AppImage) of the Tauri app in a
# container — no GitHub Actions needed. Works with Podman (preferred) or
# Docker; on Windows both need WSL 2.
#
#   pwsh scripts/build-linux.ps1          # → dist/linux/*.deb|*.rpm|*.AppImage
#
# Cargo / npm caches live in named volumes, so rebuilds are fast.
param(
	[string]$Image = 'paint-tauri-linux'
)
$ErrorActionPreference = 'Stop'
$repo = Resolve-Path (Join-Path $PSScriptRoot '..')

$engine = @('podman', 'docker') | Where-Object { Get-Command $_ -ErrorAction SilentlyContinue } | Select-Object -First 1
if (-not $engine) {
	throw 'Neither podman nor docker found. Install Podman (winget install RedHat.Podman) or Docker Desktop; both need WSL 2 (wsl --install).'
}
Write-Host "Using $engine" -ForegroundColor Cyan

& $engine build -t $Image -f (Join-Path $repo 'packaging/linux/Containerfile') $repo
if ($LASTEXITCODE -ne 0) { throw 'image build failed' }

$out = Join-Path $repo 'dist/linux'
New-Item -ItemType Directory -Force $out | Out-Null

& $engine run --rm `
	-v "${repo}:/src:ro" `
	-v "${out}:/out" `
	-v paint-cargo-registry:/usr/local/cargo/registry `
	-v paint-npm-cache:/root/.npm `
	$Image
if ($LASTEXITCODE -ne 0) { throw 'container build failed' }

Write-Host "Packages in $out" -ForegroundColor Green
Get-ChildItem $out
