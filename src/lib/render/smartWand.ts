// Layer: render (pure CPU, no Pixi). "Smart" magic wand: a structure-aware
// alternative to the classic seed-colour flood fill.
//
// The classic wand compares every pixel to the CLICKED pixel's colour in RGB.
// That leaks through soft edges, stops in noise / JPEG blocks / fine texture
// and breaks colour gradients (a sky) into bands. The smart wand combines a
// few cheap, well-known tricks instead of one heavy segmentation:
//
// 1. Perceptual features: CIE Lab (+ alpha), so the tolerance means roughly
//    the same visual difference for every hue and brightness.
// 2. Edge-preserving smoothing: the Domain Transform recursive filter
//    (Gastal & Oliveira, SIGGRAPH 2011) — O(n), a few 1D passes — flattens
//    noise and fine texture inside regions but keeps object edges sharp.
// 3. Seeded region growing against the REGION's statistics (Adams & Bischof
//    1994), not the seed pixel: a bucket priority queue always takes the most
//    similar border pixel first (watershed-like, stable boundaries); a pixel
//    joins when it is within the tolerance of the running region mean, widened
//    by the region's own spread — the local adaptivity Felzenszwalb–
//    Huttenlocher graph segmentation uses (Int(C) + k/|C|), but grown from the
//    click only, so it costs nothing outside the selected object.
// 4. Edge barrier (geodesic flavour): growth never crosses a step between two
//    neighbours larger than an edge threshold, so a slow gradient is followed
//    while a real edge stops it even when the colours on both sides are close.
// 5. Local contrast normalisation: thresholds widen by the local texture
//    strength (mean neighbour step in a 7×7 window), so a noisy / textured
//    surface is one region while a single clean edge still stops growth.
// 6. Leak cut (opening by reconstruction from the click): connections
//    thinner than ~5 px (a mortar line, an anti-aliased seam) are cut.
// 7. Hole filling: small enclosed specks (highlights, texture dots) inside the
//    region are filled, so the selection is one solid piece.
//
// Cost: one O(n) preparation (cached while the pixels are unchanged, so
// tolerance changes and repeat clicks are cheap), then work proportional to
// the region. Images above ~3 MP are analysed on a coarser grid and the
// outline is re-decided at full resolution.

/**
 * Prepared, smoothed per-pixel features (L, a, b, alpha), reusable. Large
 * images are analysed on a coarser grid (`scale` px per cell, ≤ ~3 MP); the
 * mask is then scaled up and its edge band re-decided at full resolution.
 */
export interface SmartWandPrep {
	/** Image size (full resolution). */
	width: number;
	height: number;
	/** Analysis grid: `scale` image px per cell, gw × gh cells. */
	scale: number;
	gw: number;
	gh: number;
	/** 4 floats per cell: L·α, a·α, b·α, α·100 (Lab units). */
	feat: Float32Array;
	/** Local texture strength per cell: the mean neighbour step (smoothed
	 * features) in a 7×7 window. */
	texture: Float32Array;
	/** The full-resolution pixels (edge refinement when scale > 1). */
	straight: Uint8ClampedArray;
}

/** Cells the analysis grid may have (larger images are downsampled). */
const MAX_GRID_PIXELS = 3_000_000;

const SRGB_TO_LINEAR = (() => {
	const t = new Float32Array(256);
	for (let i = 0; i < 256; i++) {
		const c = i / 255;
		t[i] = c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
	}
	return t;
})();

// Lab's cube-root curve as a lookup table (linear interpolation) — the prep
// pass calls it three times per pixel.
const LAB_F_SIZE = 4096;
const LAB_F_MAX = 1.1;
const LAB_F = (() => {
	const t = new Float32Array(LAB_F_SIZE + 1);
	for (let i = 0; i <= LAB_F_SIZE; i++) {
		const v = (i / LAB_F_SIZE) * LAB_F_MAX;
		t[i] = v > 0.008856 ? Math.cbrt(v) : 7.787 * v + 16 / 116;
	}
	return t;
})();

function labF(t: number): number {
	const p = (t <= 0 ? 0 : t >= LAB_F_MAX ? LAB_F_MAX : t) * (LAB_F_SIZE / LAB_F_MAX);
	const i = p | 0;
	if (i >= LAB_F_SIZE) return LAB_F[LAB_F_SIZE];
	return LAB_F[i] + (LAB_F[i + 1] - LAB_F[i]) * (p - i);
}

