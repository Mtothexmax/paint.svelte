// Layer: effects/cpu. Exact median (any percentile) over a round window, per
// channel, as Paint.NET computes it. Each row slides a histogram per channel
// along: one step adds the window's new right edge and drops its old left
// edge, so a pixel costs a few additions per window row instead of a sort.
// Only pixels inside the picture count, so the edges keep their colours.

export interface MedianOptions {
	radius: number;
	/** 0..100 */
	percentile: number;
}

export function median(src: Uint8ClampedArray, width: number, height: number, opts: MedianOptions): Uint8ClampedArray {
	const r = Math.max(1, Math.round(opts.radius));
	const p = Math.min(1, Math.max(0, opts.percentile / 100));
	const out = new Uint8ClampedArray(src.length);
	// Half width of the window in each of its rows: dx² + dy² <= r².
	const half = new Int32Array(2 * r + 1);
	for (let dy = -r; dy <= r; dy++) half[dy + r] = Math.floor(Math.sqrt(r * r - dy * dy));
	const plane = new Uint8Array(width * height);
	const hist = new Int32Array(256);

	// One channel at a time: its values lie close together in memory, and the
	// running answer stays in registers.
	for (let c = 0; c < 4; c++) {
		for (let i = 0; i < plane.length; i++) plane[i] = src[i * 4 + c];
		for (let y = 0; y < height; y++) {
			hist.fill(0);
			let n = 0;
			const y0 = Math.max(0, y - r);
			const y1 = Math.min(height - 1, y + r);
			for (let yy = y0; yy <= y1; yy++) {
				const row = yy * width;
				const x1 = Math.min(width - 1, half[yy - y + r]);
				for (let xx = 0; xx <= x1; xx++) hist[plane[row + xx]]++;
				n += x1 + 1;
			}
			/** The current answer, and how many values lie below it. */
			let v = 0;
			let below = 0;
			for (let x = 0; ; ) {
				// Move the answer to the wanted rank.
				const k = Math.floor(p * (n - 1));
				while (below > k) below -= hist[--v];
				while (below + hist[v] <= k) below += hist[v++];
				out[(y * width + x) * 4 + c] = v;
				if (++x >= width) break;
				// Slide right by one: the left edge leaves, a new right edge comes.
				for (let yy = y0; yy <= y1; yy++) {
					const h = half[yy - y + r];
					const row = yy * width;
					const gone = x - 1 - h;
					const come = x + h;
					if (gone >= 0) {
						const g = plane[row + gone];
						hist[g]--;
						// Without a branch: the sign bit says whether g < v.
						below -= (g - v) >>> 31;
						n--;
					}
					if (come < width) {
						const a = plane[row + come];
						hist[a]++;
						below += (a - v) >>> 31;
						n++;
					}
				}
			}
		}
	}
	return out;
}
