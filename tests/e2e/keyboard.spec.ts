import { expect, test } from './app';

// Controls that once only knew the mouse.
test('split buttons, layer names and colour sliders work with the keyboard', async ({ app }) => {
	await app.evaluate(() => window.kit.noise(60, 40));

	// Split button: the left part steps on, the arrow opens the list.
	await app.evaluate(async () => (await window.kit.lib('services/commandRegistry.ts')).commands.run('tools.select-rect'));
	const split = app.locator('.isp').first();
	const before = await split.locator('.isp-main').getAttribute('aria-label');
	await split.locator('.isp-main').focus();
	await app.keyboard.press('Enter');
	await expect(split.locator('.isp-main')).not.toHaveAttribute('aria-label', before!);
	await split.locator('.isp-arrow').focus();
	await app.keyboard.press('Enter');
	await expect(app.locator('.isp-menu')).toBeVisible();
	await app.keyboard.press('Escape');
	await expect(app.locator('.isp-menu')).toHaveCount(0);

	// Layer names: select, then rename.
	await app.evaluate(async () => {
		const { documentRegistry } = await window.kit.lib('core/document/registry.ts');
		(await window.kit.lib('services/layersService.ts')).duplicateLayer(documentRegistry.active.activeLayerId);
	});
	const lower = app.locator('.layer-name').last();
	await expect(lower).toHaveAttribute('aria-pressed', 'false');
	await lower.focus();
	await app.keyboard.press('Enter');
	await expect(lower).toHaveAttribute('aria-pressed', 'true');
	await app.keyboard.press('Enter');
	await expect(app.locator('.layer-rename')).toBeFocused();
	await app.keyboard.press('Control+a');
	await app.keyboard.type('Ground');
	await app.keyboard.press('Enter');
	await expect(app.locator('.layer-name').last()).toHaveText('Ground');

	// Colour sliders.
	await app.evaluate(async () => (await window.kit.lib('state/ui.ts')).openColorPicker('fg'));
	const hue = app.getByRole('slider', { name: 'Hue', exact: true });
	const start = Number(await hue.getAttribute('aria-valuenow'));
	await hue.focus();
	await app.keyboard.press('Shift+ArrowDown');
	await app.keyboard.press('ArrowRight');
	await expect(hue).toHaveAttribute('aria-valuenow', String(start + 11));
});