/** One straight-alpha RGBA pixel → Lab+alpha feature (premultiplied by
 * alpha, so every fully transparent pixel is the same "colour"). */
function featureInto(r8: number, g8: number, b8: number, a8: number, f: Float32Array, o: number): void {
	const r = SRGB_TO_LINEAR[r8];
	const g = SRGB_TO_LINEAR[g8];
	const b = SRGB_TO_LINEAR[b8];
	const a = a8 / 255;
	const fx = labF((0.4124564 * r + 0.3575761 * g + 0.1804375 * b) / 0.95047);
	const fy = labF(0.2126729 * r + 0.7151522 * g + 0.072175 * b);
	const fz = labF((0.0193339 * r + 0.119192 * g + 0.9503041 * b) / 1.08883);
	f[o] = (116 * fy - 16) * a;
	f[o + 1] = 500 * (fx - fy) * a;
	f[o + 2] = 200 * (fy - fz) * a;
	f[o + 3] = a * 100;
}

/** Straight-alpha RGBA bytes → Lab+alpha features. */
function toFeatures(straight: Uint8ClampedArray, n: number): Float32Array {
	const f = new Float32Array(n * 4);
	for (let o = 0; o < n * 4; o += 4) featureInto(straight[o], straight[o + 1], straight[o + 2], straight[o + 3], f, o);
	return f;
}

/** Box-downsamples straight RGBA by `k` (alpha-weighted colour). */
function downsample(src: Uint8ClampedArray, w: number, h: number, k: number, gw: number, gh: number): Uint8ClampedArray {
	const out = new Uint8ClampedArray(gw * gh * 4);
	for (let gy = 0; gy < gh; gy++) {
		const y1 = Math.min(h, (gy + 1) * k);
		for (let gx = 0; gx < gw; gx++) {
			const x1 = Math.min(w, (gx + 1) * k);
			let r = 0, g = 0, b = 0, a = 0, c = 0;
			for (let y = gy * k; y < y1; y++) {
				for (let x = gx * k; x < x1; x++) {
					const o = (y * w + x) * 4;
					const al = src[o + 3];
					r += src[o] * al;
					g += src[o + 1] * al;
					b += src[o + 2] * al;
					a += al;
					c++;
				}
			}
			const o = (gy * gw + gx) * 4;
			if (a > 0) {
				out[o] = r / a;
				out[o + 1] = g / a;
				out[o + 2] = b / a;
			}
			out[o + 3] = a / c;
		}
	}
	return out;
}

const W_STEP = 4; // weight table resolution: 1/4 feature unit
const W_TABLE = 4 * 512;

/**
 * Domain Transform edge-preserving smoothing, recursive-filter variant
 * (Gastal & Oliveira 2011), in place. `sigmaS` is the spatial extent in px,
 * `sigmaR` the range (feature difference) at which smoothing stops.
 */
