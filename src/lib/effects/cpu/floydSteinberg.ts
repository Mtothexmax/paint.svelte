// Layer: effects/cpu. Floyd–Steinberg error diffusion (R. W. Floyd, L.
// Steinberg, "An Adaptive Algorithm for Spatial Grey Scale", 1976): each pixel
// takes the nearest allowed colour and hands its error on to the neighbours
// that come after it (7/16, 3/16, 5/16, 1/16). Every pixel depends on the ones
// before it, so this cannot be a shader. Rows alternate in direction, which
// avoids the typical "worms".

export interface FloydSteinbergOptions {
	/** 0 = black and white, 1 = grey levels, 2 = colour levels, 3 = two colours. */
	mode: number;
	levels: number;
	dark: number;
	light: number;
	/** 0..100: how much of the error is handed on. */
	amount: number;
}

export function floydSteinberg(src: Uint8ClampedArray, w: number, h: number, o: FloydSteinbergOptions): Uint8ClampedArray {
	const out = new Uint8ClampedArray(src.length);
	const channels = o.mode === 2 ? 3 : 1;
	const top = o.mode === 1 || o.mode === 2 ? Math.max(1, Math.round(o.levels) - 1) : 1;
	const step = 255 / top;
	const keep = Math.max(0, Math.min(100, o.amount)) / 1600;
	const rgb = (c: number) => [(c >> 16) & 255, (c >> 8) & 255, c & 255];
	const dark = rgb(o.dark);
	const light = rgb(o.light);
	// Errors of this and the next row, with one spare pixel at each end.
	let here = new Float32Array((w + 2) * channels);
	let next = new Float32Array((w + 2) * channels);
	for (let y = 0; y < h; y++) {
		const dir = y % 2 ? -1 : 1;
		for (let n = 0, x = dir > 0 ? 0 : w - 1; n < w; n++, x += dir) {
			const i = (y * w + x) * 4;
			const a = src[i + 3];
			out[i + 3] = a;
			if (!a) continue; // nothing to see: passes no error on
			for (let c = 0; c < channels; c++) {
				const e = (x + 1) * channels + c;
				const value = (channels === 3 ? src[i + c] : 0.299 * src[i] + 0.587 * src[i + 1] + 0.114 * src[i + 2]) + here[e];
				const level = Math.max(0, Math.min(top, Math.round(value / step)));
				const error = (value - level * step) * keep;
				here[e + dir * channels] += error * 7;
				next[e - dir * channels] += error * 3;
				next[e] += error * 5;
				next[e + dir * channels] += error;
				if (channels === 3) out[i + c] = level * step;
				else for (let k = 0; k < 3; k++) out[i + k] = o.mode === 3 ? (level ? light[k] : dark[k]) : level * step;
			}
		}
		[here, next] = [next, here];
		next.fill(0);
	}
	return out;
}
