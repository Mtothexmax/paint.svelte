# Native apps (Tauri v2)

The editor is a static SvelteKit app; Tauri wraps it in a native window
(Windows, Linux, macOS) or an Android app. The web build for GitHub Pages is
unchanged — `vite.config.ts` only drops the `/paint.svelte` base path when
Tauri runs the build (it sets `TAURI_ENV_*`).

| Target  | Where it builds                        | Command                               | Output |
|---------|----------------------------------------|---------------------------------------|--------|
| Windows | Windows (MSVC + WebView2)              | `npm run tauri build`                 | `src-tauri/target/release/bundle/{msi,nsis}/` |
| Android | Windows/Linux/macOS with SDK + NDK     | `npm run tauri android build -- --apk` | `src-tauri/gen/android/app/build/outputs/apk/` |
| Linux   | any OS with Podman/Docker (container)  | `pwsh scripts/build-linux.ps1`        | `dist/linux/*.deb, *.rpm, *.AppImage` |
| macOS   | **only on macOS** (Apple toolchain)    | `npm run tauri build` on a Mac        | `src-tauri/target/release/bundle/{macos,dmg}/` |

## Windows

Needs Rust (`rustup`), Visual Studio C++ build tools and WebView2 (preinstalled
on Windows 11).

```powershell
npm run tauri build          # release installer (MSI + NSIS setup.exe)
npm run tauri dev            # live-reloading dev window (vite on :5181)
```

The window opens with `"focus": false` (tauri.conf.json). With focus on,
WebView2 grabs keyboard focus while the window is still being created, and when
the window isn't foreground yet (e.g. launched from the Start menu, which is
still closing) Windows plays its "ding". Without it the window is activated the
normal way: the first click or Alt+Tab focuses the editor.

## Android

Needs the Android SDK + NDK and the Rust Android targets
(`rustup target add aarch64-linux-android armv7-linux-androideabi i686-linux-android x86_64-linux-android`).

```powershell
$env:ANDROID_HOME = "$env:LOCALAPPDATA\Android\Sdk"
$env:NDK_HOME     = "$env:ANDROID_HOME\ndk\<version>"
npm run tauri android build -- --apk --debug          # debug-signed, installable
npm run tauri android build -- --apk                   # release (needs signing)
adb install -r src-tauri/gen/android/app/build/outputs/apk/universal/debug/app-universal-debug.apk
```

The generated Gradle project lives in `src-tauri/gen/android` (committed).

App icons come from `static/favicon.svg` (`npx tauri icon static/favicon.svg`).
The Android launcher icons in `gen/android/app/src/main/res/mipmap-*` are
copies of `src-tauri/icons/android/`; the adaptive-icon foreground is the logo
scaled to 54 % of the 108 dp layer (launchers crop to the inner 72 dp), on a
`#1B1D22` background.

## Linux (container)

`packaging/linux/Containerfile` is a Debian image with Rust, Node and the
WebKitGTK 4.1 stack. `scripts/build-linux.ps1` builds the image, copies the
repository into a container (without the host's `node_modules`), runs
`tauri build` and writes the packages to `dist/linux/`. Works with Podman or
Docker; on Windows both need WSL 2:

```powershell
wsl --install                       # once, admin + reboot
winget install RedHat.Podman        # or Docker Desktop
podman machine init; podman machine start
pwsh scripts/build-linux.ps1
```

## macOS

Apple's toolchain (Xcode / `codesign` / `hdiutil`) only runs on macOS, and
there is no supported way to cross-build a Tauri `.app` from Windows or a
Linux container. Build on a Mac (`npm run tauri build`) or on a macOS CI
runner.