function domainTransformSmooth(f: Float32Array, w: number, h: number, sigmaS: number, sigmaR: number, iterations = 3): void {
	const n = w * h;
	const ratio = sigmaS / sigmaR;
	// Feature differences from the ORIGINAL features: dH[i] between i-1 and i
	// (same row), dV[i] between i-w and i. The domain-transform derivative is
	// 1 + ratio·d; its weight a^(1+ratio·d) comes from a per-pass table.
	const dH = new Float32Array(n);
	const dV = new Float32Array(n);
	for (let y = 0; y < h; y++) {
		const row = y * w;
		for (let x = 0; x < w; x++) {
			const i = row + x;
			const o = i * 4;
			if (x > 0) {
				const p = o - 4;
				dH[i] =
					(Math.abs(f[o] - f[p]) + Math.abs(f[o + 1] - f[p + 1]) + Math.abs(f[o + 2] - f[p + 2]) + Math.abs(f[o + 3] - f[p + 3]));
			}
			if (y > 0) {
				const p = o - w * 4;
				dV[i] =
					(Math.abs(f[o] - f[p]) + Math.abs(f[o + 1] - f[p + 1]) + Math.abs(f[o + 2] - f[p + 2]) + Math.abs(f[o + 3] - f[p + 3]));
			}
		}
	}
	const V = new Float32Array(n);
	const wTable = new Float32Array(W_TABLE);
	for (let it = 0; it < iterations; it++) {
		const sigmaH = (sigmaS * Math.sqrt(3) * Math.pow(2, iterations - it - 1)) / Math.sqrt(Math.pow(4, iterations) - 1);
		const lnA = -Math.SQRT2 / sigmaH;
		for (let k = 0; k < W_TABLE; k++) wTable[k] = Math.exp((1 + ratio * (k / W_STEP)) * lnA);
		const weight = (d: number): number => wTable[Math.min(W_TABLE - 1, (d * W_STEP) | 0)];
		// Horizontal pass (left → right, then right → left).
		for (let i = 0; i < n; i++) V[i] = weight(dH[i]);
		for (let y = 0; y < h; y++) {
			const row = y * w;
			for (let x = 1; x < w; x++) {
				const i = row + x;
				const v = V[i];
				const o = i * 4;
				f[o] += v * (f[o - 4] - f[o]);
				f[o + 1] += v * (f[o - 3] - f[o + 1]);
				f[o + 2] += v * (f[o - 2] - f[o + 2]);
				f[o + 3] += v * (f[o - 1] - f[o + 3]);
			}
			for (let x = w - 2; x >= 0; x--) {
				const i = row + x;
				const v = V[i + 1];
				const o = i * 4;
				f[o] += v * (f[o + 4] - f[o]);
				f[o + 1] += v * (f[o + 5] - f[o + 1]);
				f[o + 2] += v * (f[o + 6] - f[o + 2]);
				f[o + 3] += v * (f[o + 7] - f[o + 3]);
			}
		}
		// Vertical pass (top → bottom, then bottom → top), row-major for cache.
		for (let i = 0; i < n; i++) V[i] = weight(dV[i]);
		const s = w * 4;
		for (let y = 1; y < h; y++) {
			const row = y * w;
			for (let x = 0; x < w; x++) {
				const i = row + x;
				const v = V[i];
				const o = i * 4;
				f[o] += v * (f[o - s] - f[o]);
				f[o + 1] += v * (f[o - s + 1] - f[o + 1]);
				f[o + 2] += v * (f[o - s + 2] - f[o + 2]);
				f[o + 3] += v * (f[o - s + 3] - f[o + 3]);
			}
		}
		for (let y = h - 2; y >= 0; y--) {
			const row = y * w;
			for (let x = 0; x < w; x++) {
				const i = row + x;
				const v = V[i + w];
				const o = i * 4;
				f[o] += v * (f[o + s] - f[o]);
				f[o + 1] += v * (f[o + s + 1] - f[o + 1]);
				f[o + 2] += v * (f[o + s + 2] - f[o + 2]);
				f[o + 3] += v * (f[o + s + 3] - f[o + 3]);
			}
		}
	}
}

/** One O(n) preparation per layer state (cache it for tolerance changes). */
export function prepareSmartWand(straight: Uint8ClampedArray, width: number, height: number): SmartWandPrep {
	const scale = Math.max(1, Math.ceil(Math.sqrt((width * height) / MAX_GRID_PIXELS)));
	const gw = Math.ceil(width / scale);
	const gh = Math.ceil(height / scale);
	const grid = scale === 1 ? straight : downsample(straight, width, height, scale, gw, gh);
	const feat = toFeatures(grid, gw * gh);
	// Spatial extent grows a little with the image so texture is judged at a
	// similar relative scale; the range keeps real edges (ΔE ≳ 15) sharp.
	const sigmaS = Math.max(2, Math.min(10, Math.max(gw, gh) / 250));
	domainTransformSmooth(feat, gw, gh, sigmaS, 12);
	return { width, height, scale, gw, gh, feat, texture: textureStrength(feat, gw, gh, 3), straight };
}

/**
 * Local contrast normalisation: per pixel the larger step to its right / lower
 * neighbour, box-averaged over a (2r+1)² window (separable running sums, O(n)).
 * Texture and noise give every pixel a step, so the average is about the
 * texture's own step; a single clean edge contributes only along one line, so
 * near it the average is just ~step/(2r+1) — the thresholds widened by this
 * value still stop at edges.
 */
