import { defineConfig } from '@playwright/test';

// Tests in a real browser against the dev server (npm run test:e2e).
// Locally they use the installed Edge / Chrome, so nothing is downloaded;
// PW_CHANNEL= (empty) picks Playwright's own Chromium, as CI does.
const channel = process.env.PW_CHANNEL ?? (process.env.CI ? '' : process.platform === 'win32' ? 'msedge' : 'chrome');
const port = 5199;

export default defineConfig({
	testDir: 'tests/e2e',
	timeout: 180_000,
	workers: process.env.CI ? 1 : 2,
	reporter: process.env.CI ? 'github' : 'list',
	use: {
		baseURL: `http://localhost:${port}/paint.svelte/`,
		channel: channel || undefined,
		viewport: { width: 1280, height: 800 },
		locale: 'en-US',
		launchOptions: {
			// No graphics card in CI: WebGL 2 in software.
			args: process.env.CI || process.env.PW_SOFTWARE_GL ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : []
		}
	},
	webServer: {
		command: `npx vite dev --port ${port} --strictPort`,
		url: `http://localhost:${port}/paint.svelte/`,
		reuseExistingServer: !process.env.CI,
		timeout: 120_000
	}
});
