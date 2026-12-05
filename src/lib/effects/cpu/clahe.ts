// Layer: effects/cpu. CLAHE — Contrast Limited Adaptive Histogram
// Equalization (Zuiderveld, "Contrast Limited Adaptive Histogram
// Equalization", Graphics Gems IV, 1994; the variant OpenCV implements).
//
//   1. Split the image into a grid of tiles; histogram each tile (256 bins).
//   2. Clip every bin at clipLimit × (tile pixels / 256) and spread the
//      clipped excess evenly over all bins — this caps how much a tile's
//      contrast can be stretched (plain AHE amplifies noise in flat areas).
//   3. Each tile's cumulative histogram becomes its tone curve.
//   4. Every pixel blends the curves of the four nearest tile centres
//      bilinearly, so tile borders do not show.
//
// Colour: 'Luminance' equalises CIE L* (Lab) and keeps a* b*, so hues do not
// shift; 'RGB channels' equalises R, G, B independently (stronger, but
// shifts colours). Transparent pixels are left out of the histograms and
// keep their alpha.

export interface ClaheOptions {
	/** Contrast limit (1 = no change … ~4 strong; OpenCV's clipLimit). */
	clipLimit: number;
	/** Tiles per row and per column (OpenCV tileGridSize). */
	tiles: number;
	/** 0 = luminance (Lab L*), 1 = RGB channels. */
	mode: number;
	/** 0..100: blend between the original (0) and the full result (100). */
	amount: number;
}

/** Equalises one 0..255 plane (float in/out) in place. */
function clahePlane(
	plane: Float32Array,
	opaque: Uint8Array,
	w: number,
	h: number,
	tilesX: number,
	tilesY: number,
	clipLimit: number
): void {
	const xs = new Int32Array(tilesX + 1);
	const ys = new Int32Array(tilesY + 1);
	for (let i = 0; i <= tilesX; i++) xs[i] = Math.round((i * w) / tilesX);
	for (let i = 0; i <= tilesY; i++) ys[i] = Math.round((i * h) / tilesY);

	// Tone curve per tile: luts[(ty * tilesX + tx) * 256 + v] in 0..255.
	const luts = new Float32Array(tilesX * tilesY * 256);
	const hist = new Float64Array(256);
	for (let ty = 0; ty < tilesY; ty++) {
		for (let tx = 0; tx < tilesX; tx++) {
			hist.fill(0);
			let count = 0;
			for (let y = ys[ty]; y < ys[ty + 1]; y++) {
				for (let x = xs[tx]; x < xs[tx + 1]; x++) {
					const i = y * w + x;
					if (!opaque[i]) continue;
					const v = plane[i];
					hist[v <= 0 ? 0 : v >= 255 ? 255 : Math.round(v)]++;
					count++;
				}
			}
			const lut = (ty * tilesX + tx) * 256;
			if (count === 0) {
				for (let v = 0; v < 256; v++) luts[lut + v] = v;
				continue;
			}
			// Clip and redistribute (one pass, like OpenCV: the redistributed
			// part may poke slightly above the limit again — harmless).
			const limit = Math.max(1, (clipLimit * count) / 256);
			let excess = 0;
			for (let v = 0; v < 256; v++) {
				if (hist[v] > limit) {
					excess += hist[v] - limit;
					hist[v] = limit;
				}
			}
			const add = excess / 256;
			let cum = 0;
			const scale = 255 / count;
			for (let v = 0; v < 256; v++) {
				cum += hist[v] + add;
				luts[lut + v] = Math.min(255, cum * scale);
			}
		}
	}

	// Bilinear blend of the four nearest tile curves (tile centres).
	const cx = new Float32Array(tilesX);
	const cy = new Float32Array(tilesY);
	for (let i = 0; i < tilesX; i++) cx[i] = (xs[i] + xs[i + 1] - 1) / 2;
	for (let i = 0; i < tilesY; i++) cy[i] = (ys[i] + ys[i + 1] - 1) / 2;
	const neighbours = (c: Float32Array, n: number, p: number): [number, number, number] => {
		if (p <= c[0]) return [0, 0, 0];
		if (p >= c[n - 1]) return [n - 1, n - 1, 0];
		let i = 0;
		while (c[i + 1] < p) i++;
		return [i, i + 1, (p - c[i]) / (c[i + 1] - c[i])];
	};
	const colX = Array.from({ length: w }, (_, x) => neighbours(cx, tilesX, x));
	for (let y = 0; y < h; y++) {
		const [y0, y1, fy] = neighbours(cy, tilesY, y);
		for (let x = 0; x < w; x++) {
			const i = y * w + x;
			if (!opaque[i]) continue;
			const [x0, x1, fx] = colX[x];
			const pv = plane[i];
			const v = pv <= 0 ? 0 : pv >= 255 ? 255 : Math.round(pv);
			const a = luts[(y0 * tilesX + x0) * 256 + v];
			const b = luts[(y0 * tilesX + x1) * 256 + v];
			const c = luts[(y1 * tilesX + x0) * 256 + v];
			const d = luts[(y1 * tilesX + x1) * 256 + v];
			const top = a + (b - a) * fx;
			const bottom = c + (d - c) * fx;
			plane[i] = top + (bottom - top) * fy;
		}
	}
}