function textureStrength(f: Float32Array, w: number, h: number, r: number): Float32Array {
	const n = w * h;
	const g = new Float32Array(n);
	for (let y = 0; y < h; y++) {
		for (let x = 0; x < w; x++) {
			const i = y * w + x;
			const o = i * 4;
			let best = 0;
			if (x < w - 1) {
				const a = f[o] - f[o + 4], b = f[o + 1] - f[o + 5], c = f[o + 2] - f[o + 6], d = f[o + 3] - f[o + 7];
				best = a * a + b * b + c * c + d * d;
			}
			if (y < h - 1) {
				const p = o + w * 4;
				const a = f[o] - f[p], b = f[o + 1] - f[p + 1], c = f[o + 2] - f[p + 2], d = f[o + 3] - f[p + 3];
				const v = a * a + b * b + c * c + d * d;
				if (v > best) best = v;
			}
			g[i] = Math.sqrt(best);
		}
	}
	// Horizontal box sum into tmp, then vertical box sum back into g (window
	// clipped at the borders; divided by the full area, which only lowers the
	// value at the image border).
	const tmp = new Float32Array(n);
	for (let y = 0; y < h; y++) {
		const row = y * w;
		let acc = 0;
		for (let x = 0; x <= Math.min(r, w - 1); x++) acc += g[row + x];
		for (let x = 0; x < w; x++) {
			tmp[row + x] = acc;
			if (x + r + 1 < w) acc += g[row + x + r + 1];
			if (x - r >= 0) acc -= g[row + x - r];
		}
	}
	const out = g;
	const col = new Float32Array(h);
	for (let x = 0; x < w; x++) {
		for (let y = 0; y < h; y++) col[y] = tmp[y * w + x];
		let acc = 0;
		for (let y = 0; y <= Math.min(r, h - 1); y++) acc += col[y];
		for (let y = 0; y < h; y++) {
			out[y * w + x] = acc;
			if (y + r + 1 < h) acc += col[y + r + 1];
			if (y - r >= 0) acc -= col[y - r];
		}
	}
	const area = (2 * r + 1) * (2 * r + 1);
	for (let i = 0; i < n; i++) out[i] /= area;
	return out;
}

const BUCKETS = 2048;
const KEY_SCALE = 8; // bucket = distance · 8 (ΔE 0..256)

/** Local texture widens the thresholds by this factor (see textureStrength):
 * a step / distance that is ordinary for the texture around it is no edge. */
const TEX = 1.5;

/**
 * The smart-wand mask (0/255 per image pixel) for a click at image px
 * (sx, sy). `tolerance` 0..100 (%), `mode` contiguous (grown region) or global
 * (every pixel that matches the grown region's colour statistics).
 */
export function smartWandMask(
	prep: SmartWandPrep,
	sx: number,
	sy: number,
	tolerance: number,
	mode: 'contiguous' | 'global'
): Uint8Array {
	const k = prep.scale;
	const g = growOnGrid(prep, Math.floor(sx / k), Math.floor(sy / k), tolerance, mode);
	return k === 1 ? g.mask : upsampleRefined(prep, g);
}

interface GridResult {
	/** 0/255 per grid cell. */
	mask: Uint8Array;
	/** Region mean feature and the allowed distance to it (before texture). */
	mean: [number, number, number, number];
	allowed: number;
}

/**
 * Scales a grid mask up to image pixels. Cells whose 4 neighbours agree are
 * copied; along the region edge every pixel is re-decided at full resolution
 * (3×3-averaged colour vs. the region statistics), so the outline is
 * pixel-accurate rather than `scale`-px blocky.
 */
