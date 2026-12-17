<div align="center">

<img src="static/favicon.svg" alt="" width="96" height="96" />

# Paint

**A fast, free image editor that runs in your browser — and as a desktop and Android app.**

### [▶ Open Paint in your browser](https://mtothexmax.github.io/paint.svelte/)

No install, no account. Your images never leave your device.

[Download for Windows, macOS, Linux & Android](https://github.com/Mtothexmax/paint.svelte/releases/latest) ·
[Privacy policy](PRIVACY.md)

<img src=".github/assets/screenshot-editor.png" alt="Paint editing a sunset photo with a title layer" width="900" />

</div>

## What it can do

- 🖌️ **Paint and draw** – paintbrush, pencil, eraser, fill, gradient, clone stamp, recolor, line/curve, shapes and text.
- 🗂️ **Layers** – blend modes, opacity and live layer effects like drop shadow, outline, bevel and glow.
- ✂️ **Selections** – rectangle, ellipse, lasso and Magic Wand; move and transform selected pixels.
- 🎚️ **Adjustments** – Curves, Levels, Hue/Saturation, Exposure, Highlights/Shadows, CLAHE and more.
- ✨ **Effects** – blurs, distortions, noise reduction (including BM3D), sharpening, Content-Aware Fill and more, all with live preview.
- 🧩 **Plugins** – more than 20 extra effects such as dithering, halftone, grid warp and effect chains, and you can add your own: a plugin is one small file, a shader or a script with its own window ([how to write one](PLUGINS.md)).
- 📄 **Documents and scans** – remove shadows from photographed pages and turn them into clean black and white (Sauvola, Niblack, Bradley, adaptive and global thresholding).
- 🤖 **Optional AI tools** – background removal, document shadow removal and upscaling, running locally on your graphics card or CPU.
- ⚡ **Fast** – demanding filters run on the GPU (WebGPU) where available and fall back to the CPU automatically.
- 🌍 **English and German** – follows the browser or system, changeable in the settings.
- ⌨️ **Your own shortcuts** – every command can get another key.
- 💾 **Picks up where you left off** – open images are restored after a reload or restart.

<div align="center">
<img src=".github/assets/screenshot-document.png" alt="A photographed page turned into clean black and white" width="900" />
</div>

## Privacy

Everything is processed on your device. There are no accounts, ads, analytics or cookies. The app only goes online to load itself (web version) and, when you use an AI tool, to download that model once from Hugging Face. Every model is checked against a pinned SHA-256 checksum before it is used. Details: [PRIVACY.md](PRIVACY.md).

## Install

| Platform | Get it |
|---|---|
| Any browser | [mtothexmax.github.io/paint.svelte](https://mtothexmax.github.io/paint.svelte/) |
| Windows | `.msi` or `-setup.exe` from the [latest release](https://github.com/Mtothexmax/paint.svelte/releases/latest) |
| macOS | `.dmg` (universal) from the [latest release](https://github.com/Mtothexmax/paint.svelte/releases/latest) |
| Linux | `.deb`, `.rpm` or `.AppImage` from the [latest release](https://github.com/Mtothexmax/paint.svelte/releases/latest) |
| Android | `.apk` from the [latest release](https://github.com/Mtothexmax/paint.svelte/releases/latest) |

The desktop and Android apps are built with [Tauri](https://tauri.app) from the same code as the web app.

## Development

Requires [Node.js](https://nodejs.org) 22.

```bash
npm install
npm run dev
```

Then open the URL Vite prints. Type checks: `npm run check`, tests: `npm test` and `npm run test:e2e`. Texts and translations: [I18N.md](I18N.md).

Native apps (needs [Rust](https://rustup.rs) and the [Tauri prerequisites](https://tauri.app/start/prerequisites/)):

```bash
npx tauri dev
npx tauri build
```

Pushing a `release/*` branch builds all installers on GitHub Actions and attaches them to a GitHub release — see [.github/workflows/release.yml](.github/workflows/release.yml) and [packaging/README.md](packaging/README.md).

Built with [Svelte](https://svelte.dev) 5 / SvelteKit, [PixiJS](https://pixijs.com), WebGPU compute shaders, [ONNX Runtime Web](https://onnxruntime.ai) and Tauri 2.

## License

[MIT](LICENSE)

The tool icons are redrawn after the icon pack of [paint.js](https://github.com/LabyStudio/paintdotjs) (© LabyStudio, [MIT](src/lib/assets/tools/LICENSE.txt)).
