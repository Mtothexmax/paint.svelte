import { describe, expect, it } from 'vitest';
import { median } from '../../src/lib/effects/cpu/median';

/** The same by sorting every window: slow, plainly right. */
function slow(src: Uint8ClampedArray, w: number, h: number, r: number, p: number): Uint8ClampedArray {
	const out = new Uint8ClampedArray(src.length);
	for (let y = 0; y < h; y++)
		for (let x = 0; x < w; x++)
			for (let c = 0; c < 4; c++) {
				const vals: number[] = [];
				for (let dy = -r; dy <= r; dy++)
					for (let dx = -r; dx <= r; dx++) {
						const xx = x + dx;
						const yy = y + dy;
						if (dx * dx + dy * dy <= r * r && xx >= 0 && yy >= 0 && xx < w && yy < h) vals.push(src[(yy * w + xx) * 4 + c]);
					}
				vals.sort((a, b) => a - b);
				out[(y * w + x) * 4 + c] = vals[Math.floor((p / 100) * (vals.length - 1))];
			}
	return out;
}

describe('median', () => {
	const w = 37;
	const h = 23;
	const src = new Uint8ClampedArray(w * h * 4);
	let s = 5;
	for (let i = 0; i < src.length; i++) {
		s = (s * 1103515245 + 12345) & 0x7fffffff;
		// Few distinct values too, so ties are tested.
		src[i] = i % 7 === 0 ? ((s >> 16) & 3) * 60 : (s >> 16) & 255;
	}
	for (const r of [1, 3, 8, 30])
		for (const p of [0, 13, 50, 100])
			it(`radius ${r}, percentile ${p}`, () => {
				expect(median(src, w, h, { radius: r, percentile: p })).toEqual(slow(src, w, h, r, p));
			});
});