function upsampleRefined(prep: SmartWandPrep, g: GridResult): Uint8Array {
	const { width: w, height: h, scale: k, gw, gh, straight, texture } = prep;
	const out = new Uint8Array(w * h);
	const cell = g.mask;
	const [m0, m1, m2, m3] = g.mean;
	const feat = new Float32Array(4);
	for (let gy = 0; gy < gh; gy++) {
		const y0 = gy * k;
		const y1 = Math.min(h, y0 + k);
		for (let gx = 0; gx < gw; gx++) {
			const c = gy * gw + gx;
			const v = cell[c];
			const x0 = gx * k;
			const x1 = Math.min(w, x0 + k);
			const edge =
				(gx > 0 && cell[c - 1] !== v) ||
				(gx < gw - 1 && cell[c + 1] !== v) ||
				(gy > 0 && cell[c - gw] !== v) ||
				(gy < gh - 1 && cell[c + gw] !== v);
			if (!edge) {
				if (v) for (let y = y0; y < y1; y++) out.fill(255, y * w + x0, y * w + x1);
				continue;
			}
			const lim = g.allowed + TEX * texture[c];
			for (let y = y0; y < y1; y++) {
				for (let x = x0; x < x1; x++) {
					let r = 0, gg = 0, b = 0, a = 0, cnt = 0;
					for (let yy = Math.max(0, y - 1); yy <= Math.min(h - 1, y + 1); yy++) {
						for (let xx = Math.max(0, x - 1); xx <= Math.min(w - 1, x + 1); xx++) {
							const o = (yy * w + xx) * 4;
							const al = straight[o + 3];
							r += straight[o] * al;
							gg += straight[o + 1] * al;
							b += straight[o + 2] * al;
							a += al;
							cnt++;
						}
					}
					if (a > 0) featureInto(Math.round(r / a), Math.round(gg / a), Math.round(b / a), Math.round(a / cnt), feat, 0);
					else featureInto(0, 0, 0, 0, feat, 0);
					const d0 = feat[0] - m0, d1 = feat[1] - m1, d2 = feat[2] - m2, d3 = feat[3] - m3;
					if (d0 * d0 + d1 * d1 + d2 * d2 + d3 * d3 <= lim * lim) out[y * w + x] = 255;
				}
			}
		}
	}
	return out;
}

/** Region growing on the analysis grid; (sx, sy) in grid cells. */
function growOnGrid(
	prep: SmartWandPrep,
	sx: number,
	sy: number,
	tolerance: number,
	mode: 'contiguous' | 'global'
): GridResult {
	const { gw: w, gh: h, feat: f, texture: tex } = prep;
	const n = w * h;
	const t = Math.max(0, Math.min(100, tolerance)) / 100;
	// Allowed ΔE to the region mean, and the largest step between neighbours
	// growth may cross (an edge). Both rise with the tolerance.
	const T = 1 + 60 * t;
	const E = 1.5 + 28 * t;

	const px = Math.max(0, Math.min(w - 1, Math.floor(sx)));
	const py = Math.max(0, Math.min(h - 1, Math.floor(sy)));
	const seed = py * w + px;

	// 0 = unseen, 1 = queued, 2 = in region, 3 = rejected.
	const state = new Uint8Array(n);
	const next = new Int32Array(n);
	const head = new Int32Array(BUCKETS).fill(-1);
	let queued = 0;
	let minKey = 0;

	let cnt = 0;
	let s0 = 0, s1 = 0, s2 = 0, s3 = 0;
	let q0 = 0, q1 = 0, q2 = 0, q3 = 0;
	let m0 = 0, m1 = 0, m2 = 0, m3 = 0;
	let allowed = T;
	// Region bounding box (post-processing only looks inside it).
	let bx0 = w, by0 = h, bx1 = -1, by1 = -1;

	const add = (i: number): void => {
		const ix = i % w;
		const iy = (i / w) | 0;
		if (ix < bx0) bx0 = ix;
		if (ix > bx1) bx1 = ix;
		if (iy < by0) by0 = iy;
		if (iy > by1) by1 = iy;
		const o = i * 4;
		const a = f[o], b = f[o + 1], c = f[o + 2], d = f[o + 3];
		cnt++;
		s0 += a; s1 += b; s2 += c; s3 += d;
		q0 += a * a; q1 += b * b; q2 += c * c; q3 += d * d;
		m0 = s0 / cnt; m1 = s1 / cnt; m2 = s2 / cnt; m3 = s3 / cnt;
		const variance = Math.max(0, q0 / cnt - m0 * m0 + q1 / cnt - m1 * m1 + q2 / cnt - m2 * m2 + q3 / cnt - m3 * m3);
		// Region spread widens the tolerance (textured areas), capped so a
		// region can never more than double it.
		allowed = T + Math.min(T, Math.sqrt(variance));
	};
	const distToMean = (i: number): number => {
		const o = i * 4;
		const a = f[o] - m0, b = f[o + 1] - m1, c = f[o + 2] - m2, d = f[o + 3] - m3;
		return Math.sqrt(a * a + b * b + c * c + d * d);
	};
	const tryPush = (from: number, j: number): void => {
		if (state[j] !== 0) return;
		const o = from * 4;
		const p = j * 4;
		const a = f[o] - f[p], b = f[o + 1] - f[p + 1], c = f[o + 2] - f[p + 2], d = f[o + 3] - f[p + 3];
		const lim = E + TEX * Math.min(tex[from], tex[j]);
		if (a * a + b * b + c * c + d * d > lim * lim) return; // edge barrier
		state[j] = 1;
		const key = Math.min(BUCKETS - 1, (distToMean(j) * KEY_SCALE) | 0);
		next[j] = head[key];
		head[key] = j;
		queued++;
		if (key < minKey) minKey = key;
	};
	const expand = (i: number): void => {
		const x = i % w;
		if (x > 0) tryPush(i, i - 1);
		if (x < w - 1) tryPush(i, i + 1);
		if (i >= w) tryPush(i, i - w);
		if (i < n - w) tryPush(i, i + w);
	};

	state[seed] = 2;
	add(seed);
	expand(seed);
	while (queued > 0) {
		while (head[minKey] < 0) minKey++;
		const i = head[minKey];
		head[minKey] = next[i];
		queued--;
		if (distToMean(i) <= allowed + TEX * tex[i]) {
			state[i] = 2;
			add(i);
			expand(i);
		} else {
			state[i] = 3;
		}
	}

	const mask = new Uint8Array(n);
	if (mode === 'global') {
		// Every pixel that matches the grown region's statistics.
		for (let i = 0; i < n; i++) if (state[i] === 2 || distToMean(i) <= allowed + TEX * tex[i]) mask[i] = 255;
		return { mask, mean: [m0, m1, m2, m3], allowed };
	}
	// Post-process a crop around the region (a margin of unset pixels keeps
	// the crop edge behaving like the open outside).
	// Bridge width in image px stays ~5 whatever the grid scale.
	const R = Math.max(1, Math.round(2 / prep.scale));
	const pad = R + 1;
	const cx0 = Math.max(0, bx0 - pad);
	const cy0 = Math.max(0, by0 - pad);
	const cw = Math.min(w - 1, bx1 + pad) - cx0 + 1;
	const ch = Math.min(h - 1, by1 + pad) - cy0 + 1;
	const sub = new Uint8Array(cw * ch);
	for (let y = 0; y < ch; y++) {
		const src = (cy0 + y) * w + cx0;
		const dst = y * cw;
		for (let x = 0; x < cw; x++) if (state[src + x] === 2) sub[dst + x] = 255;
	}
	cutThinBridges(sub, cw, ch, (py - cy0) * cw + (px - cx0), R);
	fillSmallHoles(sub, cw, ch, Math.max(9, Math.round(cnt * 0.005)));
	for (let y = 0; y < ch; y++) mask.set(sub.subarray(y * cw, (y + 1) * cw), (cy0 + y) * w + cx0);
	return { mask, mean: [m0, m1, m2, m3], allowed };
}

