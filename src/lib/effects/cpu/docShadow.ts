// Layer: effects/cpu. Document shadow removal by background division —
// the classic OpenCV recipe from Dan Mašek's Stack Overflow answer
// (https://stackoverflow.com/a/44752405, CC BY-SA 4.0), per colour channel:
//
//     dilated = dilate(plane, ones(7×7))      // max filter: erases the text
//     bg      = medianBlur(dilated, 21)       // smooth paper + shadow estimate
//     diff    = 255 − |plane − bg|            // paper → white, ink stays dark
//     norm    = normalize(diff, 0..255, MINMAX)   (optional)
//
// Implementation notes: the max filter is separable (row pass, column pass);
// the 21×21 median is Huang's sliding-window histogram median (O(k) per pixel
// instead of O(k²) or a sort), with a running "count below median" so the
// median moves incrementally. Borders replicate (OpenCV's medianBlur
// default). Alpha is passed through unchanged.

export interface DocShadowOptions {
	/** Dilation kernel radius r → (2r+1)² square (answer: 3 → 7×7). */
	dilateRadius: number;
	/** Median kernel radius r → (2r+1)² square (answer: 10 → 21×21). */
	medianRadius: number;
	/** 1 = min-max normalise each channel to 0..255 (answer's `result_norm`). */
	normalize: number;
}

/** Separable square max filter (dilation), replicate borders. */
function dilate(src: Uint8Array, w: number, h: number, r: number): Uint8Array {
	if (r <= 0) return src.slice();
	const tmp = new Uint8Array(w * h);
	const out = new Uint8Array(w * h);
	for (let y = 0; y < h; y++) {
		const row = y * w;
		for (let x = 0; x < w; x++) {
			const x0 = x - r < 0 ? 0 : x - r;
			const x1 = x + r >= w ? w - 1 : x + r;
			let m = 0;
			for (let i = x0; i <= x1; i++) if (src[row + i] > m) m = src[row + i];
			tmp[row + x] = m;
		}
	}
	for (let x = 0; x < w; x++) {
		for (let y = 0; y < h; y++) {
			const y0 = y - r < 0 ? 0 : y - r;
			const y1 = y + r >= h ? h - 1 : y + r;
			let m = 0;
			for (let i = y0; i <= y1; i++) {
				const v = tmp[i * w + x];
				if (v > m) m = v;
			}
			out[y * w + x] = m;
		}
	}
	return out;
}

/** Huang sliding-histogram median over a (2r+1)² window, replicate borders. */
function medianBlur(src: Uint8Array, w: number, h: number, r: number): Uint8Array {
	if (r <= 0) return src.slice();
	const out = new Uint8Array(w * h);
	const size = 2 * r + 1;
	const half = (size * size + 1) >> 1; // rank of the median (1-based)
	const hist = new Int32Array(256);
	const cx = (x: number) => (x < 0 ? 0 : x >= w ? w - 1 : x);
	const cy = (y: number) => (y < 0 ? 0 : y >= h ? h - 1 : y);

	for (let y = 0; y < h; y++) {
		hist.fill(0);
		// Initial window centred on x = 0.
		for (let dy = -r; dy <= r; dy++) {
			const row = cy(y + dy) * w;
			for (let dx = -r; dx <= r; dx++) hist[src[row + cx(dx)]]++;
		}
		// Median + number of samples strictly below it.
		let med = 0;
		let below = 0;
		while (below + hist[med] < half) below += hist[med++];
		out[y * w] = med;

		for (let x = 1; x < w; x++) {
			const xOut = cx(x - r - 1);
			const xIn = cx(x + r);
			for (let dy = -r; dy <= r; dy++) {
				const row = cy(y + dy) * w;
				const vo = src[row + xOut];
				const vi = src[row + xIn];
				hist[vo]--;
				if (vo < med) below--;
				hist[vi]++;
				if (vi < med) below++;
			}
			// Re-centre: move down while too many are below, up while too few.
			while (below >= half) below -= hist[--med];
			while (below + hist[med] < half) below += hist[med++];
			out[y * w + x] = med;
		}
	}
	return out;
}

export function removeDocShadows(
	src: Uint8ClampedArray,
	w: number,
	h: number,
	o: DocShadowOptions
): Uint8ClampedArray {
	const n = w * h;
	const out = new Uint8ClampedArray(src.length);
	const rd = Math.max(0, Math.round(o.dilateRadius));
	const rm = Math.max(0, Math.round(o.medianRadius));
	const plane = new Uint8Array(n);
	for (let c = 0; c < 3; c++) {
		for (let i = 0; i < n; i++) plane[i] = src[i * 4 + c];
		const bg = medianBlur(dilate(plane, w, h, rd), w, h, rm);
		const diff = new Uint8Array(n);
		let lo = 255;
		let hi = 0;
		for (let i = 0; i < n; i++) {
			const d = 255 - Math.abs(plane[i] - bg[i]);
			diff[i] = d;
			if (src[i * 4 + 3] === 0) continue; // ignore transparent pixels for the range
			if (d < lo) lo = d;
			if (d > hi) hi = d;
		}
		const norm = o.normalize !== 0 && hi > lo;
		if (!norm) {
			for (let i = 0; i < n; i++) out[i * 4 + c] = diff[i];
			continue;
		}
		// (d − lo) · 255 / (hi − lo), rounded half to even in exact integers —
		// a float scale turned ties like 229.5 into 229.4999… (and the WebGPU
		// path, ../gpu/docShadowGpu.ts, computes the same integers).
		const den = hi - lo;
		for (let i = 0; i < n; i++) {
			const d = diff[i];
			if (d <= lo) out[i * 4 + c] = 0; // transparent pixels may lie outside the range
			else if (d >= hi) out[i * 4 + c] = 255;
			else {
				const num = (d - lo) * 255;
				const q = Math.floor(num / den);
				const rem2 = (num - q * den) * 2;
				out[i * 4 + c] = q + (rem2 > den || (rem2 === den && (q & 1) === 1) ? 1 : 0);
			}
		}
	}
	for (let i = 0; i < n; i++) out[i * 4 + 3] = src[i * 4 + 3];
	return out;
}
