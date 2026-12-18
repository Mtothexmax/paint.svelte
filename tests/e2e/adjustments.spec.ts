import { expect, test } from './app';
import type { Page } from '@playwright/test';

/** Runs an effect on a picture of the given colours (rows of straight RGBA) and
 * hands back the result in the same form. */
async function run(app: Page, rows: number[][][], id: string, settings: Record<string, number> = {}) {
	return app.evaluate(
		async ({ rows, id, settings }) => {
			const { lib } = window.kit;
			const { openSurfaceAsDocument } = await lib('services/fileService.ts');
			const { effectById, applyEffect } = await lib('effects/index.ts');
			const { extractStraightBytes } = await lib('render/readback.ts');
			const r = await (await lib('render/EditorRenderer.ts')).rendererReady;
			const h = rows.length;
			const w = rows[0].length;
			const img = new ImageData(new Uint8ClampedArray(rows.flat(2)), w, h);
			const d = await openSurfaceAsDocument(r.surfaces.createFromBitmap(await createImageBitmap(img, { premultiplyAlpha: 'none' })), w, h, 'Adjust');
			const def = effectById(id);
			applyEffect(r, def, { ...def.defaults, ...settings });
			const px = Array.from(extractStraightBytes(r, r.surfaces.getTexture(d.activeLayer.surfaceId)).pixels as Uint8ClampedArray);
			const out: number[][][] = [];
			for (let y = 0; y < h; y++) {
				const row: number[][] = [];
				for (let x = 0; x < w; x++) row.push(px.slice((y * w + x) * 4, (y * w + x) * 4 + 4));
				out.push(row);
			}
			return out;
		},
		{ rows, id, settings }
	);
}

const ramp = (n: number) => [Array.from({ length: n }, (_, i) => [Math.round((i * 255) / (n - 1)), Math.round((i * 255) / (n - 1)), Math.round((i * 255) / (n - 1)), 255])];
const near = (a: number[], b: number[], tol = 2) => a.every((v, i) => Math.abs(v - b[i]) <= tol);

test('curves at their defaults change nothing', async ({ app }) => {
	const out = await run(app, ramp(18), 'curves');
	const want = ramp(18)[0];
	out[0].forEach((p, i) => expect(near(p, want[i], 1), `${want[i]} -> ${p}`).toBe(true));
});

test('hue / saturation: saturation 0 is grey, lightness 200 is white, 0 black', async ({ app }) => {
	const px = [[[200, 100, 50, 255]]];
	const grey = (await run(app, px, 'hueSat', { sat: 0 }))[0][0];
	expect(Math.max(...grey.slice(0, 3)) - Math.min(...grey.slice(0, 3))).toBeLessThanOrEqual(1);
	expect(near((await run(app, px, 'hueSat', { light: 200 }))[0][0], [255, 255, 255, 255])).toBe(true);
	expect(near((await run(app, px, 'hueSat', { light: 0 }))[0][0], [0, 0, 0, 255])).toBe(true);
	// A third of a turn takes red to green.
	expect(near((await run(app, [[[255, 0, 0, 255]]], 'hueSat', { hue: 120 }))[0][0], [0, 255, 0, 255])).toBe(true);
});

test('sepia keeps white white and black black, also when half transparent', async ({ app }) => {
	const out = await run(app, [[[255, 255, 255, 255], [0, 0, 0, 255], [255, 255, 255, 128]]], 'sepia');
	expect(near(out[0][0], [255, 255, 255, 255])).toBe(true);
	expect(near(out[0][1], [0, 0, 0, 255])).toBe(true);
	expect(near(out[0][2], [255, 255, 255, 128])).toBe(true);
});

test('highlights / shadows never turn a darker tone brighter than a lighter one', async ({ app }) => {
	const cases: Record<string, number>[] = [{ shadows: 100 }, { shadows: -100 }, { highlights: 100 }, { highlights: -100 }];
	for (const settings of cases) {
		const out = (await run(app, ramp(52), 'highlightsShadows', settings))[0].map((p) => p[0]);
		for (let i = 1; i < out.length; i++) expect(out[i], JSON.stringify(settings)).toBeGreaterThanOrEqual(out[i - 1]);
		expect(out[0]).toBeLessThanOrEqual(1);
		expect(out[out.length - 1]).toBeGreaterThanOrEqual(254);
	}
});

