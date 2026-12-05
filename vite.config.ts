import tailwindcss from '@tailwindcss/vite';
import adapter from '@sveltejs/adapter-static';
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vite';

export default defineConfig({
	server: {
		// The Rust / Android builds write thousands of files under src-tauri/
		// (target/, gen/): watching them made the dev server reload the page
		// endlessly and burn CPU. Native packages land in dist/.
		watch: { ignored: ['**/src-tauri/**', '**/dist/**'] }
	},
	plugins: [
		tailwindcss(),
		sveltekit({
			compilerOptions: {
				// Force runes mode for the project, except for libraries.
				runes: ({ filename }) => (filename.split(/[/\\]/).includes('node_modules') ? undefined : true)
			},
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











