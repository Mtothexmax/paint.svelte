import type { Page } from '@playwright/test';
import { expect, test as base } from './app';

/** Pretends to be the installed app and answers for GitHub. */
const test = base.extend<{ kind: string; latest: string; asked: string[] }>({
	kind: ['setup', { option: true }],
	latest: ['v99.0.1', { option: true }],
	asked: async ({ page, kind, latest }, use) => {
		const asked: string[] = [];
		await page.route('https://api.github.com/**', (route) => {
			asked.push(route.request().url());
			return route.fulfill({
				json: {
					tag_name: latest,
					html_url: `https://github.com/Mtothexmax/paint.svelte/releases/tag/${latest}`,
					assets: [{ name: 'paint.svelte_99_x64-setup.exe', browser_download_url: 'https://example.test/setup.exe', digest: `sha256:${'a'.repeat(64)}` }]
				},
				headers: { 'access-control-allow-origin': '*' }
			});
		});
		await page.addInitScript((kind) => {
			const w = window as unknown as { calls: unknown[]; __TAURI_INTERNALS__: unknown };
			w.calls = [];
			if (kind === 'web') return;
			w.__TAURI_INTERNALS__ = {
				transformCallback: () => 0,
				invoke: async (cmd: string, args: unknown) => {
					if (cmd === 'install_kind') return kind;
					if (cmd === 'take_open_paths') return [];
					if (cmd === 'install_update' || cmd === 'open_link') w.calls.push([cmd, args]);
					if (cmd === 'install_update') throw 'no network';
					return null;
				}
			};
		}, kind);
		await use(asked);
	}
});
const calls = (app: Page) => app.evaluate(() => (window as unknown as { calls: unknown[] }).calls);

test('a new version is offered and installed on request', async ({ asked, app }) => {
	const window = app.getByRole('dialog');
	await expect(window).toContainText('Paint.svelte 99.0.1 is available');
	if (process.env.SHOT) await app.screenshot({ path: process.env.SHOT });
	await app.getByRole('button', { name: 'Install now' }).click();
	await expect(window).toContainText('Could not install the update: no network');
	await app.getByRole('link', { name: 'Download it yourself' }).click();
	expect(await calls(app)).toEqual([
		['install_update', { url: 'https://example.test/setup.exe', checksum: 'a'.repeat(64) }],
		['open_link', { url: 'https://github.com/Mtothexmax/paint.svelte/releases/tag/v99.0.1' }]
	]);
	await app.getByRole('button', { name: 'Later' }).click();
	expect(asked).toHaveLength(1);
	// Once a day.
	await app.reload();
	await app.waitForTimeout(1500);
	expect(asked).toHaveLength(1);
});

test('skipped and switched off', async ({ asked, app }) => {
	await app.getByRole('button', { name: 'Skip this version' }).click();
	const start = (change: object) =>
		app.evaluate(async (change) => {
			const { getSettings, saveSettings } = await window.kit.lib('services/settingsService.ts');
			saveSettings('updates', { ...getSettings('updates', {}), lastCheck: 0, ...change });
			await (await window.kit.lib('services/updateService.ts')).checkAtStart();
		}, change);
	await start({});
	expect(asked).toHaveLength(2);
	await expect(app.getByRole('dialog')).toHaveCount(0);
	await start({ skip: '', auto: false });
	expect(asked).toHaveLength(2);
	// Asking by hand finds it all the same.
	await app.evaluate(async () => (await window.kit.lib('services/dialogService.ts')).openDialog('settings'));
	await app.getByRole('button', { name: 'Check now' }).click();
	await expect(app.getByText('Paint.svelte 99.0.1')).toBeVisible();
});

test.describe('other installs', () => {
	test.use({ kind: 'manual' });
	test('open the download page', async ({ asked, app }) => {
		await app.getByRole('button', { name: 'Download', exact: true }).click();
		expect(asked).toHaveLength(1);
		expect(await calls(app)).toEqual([['open_link', { url: 'https://github.com/Mtothexmax/paint.svelte/releases/tag/v99.0.1' }]]);
	});
});
for (const kind of ['store', 'web'])
	test.describe(kind, () => {
		test.use({ kind });
		test('never asks', async ({ asked, app }) => {
			await app.waitForTimeout(1500);
			expect(asked).toHaveLength(0);
		});
	});
test.describe('the latest version', () => {
	test.use({ latest: 'v0.0.1' });
	test('shows no window', async ({ asked, app }) => {
		await expect.poll(() => asked.length).toBe(1);
		await app.waitForTimeout(500);
		await expect(app.getByRole('dialog')).toHaveCount(0);
	});
});
