import type { Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { expect, test } from './app';

const run = (app: Page, id: string) =>
	app.evaluate(async (id) => void (await window.kit.lib('services/commandRegistry.ts')).commands.run(id), id);
const saveJpg = async (app: Page) => {
	const waiting = app.waitForEvent('download');
	await run(app, 'file.saveJpg');
	return readFileSync(await (await waiting).path());
};
const isJpeg = (file: Buffer) => file.subarray(0, 3).toString('hex') === 'ffd8ff';

/** The test kit is gone after a reload. */
const settingsAfterReload = (app: Page) =>
	app.waitForFunction(() => !!document.querySelector('canvas')).then(() =>
		app.evaluate(async () => {
			const { commands } = await import(/* @vite-ignore */ '/paint.svelte/src/lib/services/commandRegistry.ts' as string);
			commands.run('file.settings');
		})
	);

test('JPEG files are saved at once with the quality from the settings', async ({ app }) => {
	await app.evaluate(() => window.kit.noise(400, 300));
	const normal = await saveJpg(app);
	expect(isJpeg(normal)).toBe(true);

	await run(app, 'file.settings');
	await expect(app.getByRole('checkbox', { name: 'Always save with this quality' })).toBeChecked();
	const quality = app.getByRole('dialog').locator('input:not([type="checkbox"])').first();
	await expect(quality).toHaveValue('92');
	await quality.dblclick();
	await app.keyboard.type('30');
	await app.keyboard.press('Enter');
	await app.getByRole('button', { name: 'Close', exact: true }).last().click();
	const small = await saveJpg(app);
	expect(isJpeg(small)).toBe(true);
	expect(small.length).toBeLessThan(normal.length / 2);
	await expect(app.getByRole('dialog')).toHaveCount(0);

	// Still so after a restart.
	await app.reload();
	await settingsAfterReload(app);
	await expect(app.getByRole('dialog').locator('input:not([type="checkbox"])').first()).toHaveValue('30');
});
test('without the fixed quality a window asks, with preview and file size', async ({ app }) => {
	await app.evaluate(() => window.kit.noise(1200, 900));
	await run(app, 'file.settings');
	await app.getByRole('checkbox', { name: 'Always save with this quality' }).uncheck();
	await app.getByRole('button', { name: 'Close', exact: true }).last().click();

	const dirty = () => app.evaluate(async () => (await window.kit.lib('core/document/registry.ts')).documentRegistry.active.modified);
	await run(app, 'file.saveJpg');
	const ask = app.getByRole('dialog', { name: 'Save as JPEG' });
	await expect(ask.locator('img[src^="blob:"]')).toBeVisible();
	if (process.env.SHOTS) await app.screenshot({ path: `${process.env.SHOTS}-ask.png` });
	// Cancelled: nothing is written, the picture stays unsaved.
	await app.keyboard.press('Escape');
	await expect(ask).toHaveCount(0);
	expect(await dirty()).toBe(true);

	await run(app, 'file.saveJpg');
	const size = ask.locator('.jq-size strong');
	await expect(size).toHaveText(/\d/);
	const before = await size.textContent();
	await ask.locator('input').first().dblclick();
	await app.keyboard.type('20');
	await expect(size).not.toHaveText(before!);
	await expect(size).not.toHaveClass(/old/);
	const shown = await ask.locator('img[src^="blob:"]').evaluate(async (img: HTMLImageElement) => (await (await fetch(img.src)).blob()).size);
	const waiting = app.waitForEvent('download');
	await ask.getByRole('button', { name: 'Save', exact: true }).click();
	const file = readFileSync(await (await waiting).path());
	expect(isJpeg(file)).toBe(true);
	expect(file.length).toBe(shown);
	await expect.poll(dirty).toBe(false);
});
