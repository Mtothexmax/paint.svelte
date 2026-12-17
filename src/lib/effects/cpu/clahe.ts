// Layer: effects/cpu. The counting part of CLAHE — Contrast Limited Adaptive
// Histogram Equalization (Zuiderveld, "Contrast Limited Adaptive Histogram
// Equalization", Graphics Gems IV, 1994; the variant OpenCV implements).
//
//   1. Split the image into a grid of tiles; histogram each tile (256 bins).
//      Only this reads every pixel: `claheHistograms`, in the worker.
//   2. Clip every bin at clipLimit × (tile pixels / 256) and spread the
//      clipped excess evenly over all bins — this caps how much a tile's
//      contrast can be stretched (plain AHE amplifies noise in flat areas).
//   3. Each tile's cumulative histogram becomes its tone curve (2 and 3:
//      `claheCurves`).
//   4. Every pixel blends the curves of the four nearest tile centres
//      bilinearly, so tile borders do not show: the shader in
//      ../adjustments/clahe.ts.
//
// Colour: 'Luminance' equalises CIE L* (Lab) and keeps a* b*, so hues do not
// shift; 'RGB channels' equalises R, G, B independently (stronger, but
// shifts colours). Transparent pixels are left out of the histograms.

export interface ClaheGrid {
	tilesX: number;
	tilesY: number;
	/** 0 = luminance (Lab L*), 1 = RGB channels. */
	mode: number;
}

/** Tile border i of n along `size` pixels (the shader uses the same one). */
const border = (i: number, n: number, size: number) => Math.floor((i * size) / n + 0.5);

function tileOf(size: number, n: number): Uint16Array {
	const out = new Uint16Array(size);
	for (let i = 0; i < n; i++) out.fill(i, border(i, n, size), border(i + 1, n, size));
	return out;
}

const STEPS = 65535;
/** L* bin (0..255) of a linear luminance of i / STEPS. */
function lightnessBins(): Uint8Array {
	const bins = new Uint8Array(STEPS + 1);
	for (let i = 0; i <= STEPS; i++) {
		const y = i / STEPS;
		const f = y > 216 / 24389 ? Math.cbrt(y) : ((24389 / 27) * y + 16) / 116;
		bins[i] = Math.round((116 * f - 16) * 2.55);
	}
	return bins;
}

/** Pixel counts, 256 bins per tile (row by row), then per channel in RGB mode. */
export function claheHistograms(src: Uint8ClampedArray, w: number, h: number, { tilesX, tilesY, mode }: ClaheGrid): Uint32Array {
	const plane = tilesX * tilesY * 256;
	const hist = new Uint32Array(plane * (mode === 1 ? 3 : 1));
	const columns = tileOf(w, tilesX);
	const rows = tileOf(h, tilesY);
	const bins = lightnessBins();
	const linear = new Float32Array(256);
	for (let i = 0; i < 256; i++) {
		const c = i / 255;
		linear[i] = STEPS * (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
	}
	for (let y = 0, i = 0; y < h; y++) {
		const row = rows[y] * tilesX;
		for (let x = 0; x < w; x++, i += 4) {
			if (!src[i + 3]) continue;
			const tile = (row + columns[x]) * 256;
			if (mode === 1) {
				hist[tile + src[i]]++;
				hist[plane + tile + src[i + 1]]++;
				hist[2 * plane + tile + src[i + 2]]++;
			} else {
				const Y = 0.2126729 * linear[src[i]] + 0.7151522 * linear[src[i + 1]] + 0.072175 * linear[src[i + 2]];
				hist[tile + bins[(Y + 0.5) | 0]]++;
			}
		}
	}
	return hist;
}

/** The tone curves as RGBA cells, 256 wide, one row per tile, in 0..1 — the
 * red one only when there is a single channel. */
export function claheCurves(hist: Uint32Array, { tilesX, tilesY, mode }: ClaheGrid, clipLimit: number): Float32Array {
	const plane = tilesX * tilesY * 256;
	const curves = new Float32Array(plane * 4);
	const bins = new Float64Array(256);
	for (let c = 0; c < (mode === 1 ? 3 : 1); c++) {
		for (let tile = 0; tile < plane; tile += 256) {
			let count = 0;
			for (let v = 0; v < 256; v++) count += bins[v] = hist[c * plane + tile + v];
			if (count === 0) {
				for (let v = 0; v < 256; v++) curves[(tile + v) * 4 + c] = v / 255;
				continue;
			}
			// Clip and redistribute (one pass, like OpenCV: the redistributed
			// part may poke slightly above the limit again — harmless).
			const limit = Math.max(1, (Math.max(1, clipLimit) * count) / 256);
			let excess = 0;
			for (let v = 0; v < 256; v++) {
				if (bins[v] > limit) {
					excess += bins[v] - limit;
					bins[v] = limit;
				}
			}
			const add = excess / 256;
			let sum = 0;
			for (let v = 0; v < 256; v++) {
				sum += bins[v] + add;
				curves[(tile + v) * 4 + c] = Math.min(1, sum / count);
			}
		}
	}
	return curves;
}
