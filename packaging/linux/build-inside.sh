#!/usr/bin/env bash
# Runs INSIDE the Linux build container (see Containerfile).
# /src  = the repository (mounted read-only)
# /out  = where the finished packages are copied to (mounted read-write)
set -euo pipefail

echo "== copying sources (without host node_modules / build output)"
mkdir -p /work/app
tar -C /src \
	--exclude=./node_modules \
	--exclude=./src-tauri/target \
	--exclude=./src-tauri/gen \
	--exclude=./build \
	--exclude=./.svelte-kit \
	--exclude=./docs \
	--exclude=./.git \
	--exclude=./.workbuddy-ai \
	-cf - . | tar -C /work/app -xf -
cd /work/app

echo "== npm ci"
npm ci --no-audit --no-fund

echo "== tauri build (deb, rpm, appimage)"
npx tauri build --bundles deb,rpm,appimage

echo "== collecting packages"
mkdir -p /out
find src-tauri/target/release/bundle -maxdepth 2 -type f \
	\( -name '*.deb' -o -name '*.rpm' -o -name '*.AppImage' \) -exec cp -v {} /out/ \;
echo "== done"
