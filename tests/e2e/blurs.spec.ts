import { expect, test } from './app';
import type { Page } from '@playwright/test';

/** Runs one effect on a white rectangle on black and hands back how bright each
 * pixel is (a see-through one counts as dark). */
async function run(app: Page, width: number, height: number, rect: number[], id: string, settings: Record<string, number>) {
	return app.evaluate(
		async ({ width, height, rect, id, settings }) => {
			const { lib } = window.kit;
			const { rendererReady } = await lib('render/EditorRenderer.ts');
			const { openSurfaceAsDocument } = await lib('services/fileService.ts');
			const { effectById, applyEffect } = await lib('effects/index.ts');
			const { extractStraightBytes } = await lib('render/readback.ts');
			const r = await rendererReady;
			const canvas = new OffscreenCanvas(width, height);
			const c = canvas.getContext('2d')!;
			c.fillStyle = '#000';
			c.fillRect(0, 0, width, height);
			c.fillStyle = '#fff';
			c.fillRect(rect[0], rect[1], rect[2], rect[3]);
			const d = await openSurfaceAsDocument(r.surfaces.createFromBitmap(await createImageBitmap(canvas)), width, height, 'Blur');
			const def = effectById(id);
			applyEffect(r, def, { ...def.defaults, ...settings });
			const px = extractStraightBytes(r, r.surfaces.getTexture(d.activeLayer.surfaceId)).pixels as Uint8ClampedArray;
			const red: number[] = [];
			for (let i = 0; i < px.length; i += 4) red.push((px[i] * px[i + 3]) / 255);
			return red;
		},
		{ width, height, rect, id, settings }
	);
}

/** Biggest difference between a picture and itself turned by 180 degrees. */
const lopsided = (red: number[]) => red.reduce((m, v, i) => Math.max(m, Math.abs(v - red[red.length - 1 - i])), 0);

test('unfocus spreads a spot into an even disc', async ({ app }) => {
	const w = 301;
	const radius = 40;
	const red = await run(app, w, w, [140, 140, 21, 21], 'unfocus', { radius });
	expect(lopsided(red)).toBeLessThanOrEqual(2);
	// Going outwards from the middle the spot only ever gets darker: no separate copies of it.
	let rises = 0;
	for (let x = 151; x < w; x++) rises = Math.max(rises, red[150 * w + x] - red[150 * w + x - 1]);
	expect(rises).toBeLessThanOrEqual(2);
});

test('unfocus leaves an even picture alone up to its edges', async ({ app }) => {
	const red = await run(app, 150, 90, [0, 0, 150, 90], 'unfocus', { radius: 60 });
	expect(Math.min(...red)).toBeGreaterThanOrEqual(254);
});

test('zoom blur is centred, and gets smoother with quality', async ({ app }) => {
	const w = 301;
	const h = 201;
	const rough: number[] = [];
	for (const quality of [1, 5]) {
		const red = await run(app, w, h, [60, 95, 181, 11], 'zoomBlur', { amount: 100, quality });
		expect(lopsided(red)).toBeLessThanOrEqual(2);
		// Steps along the streak: the second difference of a smooth ramp is small.
		let sum = 0;
		for (let x = 245; x < w - 1; x++) sum += Math.abs(red[100 * w + x + 1] - 2 * red[100 * w + x] + red[100 * w + x - 1]);
		rough.push(sum);
	}
	expect(rough[1]).toBeLessThan(rough[0]);
});

test('blurs and distortions treat all four edges alike', async ({ app }) => {
	for (const id of ['zoomBlur', 'radialBlur', 'motionBlur', 'rotaryBlur', 'warp', 'smudge', 'bulge']) {
		const red = await run(app, 150, 90, [0, 0, 150, 90], id, {});
		expect(Math.min(...red), id).toBeGreaterThanOrEqual(254);
	}
});

test('median: the shader and the exact CPU version agree', async ({ app }) => {
	const diff = await app.evaluate(async () => {
		const { lib, noise } = window.kit;
		const { effectById, applyFilterSwap, readActiveLayerPixels } = await lib('effects/index.ts');
		const { extractStraightBytes } = await lib('render/readback.ts');
		const r = await (await lib('render/EditorRenderer.ts')).rendererReady;
		const doc = await noise(61, 43);
		// Opaque, so colours are compared where they mean something.
		const def = effectById('median');
		const input = readActiveLayerPixels(r);
		let worst = 0;
		for (const radius of [1, 4, 6]) {
			const s = { radius, percentile: 30 };
			const exact = await def.compute(input, s, new AbortController().signal);
			applyFilterSwap(r, 'median', () => def.filter(s));
			const gpu = extractStraightBytes(r, r.surfaces.getTexture(doc.activeLayer.surfaceId)).pixels;
			doc.history.undo();
			for (let i = 0; i < gpu.length; i++) if (gpu[i + 3 - (i % 4)] === 255) worst = Math.max(worst, Math.abs(gpu[i] - exact[i]));
		}
		return worst;
	});
	expect(diff).toBeLessThanOrEqual(1);
});
