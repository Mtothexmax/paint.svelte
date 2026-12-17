import { expect, test } from './app';

test('pixel grid: switched in the View menu, kept, only when zoomed in', async ({ app }) => {
	await app.evaluate(async () => {
		await window.kit.noise(32, 24);
	});
	const grid = app.locator('canvas.pixel-grid');
	await expect(grid).toHaveCount(0);
	await app.getByRole('button', { name: 'View', exact: true }).click();
	await app.getByText('Pixel Grid').click();
	await expect(grid).toHaveCount(1);
	const inked = () =>
		grid.evaluate((c: HTMLCanvasElement) => {
			const px = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data;
			let n = 0;
			for (let i = 3; i < px.length; i += 4) if (px[i]) n++;
			return n;
		});
	const zoom = (z: number) =>
		app.evaluate(async (z) => {
			const { documentRegistry } = await window.kit.lib('core/document/registry.ts');
			const r = await (await window.kit.lib('render/EditorRenderer.ts')).rendererReady;
			documentRegistry.active.view = { zoom: z, panX: 100.3, panY: 50.6 };
			r.refreshActiveView();
			await window.kit.frame();
			await window.kit.frame();
		}, z);
	await zoom(20);
	// 33 lines of 480 px and 25 of 640 px, less their crossings.
	expect(await inked()).toBeGreaterThan(30000);
	expect(await inked()).toBeLessThan(33000);
	if (process.env.SHOT) await app.screenshot({ path: process.env.SHOT });
	await zoom(2);
	expect(await inked()).toBe(0);
	expect(await app.evaluate(() => JSON.parse(localStorage.getItem('paint.svelte.viewSettings.v2')!).pixelGrid)).toBe(true);
	await app.keyboard.press('Control+g');
	await expect(grid).toHaveCount(0);
});
