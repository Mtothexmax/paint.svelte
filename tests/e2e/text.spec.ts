import { expect, test } from './app';
import type { Page } from '@playwright/test';

async function openPicture(app: Page, mobile: boolean) {
	if (mobile) await app.setViewportSize({ width: 400, height: 860 });
	await app.evaluate(async (mobile) => {
		(await window.kit.lib('state/mobile.ts')).layoutMode.set(mobile ? 'mobile' : 'desktop');
		await window.kit.noise(300, 300);
		(await window.kit.lib('state/ui.ts')).activeToolId.set('text');
	}, mobile);
	await app.waitForTimeout(300);
}

async function tapCanvas(app: Page) {
	const box = (await app.locator('canvas').first().boundingBox())!;
	await app.mouse.click(box.x + box.width / 2 - 40, box.y + box.height / 2 - 40);
}

test('phone: the text is typed in a big field, Insert puts it on the canvas', async ({ app }) => {
	await openPicture(app, true);
	await tapCanvas(app);
	const field = app.locator('.text-sheet-field');
	await expect(field).toBeVisible();
	await expect(field).toBeFocused();
	await app.keyboard.type('Hallo Welt');
	const onCanvas = app.locator('textarea.text-draft');
	await expect(onCanvas).toHaveValue('Hallo Welt');
	await expect(onCanvas).toHaveAttribute('readonly', '');
	// The field fills the free space; the buttons stay visible when the
	// visible area shrinks (on-screen keyboard), here simulated by a lower window.
	await app.setViewportSize({ width: 400, height: 420 });
	await app.waitForTimeout(200);
	const insertBox = (await app.locator('.text-sheet-insert').boundingBox())!;
	expect(insertBox.y + insertBox.height).toBeLessThanOrEqual(420);
	expect((await field.boundingBox())!.height).toBeGreaterThan(250);
	await app.screenshot({ path: 'C:/Users/mtoth/AppData/Local/Temp/claude/8058e9f3efeb525e/d0f13fdd-39f9-4569-bf29-2a2d81f79dc4/scratchpad/text-sheet.png' });
	await app.setViewportSize({ width: 400, height: 860 });
	await app.locator('.text-sheet-insert').click();
	await expect(app.locator('.text-sheet')).toHaveCount(0);
	await expect(onCanvas).toHaveValue('Hallo Welt');
	// A tap on the text reopens the big field; Discard keeps the old text.
	await onCanvas.click();
	await expect(field).toBeVisible();
	await app.keyboard.type('!!!');
	await expect(onCanvas).toHaveValue('Hallo Welt!!!');
	await app.locator('.text-sheet-discard').click();
	await expect(app.locator('.text-sheet')).toHaveCount(0);
	await expect(onCanvas).toHaveValue('Hallo Welt');
	await app.screenshot({ path: 'C:/Users/mtoth/AppData/Local/Temp/claude/8058e9f3efeb525e/d0f13fdd-39f9-4569-bf29-2a2d81f79dc4/scratchpad/text-placed.png' });
	// Leaving the tool commits it into a text layer.
	await app.evaluate(async () => (await window.kit.lib('state/ui.ts')).activeToolId.set('brush'));
	await expect
		.poll(() =>
			app.evaluate(async () => {
				const { documentRegistry } = await window.kit.lib('core/document/registry.ts');
				return documentRegistry.active?.layers.some((l: any) => l.kind === 'text' && l.text?.text === 'Hallo Welt') ?? false;
			})
		)
		.toBe(true);
	// Discard on a new text drops it.
	await app.evaluate(async () => (await window.kit.lib('state/ui.ts')).activeToolId.set('text'));
	await app.mouse.click(30, 300);
	await expect(field).toBeVisible();
	await app.locator('.text-sheet-discard').click();
	await expect(app.locator('textarea.text-draft')).toHaveCount(0);
});

test('computer: the text is typed straight on the canvas', async ({ app }) => {
	await openPicture(app, false);
	await tapCanvas(app);
	const onCanvas = app.locator('textarea.text-draft');
	await expect(onCanvas).toBeFocused();
	await expect(app.locator('.text-sheet')).toHaveCount(0);
	await app.keyboard.type('Hi');
	await expect(onCanvas).toHaveValue('Hi');
});
