import { expect, test } from './app';
import type { Page } from '@playwright/test';

// The effects brought in line with Paint.NET: Posterize, Reduce Noise, Polar
// Inversion, Clouds / Flames / Turbulence and Bevel.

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

const grey = (n: number, v = 128) => [Array.from({ length: n }, () => [v, v, v, 255])];
const fill = (w: number, h: number, f: (x: number, y: number) => number[]) =>
	Array.from({ length: h }, (_, y) => Array.from({ length: w }, (_, x) => f(x, y)));

/** Paint.NET's posterize table. */
function levels(n: number): number[] {
	const t1 = Array.from({ length: n }, (_, i) => (i ? Math.floor((255 * i) / (n - 1)) : 0));
	const out: number[] = [];
	let j = 0;
	let k = 0;
	for (let i = 0; i < 256; i++) {
		out.push(t1[j]);
		k += n;
		if (k > 255) {
			k -= 255;
			j++;
		}
	}
	return out;
}

test('posterize gives Paint.NET\'s levels, linked and per channel', async ({ app }) => {
	const ramp = [Array.from({ length: 256 }, (_, i) => [i, i, i, 255])];
	const linked = (await run(app, ramp, 'posterize', { levels: 4 }))[0];
	const l4 = levels(4);
	linked.forEach((p, i) => expect(p.slice(0, 3), `${i}`).toEqual([l4[i], l4[i], l4[i]]));
	const apart = (await run(app, ramp, 'posterize', { linked: 0, levelsR: 2, levelsG: 7, levelsB: 64 }))[0];
	const [l2, l7, l64] = [levels(2), levels(7), levels(64)];
	apart.forEach((p, i) => expect(p.slice(0, 3), `${i}`).toEqual([l2[i], l7[i], l64[i]]));
});

test('reduce noise on the graphics card matches the exact one', async ({ app }) => {
	let s = 3;
	const rnd = () => ((s = (s * 1103515245 + 12345) & 0x7fffffff) >> 16) & 255;
	const pic = fill(33, 21, () => [rnd(), rnd(), rnd(), 255]);
	for (const radius of [2, 6]) {
		const gpu = await run(app, pic, 'reduceNoise', { radius, amount: 100 });
		const cpu = await app.evaluate(
			async ({ pic, radius }) => {
				const { reduceNoise } = await window.kit.lib('effects/cpu/reduceNoise.ts');
				const src = new Uint8ClampedArray(pic.flat(2));
				return Array.from(reduceNoise(src, pic[0].length, pic.length, { radius, strength: 1 }) as Uint8ClampedArray);
			},
			{ pic, radius }
		);
		const flat = gpu.flat(2);
		let worst = 0;
		for (let i = 0; i < flat.length; i++) worst = Math.max(worst, Math.abs(flat[i] - cpu[i]));
		expect(worst, `radius ${radius}`).toBeLessThanOrEqual(1);
	}
});

test('polar inversion at amount 1 keeps each side on its side, amount 0 changes nothing', async ({ app }) => {
	const pic = fill(40, 40, (x) => (x < 20 ? [255, 0, 0, 255] : [0, 0, 255, 255]));
	// Amount 1 is the plain inversion r -> R²/r: directions stay (mirrored back in at the edges).
	const out = await run(app, pic, 'polarInversion', { amount: 1 });
	expect(out[20][6][0]).toBeGreaterThan(200);
	expect(out[20][33][2]).toBeGreaterThan(200);
	const same = await run(app, pic, 'polarInversion', { amount: 0, quality: 1 });
	expect(same).toEqual(pic);
});

test('clouds shade between the two colours and blend with the layer', async ({ app }) => {
	const red = 0xff0000;
	const blue = 0x0000ff;
	const out = (await run(app, grey(64), 'clouds', { color1: red, color2: blue, scale: 20 }))[0];
	for (const p of out) {
		expect(p[1]).toBeLessThanOrEqual(1);
		expect(Math.abs(p[0] + p[2] - 255)).toBeLessThanOrEqual(2);
	}
	expect(new Set(out.map((p) => p[0])).size).toBeGreaterThan(5);
	// Multiply over black stays black; Difference of white over white is black.
	const black = (await run(app, grey(16, 0), 'clouds', { blend: 1 }))[0];
	black.forEach((p) => expect(p.slice(0, 3)).toEqual([0, 0, 0]));
	const diff = (await run(app, grey(16, 255), 'clouds', { color1: 0xffffff, color2: 0xffffff, blend: 8 }))[0];
	diff.forEach((p) => expect(Math.max(...p.slice(0, 3))).toBeLessThanOrEqual(1));
});

test('clouds start with the primary and secondary colours', async ({ app }) => {
	const got = await app.evaluate(async () => {
		const { lib } = window.kit;
		const ui = await lib('state/ui.ts');
		const { effectById } = await lib('effects/index.ts');
		const { withPaletteColors } = await lib('effects/paletteColors.ts');
		ui.foregroundColor.set({ r: 10, g: 20, b: 30, a: 255 });
		ui.backgroundColor.set({ r: 200, g: 210, b: 220, a: 255 });
		const def = effectById('clouds');
		const s = withPaletteColors(def, def.defaults);
		ui.resetColors?.();
		return [s.color1, s.color2];
	});
	expect(got).toEqual([0x0a141e, 0xc8d2dc]);
});

test('turbulence and flames draw a pattern; turbulence blends when asked', async ({ app }) => {
	for (const settings of [{ noise: 0 }, { noise: 1 }]) {
		const out = (await run(app, grey(64), 'turbulence', { ...settings, period: 10 }))[0];
		expect(new Set(out.map((p) => p.join())).size, JSON.stringify(settings)).toBeGreaterThan(10);
		out.forEach((p) => expect(p[3]).toBe(255));
	}
	const over = (await run(app, fill(64, 1, () => [255, 0, 0, 255]), 'turbulence', { blendLayer: 1, period: 10 }))[0];
	expect(over.some((p) => p[0] > p[1] + 40)).toBe(true);
	const flames = (await run(app, grey(32), 'flames'))[0];
	expect(new Set(flames.map((p) => p.join())).size).toBeGreaterThan(3);
});

test('bevel lights the rim as wide as asked and leaves the middle alone', async ({ app }) => {
	const pic = fill(60, 60, (x, y) => (x >= 10 && x < 50 && y >= 10 && y < 50 ? [128, 128, 128, 255] : [0, 0, 0, 0]));
	const out = await run(app, pic, 'bevel', { width: 8, depth: 60 });
	// Light from the upper right: the top rim is lighter, the bottom darker.
	expect(out[11][30][0]).toBeGreaterThan(150);
	expect(out[48][30][0]).toBeLessThan(110);
	// Still sloped 4 px in: wider than the old 1 px rim.
	expect(out[14][30][0]).toBeGreaterThan(135);
	expect(out[30][30]).toEqual([128, 128, 128, 255]);
	expect(out[5][5][3]).toBe(0);
});