// ---------------------------------------------------------------- sRGB ↔ Lab

const toLinear = new Float32Array(256);
for (let i = 0; i < 256; i++) {
	const c = i / 255;
	toLinear[i] = c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}
const fromLinear = (c: number) =>
	255 * (c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(Math.max(0, c), 1 / 2.4) - 0.055);

// D65 reference white.
const XN = 0.95047;
const ZN = 1.08883;
const labF = (t: number) => (t > 216 / 24389 ? Math.cbrt(t) : (24389 / 27 * t + 16) / 116);
const labFInv = (t: number) => (t * t * t > 216 / 24389 ? t * t * t : (116 * t - 16) / (24389 / 27));

export function clahe(src: Uint8ClampedArray, w: number, h: number, o: ClaheOptions): Uint8ClampedArray {
	const n = w * h;
	const tiles = Math.max(1, Math.min(64, Math.round(o.tiles)));
	const tilesX = Math.min(tiles, w);
	const tilesY = Math.min(tiles, h);
	const clip = Math.max(1, o.clipLimit);
	const amount = Math.max(0, Math.min(100, o.amount)) / 100;
	const opaque = new Uint8Array(n);
	for (let i = 0; i < n; i++) opaque[i] = src[i * 4 + 3] !== 0 ? 1 : 0;
	const out = new Uint8ClampedArray(src.length);

	if (o.mode === 1) {
		const plane = new Float32Array(n);
		for (let c = 0; c < 3; c++) {
			for (let i = 0; i < n; i++) plane[i] = src[i * 4 + c];
			clahePlane(plane, opaque, w, h, tilesX, tilesY, clip);
			for (let i = 0; i < n; i++) {
				const s = src[i * 4 + c];
				out[i * 4 + c] = s + (plane[i] - s) * amount;
			}
		}
	} else {
		// L* scaled to 0..255 for the histograms; a*, b* kept per pixel.
		const L = new Float32Array(n);
		const A = new Float32Array(n);
		const Bv = new Float32Array(n);
		for (let i = 0; i < n; i++) {
			const r = toLinear[src[i * 4]];
			const g = toLinear[src[i * 4 + 1]];
			const b = toLinear[src[i * 4 + 2]];
			const fx = labF((0.4124564 * r + 0.3575761 * g + 0.1804375 * b) / XN);
			const fy = labF(0.2126729 * r + 0.7151522 * g + 0.072175 * b);
			const fz = labF((0.0193339 * r + 0.119192 * g + 0.9503041 * b) / ZN);
			L[i] = (116 * fy - 16) * 2.55;
			A[i] = 500 * (fx - fy);
			Bv[i] = 200 * (fy - fz);
		}
		const L0 = L.slice();
		clahePlane(L, opaque, w, h, tilesX, tilesY, clip);
		for (let i = 0; i < n; i++) {
			const l = (L0[i] + (L[i] - L0[i]) * amount) / 2.55;
			const fy = (l + 16) / 116;
			const x = XN * labFInv(fy + A[i] / 500);
			const y = labFInv(fy);
			const z = ZN * labFInv(fy - Bv[i] / 200);
			out[i * 4] = fromLinear(3.2404542 * x - 1.5371385 * y - 0.4985314 * z);
			out[i * 4 + 1] = fromLinear(-0.969266 * x + 1.8760108 * y + 0.041556 * z);
			out[i * 4 + 2] = fromLinear(0.0556434 * x - 0.2040259 * y + 1.0572252 * z);
		}
	}
	for (let i = 0; i < n; i++) {
		out[i * 4 + 3] = src[i * 4 + 3];
		if (!opaque[i]) {
			out[i * 4] = src[i * 4];
			out[i * 4 + 1] = src[i * 4 + 1];
			out[i * 4 + 2] = src[i * 4 + 2];
		}
	}
	return out;
}
