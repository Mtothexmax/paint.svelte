import type { Page } from '@playwright/test';
import { expect, test } from './app';

const steps = (app: Page) =>
	app.evaluate(async () => {
		const { documentRegistry } = await window.kit.lib('core/document/registry.ts');
		return documentRegistry.active.history.labels().map((l: unknown) => (typeof l === 'string' ? l : (l as { label: string }).label));
	});
const selected = (app: Page) =>
	app.evaluate(async () => (await window.kit.lib('core/document/registry.ts')).documentRegistry.active.selection.active as boolean);
const tool = (app: Page) =>
	app.evaluate(async () => {
		const { activeToolId } = await window.kit.lib('state/ui.ts');
		let id = '';
		activeToolId.subscribe((v: string) => (id = v))();
		return id;
	});

test('default keys run their command once', async ({ app }) => {
	await app.evaluate(async () => void (await window.kit.noise(120, 90)));
	const before = (await steps(app)).length;
	await app.keyboard.press('Control+a');
	expect(await selected(app)).toBe(true);
	await app.keyboard.press('Backspace');
	await app.keyboard.press('Delete');
	await app.keyboard.press('Control+Shift+I');
	expect((await steps(app)).length).toBe(before + 4);
	await app.keyboard.press('Control+z');
	await app.keyboard.press('Control+z');
	await app.keyboard.press('Control+Shift+Z');
	await app.keyboard.press('Control+y');
	await app.keyboard.press('Control+d');
	expect(await selected(app)).toBe(false);
	await app.keyboard.press('b');
	expect(await tool(app)).toBe('brush');
});

test('own shortcuts: record, take over, keep, reset', async ({ app }) => {
	await app.evaluate(async () => {
		await window.kit.noise(120, 90);
		(await window.kit.lib('services/dialogService.ts')).openDialog('settings');
	});
	await app.getByRole('button', { name: 'Shortcuts', exact: true }).click();
	const keysOf = (name: string) => app.getByRole('button', { name: new RegExp(`^Shortcut of ${name}:`) });
	await expect(keysOf('Gaussian Blur')).toHaveText('—');
	if (process.env.SHOT) await app.screenshot({ path: process.env.SHOT });

	// Escape cancels the recording and leaves the window open.
	await keysOf('Eraser').click();
	await app.keyboard.press('Escape');
	await keysOf('Eraser').click();
	await app.keyboard.press('Enter');
	await expect(app.getByText('Enter has a fixed use')).toBeVisible();
	await app.keyboard.press('e');
	await expect(keysOf('Eraser')).toHaveText('E');

	// Ctrl+D moves from Deselect to the pencil.
	await keysOf('Pencil').click();
	await app.keyboard.press('Control+d');
	await expect(keysOf('Deselect')).toHaveText('—');
	await expect(app.getByText('no longer runs “Deselect”')).toBeVisible();

	await app.keyboard.press('Escape');
	await expect(app.getByRole('dialog')).toHaveCount(0);
	await app.keyboard.press('Control+a');
	await app.keyboard.press('e');
	expect(await tool(app)).toBe('eraser');
	await app.keyboard.press('Control+d');
	expect(await tool(app)).toBe('pencil');
	expect(await selected(app)).toBe(true);

	await app.evaluate(async () => {
		const k = await window.kit.lib('services/keymap.ts');
		k.resetShortcut('edit.deselect');
	});
	await app.keyboard.press('e');
	await app.keyboard.press('Control+d');
	expect(await tool(app)).toBe('eraser');
	expect(await selected(app)).toBe(false);
	const saved = await app.evaluate(() => JSON.parse(localStorage.getItem('paint.svelte.settings.v1')!).shortcuts);
	expect(saved).toEqual({ 'tools.eraser': 'e', 'tools.pencil': '' });
});

test('Ctrl+V is left to the browser and pastes once', async ({ app }) => {
	await app.evaluate(async () => {
		await window.kit.noise(120, 90);
		const w = window as unknown as { pastes: string[] };
		w.pastes = [];
		const { commands } = await window.kit.lib('services/commandRegistry.ts');
		const run = commands.run.bind(commands);
		commands.run = (id: string) => (w.pastes.push(id), run(id));
		window.addEventListener('keydown', (e) => setTimeout(() => e.key === 'v' && w.pastes.push(e.defaultPrevented ? 'stopped' : 'native')), true);
		// The clipboard of this computer stays out of the test.
		window.addEventListener('paste', (e) => (e.preventDefault(), e.stopImmediatePropagation()), true);
	});
	await app.keyboard.press('Control+v');
	await expect.poll(() => app.evaluate(() => (window as unknown as { pastes: string[] }).pastes)).toEqual(['native']);
});
