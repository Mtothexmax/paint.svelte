// Layer: effects/cpu. Reduce Noise as Paint.NET computes it: per channel, a
// pixel's rank within its round neighbourhood (how many values lie below it,
// scaled to 0..255) is the "equalised" value, and the pixel is pushed a little
// AWAY from it. Slight differences from the neighbourhood are what noise looks
// like; pushing against the local equalisation flattens them, while real edges
// (where the rank is 0 or 255 anyway) hardly move.
//
// Each row slides one histogram per channel along, as the median does. The
// count below a value is read from 16 coarse bins plus at most 15 fine ones.
// Only pixels inside the picture count.

export interface ReduceNoiseOptions {
	radius: number;
	/** 0..1 */
	strength: number;
}

/** Half width of each row of the window: u² + v² <= ((2r+1)² + 2) / 4, about (r + ½)². */
export function reduceNoiseWindow(r: number): Int32Array {
	const cutoff = Math.floor(((2 * r + 1) * (2 * r + 1) + 2) / 4);
	const half = new Int32Array(2 * r + 1);
	for (let v = -r; v <= r; v++) half[v + r] = Math.floor(Math.sqrt(cutoff - v * v));
	return half;
}

export function reduceNoise(src: Uint8ClampedArray, width: number, height: number, opts: ReduceNoiseOptions): Uint8ClampedArray {
	const r = Math.max(1, Math.round(opts.radius));
	const strength = -0.2 * Math.min(1, Math.max(0, opts.strength));
	const out = new Uint8ClampedArray(src);
	const half = reduceNoiseWindow(r);

	// How far each pixel is moved: weaker on bright pixels.
	const lerp = new Float32Array(width * height);
	for (let i = 0; i < lerp.length; i++) {
		const intensity = (0.114 * src[i * 4 + 2] + 0.587 * src[i * 4 + 1] + 0.299 * src[i * 4]) / 255;
		lerp[i] = strength * (1 - 0.75 * intensity);
	}

	const plane = new Uint8Array(width * height);
	const fine = new Int32Array(256);
	const coarse = new Int32Array(16);

	for (let c = 0; c < 3; c++) {
		for (let i = 0; i < plane.length; i++) plane[i] = src[i * 4 + c];
		for (let y = 0; y < height; y++) {
			fine.fill(0);
			coarse.fill(0);
			let n = 0;
			const y0 = Math.max(0, y - r);
			const y1 = Math.min(height - 1, y + r);
			for (let yy = y0; yy <= y1; yy++) {
				const row = yy * width;
				const x1 = Math.min(width - 1, half[yy - y + r]);
				for (let xx = 0; xx <= x1; xx++) {
					const a = plane[row + xx];
					fine[a]++;
					coarse[a >> 4]++;
				}
				n += x1 + 1;
			}
			for (let x = 0; ; ) {
				const i = y * width + x;
				const v = plane[i];
				let below = 0;
				const cb = v >> 4;
				for (let b = 0; b < cb; b++) below += coarse[b];
				for (let b = cb << 4; b < v; b++) below += fine[b];
				const equalised = Math.floor((below * 255) / n);
				out[i * 4 + c] = Math.round(v + lerp[i] * (equalised - v));
				if (++x >= width) break;
				for (let yy = y0; yy <= y1; yy++) {
					const h = half[yy - y + r];
					const row = yy * width;
					const gone = x - 1 - h;
					const come = x + h;
					if (gone >= 0) {
						const g = plane[row + gone];
						fine[g]--;
						coarse[g >> 4]--;
						n--;
					}
					if (come < width) {
						const a = plane[row + come];
						fine[a]++;
						coarse[a >> 4]++;
						n++;
					}
				}
			}
		}
	}
	return out;
}
