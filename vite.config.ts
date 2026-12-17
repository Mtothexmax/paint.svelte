import { paraglideVitePlugin } from '@inlang/paraglide-js';
import tailwindcss from '@tailwindcss/vite';
import adapter from '@sveltejs/adapter-static';
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vite';
import { readFileSync } from 'node:fs';

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf-8')) as { version: string };

/** Translations: messages/<locale>.json → src/lib/paraglide (see I18N.md). */
const translations = () =>
	paraglideVitePlugin({
		project: './project.inlang',
		outdir: './src/lib/paraglide',
		strategy: ['localStorage', 'preferredLanguage', 'baseLocale'],
		emitTsDeclarations: true
	});

export default defineConfig({
	// App version for Settings ▸ About (from package.json).
	define: { __APP_VERSION__: JSON.stringify(pkg.version) },
	server: {
		// The Rust / Android builds write thousands of files under src-tauri/
		// (target/, gen/): watching them made the dev server reload the page
		// endlessly and burn CPU. Native packages land in dist/.
		watch: { ignored: ['**/src-tauri/**', '**/dist/**'] }
	},
	// Workers are built on their own and do not get the plugins below.
	worker: { format: 'es', plugins: () => [translations()] },
	plugins: [
		translations(),
		tailwindcss(),
		sveltekit({
			compilerOptions: {
				// Force runes mode for the project, except for libraries.
				runes: ({ filename }) => (filename.split(/[/\\]/).includes('node_modules') ? undefined : true)
			},
			// Registered by hand (platform/offline.ts): only for the website.
			serviceWorker: { register: false },
			// Small stylesheets go into the page: about 20 requests fewer.
			inlineStyleThreshold: 6000,
			// GitHub Pages project site -> app lives under the repo base path.
			// Tauri (it sets TAURI_ENV_* for its before-dev/build commands)
			// serves the app from the root of its own origin instead.
			paths: { base: process.env.TAURI_ENV_PLATFORM ? '' : '/paint.svelte' },
			// `fallback` is optional in adapter-static 3.x (`fallback?: string`);
			// passing `null` fails the type check. Omitting it means the same
			// thing — no SPA fallback page is generated.
			adapter: adapter({ pages: 'build', assets: 'build', precompress: false, strict: false })
		})
	]
});











