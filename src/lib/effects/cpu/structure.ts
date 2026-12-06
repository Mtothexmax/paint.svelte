// Layer: effects/cpu. "Structure" — local-contrast enhancement in the spirit
// of Snapseed's Structure / Nik's Detail Extractor:
//
//   1. Work on luminance L (Rec. 709) so colours do not shift.
//   2. detail = L − blur(L) at TWO scales (fine: radius, coarse: 3 × radius)
//      — fine texture plus a little mid-size "clarity".
//   3. Halo control: each detail band goes through a soft limiter
//      (x / (1 + |x| / knee)), so strong edges are boosted far less than
//      fine texture → no bright/dark fringes around high-contrast edges.
//   4. Tone protection: the boost fades out towards deep shadows and bright
//      highlights (they would otherwise clip or turn noisy).
//   5. The luminance change is added to R, G and B equally.
//
// Negative amounts soften structure instead (a gentle "anti-clarity").
// Blurs are triple box blurs (≈ Gaussian) via running sums — O(n) per pass.

export interface StructureOptions {
	/** −100 … 100 */
	amount: number;
	/** Detail size in px (fine band radius; the coarse band uses 3×). */
	radius: number;
	/** 0 … 100: how much shadows / highlights are spared. */
	protect: number;
}

/** One horizontal + vertical box blur pass of radius r (in place via tmp). */
function boxPass(src: Float32Array, dst: Float32Array, tmp: Float32Array, w: number, h: number, r: number): void {
	if (r < 1) {
		dst.set(src);
		return;
	}
	const inv = 1 / (2 * r + 1);
	// horizontal: src → tmp
	for (let y = 0; y < h; y++) {
		const row = y * w;
		let acc = 0;
		for (let k = -r; k <= r; k++) acc += src[row + Math.min(w - 1, Math.max(0, k))];
		for (let x = 0; x < w; x++) {
			tmp[row + x] = acc * inv;
			const add = Math.min(w - 1, x + r + 1);
			const sub = Math.max(0, x - r);
			acc += src[row + add] - src[row + sub];
		}
	}
	// vertical: tmp → dst
	for (let x = 0; x < w; x++) {
		let acc = 0;
		for (let k = -r; k <= r; k++) acc += tmp[Math.min(h - 1, Math.max(0, k)) * w + x];
		for (let y = 0; y < h; y++) {
			dst[y * w + x] = acc * inv;
			const add = Math.min(h - 1, y + r + 1);
			const sub = Math.max(0, y - r);
			acc += tmp[add * w + x] - tmp[sub * w + x];
		}
	}
}

/** ≈ Gaussian blur with standard deviation ~radius (three box passes). */
function blur(src: Float32Array, w: number, h: number, radius: number): Float32Array {
	const r = Math.max(1, Math.round(radius / 1.7));
	const a = new Float32Array(src.length);
	const b = new Float32Array(src.length);
	const tmp = new Float32Array(src.length);
	boxPass(src, a, tmp, w, h, r);
	boxPass(a, b, tmp, w, h, r);
	boxPass(b, a, tmp, w, h, r);
	return a;
}

/**
 * Applies Structure to straight RGBA pixels. `mask` (optional, 0..255 per
 * pixel) limits where it is applied; alpha is kept.
 */
export function structure(
	src: Uint8ClampedArray,
	w: number,
	h: number,
	o: StructureOptions,
	mask?: Uint8Array
): Uint8ClampedArray {
	const out = new Uint8ClampedArray(src);
	const amount = Math.max(-100, Math.min(100, o.amount)) / 100;
	if (amount === 0 || w < 2 || h < 2) return out;
	const n = w * h;
	const L = new Float32Array(n);
	for (let i = 0; i < n; i++) {
		const k = i * 4;
		L[i] = (0.2126 * src[k] + 0.7152 * src[k + 1] + 0.0722 * src[k + 2]) / 255;
	}
	const radius = Math.max(1, o.radius);
	const fine = blur(L, w, h, radius);
	const coarse = blur(L, w, h, radius * 3);
	const protect = Math.max(0, Math.min(100, o.protect)) / 100;
	// Gains: positive amounts sharpen local contrast, negative ones smooth it.
	const gFine = amount > 0 ? amount * 2.2 : amount * 0.9;
	const gCoarse = amount > 0 ? amount * 0.8 : amount * 0.6;
	const knee = 0.06; // limiter knee in luminance units (halo control)
	const limit = (x: number) => x / (1 + Math.abs(x) / knee);
	for (let i = 0; i < n; i++) {
		const m = mask ? mask[i] / 255 : 1;
		if (m <= 0) continue;
		const l = L[i];
		const dFine = limit(l - fine[i]);
		const dCoarse = limit(fine[i] - coarse[i]);
		// Tone protection: 1 in the midtones, fading to (1 − protect) at 0 / 1.
		const edge = (2 * l - 1) * (2 * l - 1);
		const tone = 1 - protect * edge * edge;
		const delta = (gFine * dFine + gCoarse * dCoarse) * tone * m * 255;
		const k = i * 4;
		out[k] = src[k] + delta;
		out[k + 1] = src[k + 1] + delta;
		out[k + 2] = src[k + 2] + delta;
	}
	return out;
}