test('add noise: monochrome keeps the colour, another seed gives other noise', async ({ app }) => {
	const red = Array.from({ length: 40 }, () => Array.from({ length: 40 }, () => [192, 48, 32, 255]));
	const out = await run(app, red, 'addNoise', { amount: 1, monochrome: 100 });
	expect(near(out[20][20], [192, 48, 32, 255], 3)).toBe(true);
	const grey = Array.from({ length: 40 }, () => Array.from({ length: 40 }, () => [128, 128, 128, 255]));
	const a = (await run(app, grey, 'addNoise', { seed: 0 })).flat();
	const b = (await run(app, grey, 'addNoise', { seed: 100 })).flat();
	// Not the same pattern moved by (100, 137) or so: few pixels agree.
	let same = 0;
	for (let i = 0; i < a.length; i++) if (a[i][0] === b[i][0]) same++;
	expect(same / a.length).toBeLessThan(0.2);
});

/* An even picture stays even, up to its very edges: nothing fades, darkens or
   frames the border. */
test('an even picture stays even up to its edges', async ({ app }) => {
	const even = Array.from({ length: 30 }, () => Array.from({ length: 45 }, () => [128, 96, 64, 255]));
	const ids = ['gaussianBlur', 'smartBlur', 'surfaceBlur', 'reduceNoise', 'unfocus', 'median', 'frostedGlass', 'sharpen', 'softenPortrait', 'emboss', 'relief', 'inkOutline', 'pixelate', 'crystalize', 'glow', 'motionBlur', 'radialBlur', 'rotaryBlur', 'zoomBlur'];
	for (const id of ids) {
		const out = (await run(app, even, id)).flat();
		for (let c = 0; c < 4; c++) {
			const vals = out.map((p) => p[c]);
			expect(Math.max(...vals) - Math.min(...vals), `${id}, channel ${c}`).toBeLessThanOrEqual(2);
		}
		expect(Math.min(...out.map((p) => p[3])), id).toBe(255);
	}
});

test('sharpen never makes a half transparent pixel vanish', async ({ app }) => {
	const out = await run(app, [[[255, 0, 0, 255], [255, 0, 0, 77], [255, 0, 0, 255]]], 'sharpen', { amount: 200 });
	expect(out[0][1][3]).toBeGreaterThan(0);
});

test('red eye removal finds bright reds too', async ({ app }) => {
	for (const red of [[230, 20, 20], [255, 0, 0], [150, 20, 20]]) {
		const out = (await run(app, [[[...red, 255]]], 'redEyeRemoval', { strength: 100 }))[0][0];
		expect(out[0], red.join()).toBeLessThan(red[0] / 2);
	}
	// Skin is left alone.
	expect(near((await run(app, [[[224, 172, 140, 255]]], 'redEyeRemoval', { strength: 100 }))[0][0], [224, 172, 140, 255])).toBe(true);
});

test('pixelate averages each cell exactly', async ({ app }) => {
	// Bars 10 px wide, cells of 10: every cell is one bar, black or white.
	const bars = Array.from({ length: 20 }, () => Array.from({ length: 40 }, (_, x) => (Math.floor(x / 10) % 2 ? [255, 255, 255, 255] : [0, 0, 0, 255])));
	const out = await run(app, bars, 'pixelate', { cellSize: 10 });
	for (const x of [0, 9, 10, 19, 39]) expect(out[5][x], `x ${x}`).toEqual(bars[5][x]);
});

test('fractals: centred by default, and the angle dial turns clockwise', async ({ app }) => {
	const blank = Array.from({ length: 61 }, () => Array.from({ length: 61 }, () => [0, 0, 0, 255]));
	const julia = (await run(app, blank, 'juliaFractal')).flat();
	// This Julia set looks the same turned half way round.
	let worst = 0;
	for (let i = 0; i < julia.length; i++) worst = Math.max(worst, Math.abs(julia[i][0] - julia[julia.length - 1 - i][0]));
	expect(worst).toBeLessThanOrEqual(12);

	// Turned by 90 degrees: the picture at 0, turned clockwise, is the one at 90.
	const a = await run(app, blank, 'mandelbrotFractal', { angle: 0 });
	const b = await run(app, blank, 'mandelbrotFractal', { angle: 90 });
	let cw = 0;
	let ccw = 0;
	for (let y = 0; y < 61; y++)
		for (let x = 0; x < 61; x++) {
			cw += Math.abs(b[y][x][0] - a[60 - x][y][0]);
			ccw += Math.abs(b[y][x][0] - a[x][60 - y][0]);
		}
	expect(cw).toBeLessThan(ccw / 3);
});