/**
 * Leak cut (opening by reconstruction from the click): erode the region by a
 * (2r+1)² square, keep only the eroded part connected to the seed, dilate it
 * back and clip to the region. Bridges thinner than 2r+1 px — a mortar line,
 * a 1-px anti-aliased seam — and everything reached only through them drop
 * out; the outline of the kept part is unchanged. Skipped when the click
 * itself is in a thin structure (nothing would survive).
 */
function cutThinBridges(mask: Uint8Array, w: number, h: number, seed: number, r: number): void {
	const n = w * h;
	// Erode: a pixel survives when its whole window is set (outside the image
	// counts as set, so regions touching the border do not shrink there).
	const rowOk = new Uint8Array(n);
	for (let y = 0; y < h; y++) {
		const row = y * w;
		let run = 0; // unset pixels in the window
		for (let x = 0; x <= Math.min(r, w - 1); x++) if (!mask[row + x]) run++;
		for (let x = 0; x < w; x++) {
			rowOk[row + x] = run === 0 ? 1 : 0;
			if (x + r + 1 < w && !mask[row + x + r + 1]) run++;
			if (x - r >= 0 && !mask[row + x - r]) run--;
		}
	}
	const eroded = new Uint8Array(n);
	for (let x = 0; x < w; x++) {
		let run = 0;
		for (let y = 0; y <= Math.min(r, h - 1); y++) if (!rowOk[y * w + x]) run++;
		for (let y = 0; y < h; y++) {
			eroded[y * w + x] = run === 0 ? 1 : 0;
			if (y + r + 1 < h && !rowOk[(y + r + 1) * w + x]) run++;
			if (y - r >= 0 && !rowOk[(y - r) * w + x]) run--;
		}
	}
	// The eroded component the click belongs to (the seed may sit in the
	// eroded-away rim: start from the nearest surviving pixel within r).
	let start = -1;
	const sx = seed % w;
	const sy = (seed / w) | 0;
	for (let d = 0; d <= r && start < 0; d++) {
		for (let yy = Math.max(0, sy - d); yy <= Math.min(h - 1, sy + d) && start < 0; yy++) {
			for (let xx = Math.max(0, sx - d); xx <= Math.min(w - 1, sx + d); xx++) {
				if (eroded[yy * w + xx]) {
					start = yy * w + xx;
					break;
				}
			}
		}
	}
	if (start < 0) return;
	const keep = new Uint8Array(n);
	const stack = new Int32Array(n);
	let sp = 0;
	keep[start] = 1;
	stack[sp++] = start;
	while (sp > 0) {
		const i = stack[--sp];
		const x = i % w;
		if (x > 0 && eroded[i - 1] && !keep[i - 1]) { keep[i - 1] = 1; stack[sp++] = i - 1; }
		if (x < w - 1 && eroded[i + 1] && !keep[i + 1]) { keep[i + 1] = 1; stack[sp++] = i + 1; }
		if (i >= w && eroded[i - w] && !keep[i - w]) { keep[i - w] = 1; stack[sp++] = i - w; }
		if (i < n - w && eroded[i + w] && !keep[i + w]) { keep[i + w] = 1; stack[sp++] = i + w; }
	}
	// Dilate the kept core back by the same square, clipped to the region.
	const rowAny = new Uint8Array(n);
	for (let y = 0; y < h; y++) {
		const row = y * w;
		let run = 0; // kept pixels in the window
		for (let x = 0; x <= Math.min(r, w - 1); x++) if (keep[row + x]) run++;
		for (let x = 0; x < w; x++) {
			rowAny[row + x] = run > 0 ? 1 : 0;
			if (x + r + 1 < w && keep[row + x + r + 1]) run++;
			if (x - r >= 0 && keep[row + x - r]) run--;
		}
	}
	for (let x = 0; x < w; x++) {
		let run = 0;
		for (let y = 0; y <= Math.min(r, h - 1); y++) if (rowAny[y * w + x]) run++;
		for (let y = 0; y < h; y++) {
			const i = y * w + x;
			if (run === 0) mask[i] = 0;
			if (y + r + 1 < h && rowAny[(y + r + 1) * w + x]) run++;
			if (y - r >= 0 && rowAny[(y - r) * w + x]) run--;
		}
	}
}

