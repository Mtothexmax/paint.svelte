// Layer: effects/cpu. Local-statistics binarisation — every pixel gets its own
// threshold from the mean m and standard deviation s of its (2r+1)² window:
//
//   Niblack (1986):  T = m + k · s                    (k ≈ −0.2)
//   Sauvola & Pietikäinen, "Adaptive document image binarization",
//   Pattern Recognition 33 (2000):  T = m · (1 + k · (s / R − 1)),  R = 128
//                                                      (k ≈ 0.2 … 0.5)
//   Bradley & Roth, "Adaptive Thresholding Using the Integral Image",
//   J. Graphics Tools 12(2) (2007):  T = m · (1 − t)   (t ≈ 0.15, `k` here)
//
// Luminance (Rec. 601) below T → black, else white. m and s come from two
// integral images (sum and sum of squares), so the cost per pixel does not
// depend on the window size; windows are clipped at the image border.
// Transparent pixels keep their alpha and do not count towards the windows.

export interface LocalThresholdOptions {
	/** 0 = Sauvola, 1 = Niblack, 2 = Bradley. */
	method: number;
	/** Window radius r → (2r+1)² square. */
	radius: number;
	k: number;
	/** 1 = white on black. */
	invert: number;
}

export function localThreshold(
	src: Uint8ClampedArray,
	w: number,
	h: number,
	o: LocalThresholdOptions
): Uint8ClampedArray {
	const r = Math.max(1, Math.round(o.radius));
	const W = w + 1;
	// Integral images over luminance (opaque pixels only) and pixel count.
	const sum = new Float64Array(W * (h + 1));
	const sq = new Float64Array(W * (h + 1));
	const cnt = new Uint32Array(W * (h + 1));
	const lum = new Float32Array(w * h);
	for (let y = 0; y < h; y++) {
		let rs = 0;
		let rq = 0;
		let rc = 0;
		for (let x = 0; x < w; x++) {
			const i = y * w + x;
			const l = 0.299 * src[i * 4] + 0.587 * src[i * 4 + 1] + 0.114 * src[i * 4 + 2];
			lum[i] = l;
			if (src[i * 4 + 3] !== 0) {
				rs += l;
				rq += l * l;
				rc++;
			}
			const j = (y + 1) * W + x + 1;
			sum[j] = sum[j - W] + rs;
			sq[j] = sq[j - W] + rq;
			cnt[j] = cnt[j - W] + rc;
		}
	}
	const method = o.method;
	const k = o.k;
	const black = o.invert !== 0 ? 255 : 0;
	const white = 255 - black;
	const out = new Uint8ClampedArray(src.length);
	for (let y = 0; y < h; y++) {
		const y0 = Math.max(0, y - r) * W;
		const y1 = (Math.min(h - 1, y + r) + 1) * W;
		for (let x = 0; x < w; x++) {
			const x0 = Math.max(0, x - r);
			const x1 = Math.min(w - 1, x + r) + 1;
			const n = cnt[y1 + x1] - cnt[y0 + x1] - cnt[y1 + x0] + cnt[y0 + x0];
			const i = y * w + x;
			let v = white;
			if (n > 0) {
				const m = (sum[y1 + x1] - sum[y0 + x1] - sum[y1 + x0] + sum[y0 + x0]) / n;
				const q = (sq[y1 + x1] - sq[y0 + x1] - sq[y1 + x0] + sq[y0 + x0]) / n;
				const s = Math.sqrt(Math.max(0, q - m * m));
				const t = method === 0 ? m * (1 + k * (s / 128 - 1)) : method === 1 ? m + k * s : m * (1 - k);
				if (lum[i] < t) v = black;
			}
			out[i * 4] = v;
			out[i * 4 + 1] = v;
			out[i * 4 + 2] = v;
			out[i * 4 + 3] = src[i * 4 + 3];
		}
	}
	return out;
}
