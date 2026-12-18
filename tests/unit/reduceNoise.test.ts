import { describe, expect, it } from 'vitest';
import { reduceNoise } from '../../src/lib/effects/cpu/reduceNoise';

/** Paint.NET's rule written out plainly: count every window by hand. */
function slow(src: Uint8ClampedArray, w: number, h: number, r: number, strength: number): Uint8ClampedArray {
	const out = new Uint8ClampedArray(src);
	const cutoff = Math.floor(((2 * r + 1) * (2 * r + 1) + 2) / 4);
	for (let y = 0; y < h; y++)
		for (let x = 0; x < w; x++) {
			const i = (y * w + x) * 4;
			const intensity = (0.114 * src[i + 2] + 0.587 * src[i + 1] + 0.299 * src[i]) / 255;
			const lerp = -0.2 * strength * (1 - 0.75 * intensity);
			for (let c = 0; c < 3; c++) {
				let below = 0;
				let area = 0;
				for (let dy = -r; dy <= r; dy++)
					for (let dx = -r; dx <= r; dx++) {
						const xx = x + dx;
						const yy = y + dy;
						if (dx * dx + dy * dy > cutoff || xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
						area++;
						if (src[(yy * w + xx) * 4 + c] < src[i + c]) below++;
					}
				const eq = Math.floor((below * 255) / area);
				out[i + c] = Math.round(src[i + c] + lerp * (eq - src[i + c]));
			}
		}
	return out;
}

describe('reduce noise', () => {
	const w = 41;
	const h = 19;
	const src = new Uint8ClampedArray(w * h * 4);
	let s = 9;
	for (let i = 0; i < src.length; i++) {
		s = (s * 1103515245 + 12345) & 0x7fffffff;
		src[i] = i % 5 === 0 ? ((s >> 16) & 3) * 70 : (s >> 16) & 255;
	}
	for (const r of [1, 4, 6, 15])
		for (const strength of [0.4, 1])
			it(`radius ${r}, strength ${strength}`, () => {
				expect(reduceNoise(src, w, h, { radius: r, strength })).toEqual(slow(src, w, h, r, strength));
			});

	it('keeps alpha', () => {
		const out = reduceNoise(src, w, h, { radius: 3, strength: 1 });
		for (let i = 3; i < src.length; i += 4) expect(out[i]).toBe(src[i]);
	});
});