/**
 * Fills enclosed unselected components (not touching the image border) of at
 * most `maxArea` pixels — specks and highlights inside a selected object.
 */
function fillSmallHoles(mask: Uint8Array, w: number, h: number, maxArea: number): void {
	const n = w * h;
	// 1 = outside (reachable from the border through unselected pixels),
	// 2 = visited hole pixel.
	const mark = new Uint8Array(n);
	const stack = new Int32Array(n);
	let sp = 0;
	const seedOutside = (i: number): void => {
		if (!mask[i] && !mark[i]) {
			mark[i] = 1;
			stack[sp++] = i;
		}
	};
	for (let x = 0; x < w; x++) {
		seedOutside(x);
		seedOutside((h - 1) * w + x);
	}
	for (let y = 0; y < h; y++) {
		seedOutside(y * w);
		seedOutside(y * w + w - 1);
	}
	while (sp > 0) {
		const i = stack[--sp];
		const x = i % w;
		if (x > 0) seedOutside(i - 1);
		if (x < w - 1) seedOutside(i + 1);
		if (i >= w) seedOutside(i - w);
		if (i < n - w) seedOutside(i + w);
	}
	// Remaining unselected, unmarked pixels are holes: measure each component.
	const comp = new Int32Array(n);
	for (let s = 0; s < n; s++) {
		if (mask[s] || mark[s]) continue;
		let len = 0;
		sp = 0;
		mark[s] = 2;
		stack[sp++] = s;
		while (sp > 0) {
			const i = stack[--sp];
			comp[len++] = i;
			const x = i % w;
			const nb = [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i >= w ? i - w : -1, i < n - w ? i + w : -1];
			for (const j of nb) {
				if (j >= 0 && !mask[j] && !mark[j]) {
					mark[j] = 2;
					stack[sp++] = j;
				}
			}
		}
		if (len <= maxArea) for (let k = 0; k < len; k++) mask[comp[k]] = 255;
	}
}
