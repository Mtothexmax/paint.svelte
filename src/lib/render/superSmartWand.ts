// Layer: render (pure CPU, no Pixi). "Super Smart" magic wand: a material
// selector built like Lazy Snapping / Paint Selection — pre-segment the image
// into superpixels, decide on the small superpixel graph, then refine only a
// thin band around the boundary at full resolution.
//
//   Per layer (cached while the pixels are unchanged):
//     1. Working image ≤ ~1 MP (area average in linear RGB) in CIE Lab + alpha.
//     2. SLIC superpixels (Achanta et al. 2012), grid 8, compactness 10.
//     3. Per superpixel: area, mean colour, colour spread σ. Per neighbour
//        pair: shared border length and the mean pixel contrast ACROSS the
//        border (so a thin dark line between similar regions still counts).
//     4. A 16-colour palette of the whole image (weighted k-means): the
//        background candidates — no background scribbles needed.
//   Per click:
//     5. Foreground core around the clicked superpixel, a ≤ 3-colour model of
//        it; appearance distance dF = ΔE00 beyond the material's own spread
//        (textures select as a whole without any smoothing); geodesic
//        "shading" distance on the graph whose hops cost only real edges (a
//        sky gradient costs almost nothing). d = min(dF, dGeo).
//   Per tolerance:
//     6. Prior λ = logistic(d vs. τ = ΔE from the tolerance), lowered where a
//        superpixel matches a palette colour the tolerance calls different.
//        Monotone: a higher tolerance never deselects anything.
//     7. Random walker with priors (Grady 2005) on the superpixel graph:
//        (L + γA) x = γAλ, the clicked superpixel fixed to 1; select x ≥ 0.5.
//     8. Band refinement at full resolution: alpha by projecting each edge
//        pixel between the foreground and background colours beside it
//        (shared-matting style), cleaned with a small colour guided filter
//        (He, Sun, Tang; r = 2). Interiors stay exactly 0 / 255.
//
// Design: side-session research note "super-smart-wand-design.md" (Fable
// review of a GMM + random walker + matting plan, 2026-12-09).

import { deltaE00, linearToLab, smartWandMask, srgbToLinear, toLab, toleranceToDeltaE } from './smartWand';

/** Milliseconds of the last run's stages (diagnostics). */
export const superSmartTimings: Record<string, number> = {};

// ── Tier L: per layer ─────────────────────────────────────────────────────

export interface SuperSmartLayer {
	W: number;
	H: number;
	/** Full-res px per working px. */
	s: number;
	ww: number;
	wh: number;
	/** Working image: 4 floats per px (L, a, b, 100·alpha); transparent = 0. */
	feat: Float32Array;
	/** Working sRGB (0..255) per px, 3 floats. */
	rgbW: Float32Array;
	labels: Int32Array;
	nsp: number;
	area: Float32Array;
	/** Mean (L, a, b, alpha 0..1) per superpixel. */
	mL: Float32Array;
	ma: Float32Array;
	mb: Float32Array;
	mA: Float32Array;
	/** Mean sRGB per superpixel, 3 floats. */
	mRGB: Float32Array;
	sigma: Float32Array;
	/** CSR adjacency (symmetric). */
	rowPtr: Int32Array;
	col: Int32Array;
	/** Shared border length / mean contrast across it, per directed edge. */
	bLen: Float32Array;
	gCon: Float32Array;
	/** Noise level: median contrast across borders, clipped to [1, 6]. */
	n0: number;
	/** RW edge weights per directed edge. */
	wEdge: Float32Array;
	gamma: number;
	/** Palette centres (L, a, b, alpha), spreads, and per superpixel the
	 * distance beyond each colour's spread, per colour j computed on first
	 * use: dPal[j][s]. */
	palL: Float32Array;
	pala: Float32Array;
	palb: Float32Array;
	palA: Float32Array;
	palSigma: Float32Array;
	K: number;
	dPal: (Float32Array | null)[];
}

const SLIC_S = 8;
const SLIC_M = 6; // lower compactness: superpixels hug edges more closely
const SLIC_ITERS = 5;
const PALETTE_K = 16;

/** ΔE00 with alpha: colour difference counts as much as both are visible,
 * the alpha difference on top (like the Smart wand). */
function dist(L1: number, a1: number, b1: number, A1: number, L2: number, a2: number, b2: number, A2: number): number {
	const vis = Math.min(A1, A2);
	const dc = vis > 0 ? deltaE00(L1, a1, b1, L2, a2, b2) * vis : 0;
	const da = (A1 - A2) * 100;
	return Math.sqrt(dc * dc + da * da);
}

/** Deterministic PRNG (mulberry32). */
function rng(seed: number): () => number {
	let a = seed >>> 0;
	return () => {
		a = (a + 0x6d2b79f5) >>> 0;
		let t = a;
		t = Math.imul(t ^ (t >>> 15), t | 1);
		t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}

export function prepareSuperSmart(straight: Uint8ClampedArray, W: number, H: number): SuperSmartLayer {
	const T0 = performance.now();
	// 1. Working image.
	const s = Math.max(1, Math.ceil(Math.sqrt((W * H) / 1.0e6)));
	const ww = Math.ceil(W / s);
	const wh = Math.ceil(H / s);
	const nw = ww * wh;
	const feat = new Float32Array(nw * 4);
	const rgbW = new Float32Array(nw * 3);
	const lin = srgbToLinear;
	const tmp = new Float64Array(3);
	for (let wy = 0; wy < wh; wy++) {
		const y0 = wy * s;
		const y1 = Math.min(H, y0 + s);
		for (let wx = 0; wx < ww; wx++) {
			const x0 = wx * s;
			const x1 = Math.min(W, x0 + s);
			let r = 0;
			let g = 0;
			let b = 0;
			let a = 0;
			let sr = 0;
			let sg = 0;
			let sb = 0;
			let cnt = 0;
			for (let y = y0; y < y1; y++) {
				let o = (y * W + x0) * 4;
				for (let x = x0; x < x1; x++, o += 4) {
					const al = straight[o + 3];
					cnt++;
					if (al === 0) continue;
					if (al === 255) {
						r += lin[straight[o]] * 255;
						g += lin[straight[o + 1]] * 255;
						b += lin[straight[o + 2]] * 255;
						sr += straight[o] * 255;
						sg += straight[o + 1] * 255;
						sb += straight[o + 2] * 255;
						a += 255;
						continue;
					}
					r += lin[straight[o]] * al;
					g += lin[straight[o + 1]] * al;
					b += lin[straight[o + 2]] * al;
					sr += straight[o] * al;
					sg += straight[o + 1] * al;
					sb += straight[o + 2] * al;
					a += al;
				}
			}
			const i = wy * ww + wx;
			const q = i * 4;
			if (a > 0) {
				linearToLab(r / a, g / a, b / a, tmp);
				const A = a / (255 * cnt);
				feat[q] = tmp[0];
				feat[q + 1] = tmp[1];
				feat[q + 2] = tmp[2];
				feat[q + 3] = A * 100;
				rgbW[i * 3] = sr / a;
				rgbW[i * 3 + 1] = sg / a;
				rgbW[i * 3 + 2] = sb / a;
			}
		}
	}

	superSmartTimings.downsample = performance.now() - T0;
	// 2. SLIC.
	let T = performance.now();
	const labels = slic(feat, ww, wh);
	superSmartTimings.slic = performance.now() - T;
	T = performance.now();
	let nsp = 0;
	for (let i = 0; i < nw; i++) if (labels[i] + 1 > nsp) nsp = labels[i] + 1;

	// 3. Stats.
	const area = new Float32Array(nsp);
	const sL = new Float64Array(nsp);
	const sa = new Float64Array(nsp);
	const sb = new Float64Array(nsp);
	const sA = new Float64Array(nsp);
	const mRGB = new Float32Array(nsp * 3);
	for (let i = 0; i < nw; i++) {
		const k = labels[i];
		area[k]++;
		sL[k] += feat[i * 4];
		sa[k] += feat[i * 4 + 1];
		sb[k] += feat[i * 4 + 2];
		sA[k] += feat[i * 4 + 3];
		mRGB[k * 3] += rgbW[i * 3];
		mRGB[k * 3 + 1] += rgbW[i * 3 + 1];
		mRGB[k * 3 + 2] += rgbW[i * 3 + 2];
	}
	const mL = new Float32Array(nsp);
	const ma = new Float32Array(nsp);
	const mb = new Float32Array(nsp);
	const mA = new Float32Array(nsp);
	for (let k = 0; k < nsp; k++) {
		const A = area[k] || 1;
		mL[k] = sL[k] / A;
		ma[k] = sa[k] / A;
		mb[k] = sb[k] / A;
		mA[k] = sA[k] / A / 100;
		mRGB[k * 3] /= A;
		mRGB[k * 3 + 1] /= A;
		mRGB[k * 3 + 2] /= A;
	}
	const varAcc = new Float64Array(nsp);
	for (let i = 0; i < nw; i++) {
		const k = labels[i];
		const q = i * 4;
		varAcc[k] +=
			(feat[q] - mL[k]) ** 2 + (feat[q + 1] - ma[k]) ** 2 + (feat[q + 2] - mb[k]) ** 2 + (feat[q + 3] - mA[k] * 100) ** 2;
	}
	const sigma = new Float32Array(nsp);
	for (let k = 0; k < nsp; k++) sigma[k] = Math.sqrt(varAcc[k] / (area[k] || 1));

	// Adjacency with border length and contrast.
	// Open-addressing hash (pair key → index): far faster than a Map here.
	const HS = 1 << Math.ceil(Math.log2(Math.max(1024, nsp * 16)));
	const hKey = new Int32Array(HS).fill(-1);
	const hVal = new Int32Array(HS);
	const pA: number[] = [];
	const pB: number[] = [];
	const pLen: number[] = [];
	const pSum: number[] = [];
	const addPair = (i: number, j: number) => {
		let a = labels[i];
		let b = labels[j];
		if (a === b) return;
		if (a > b) {
			const t = a;
			a = b;
			b = t;
		}
		const key = a * nsp + b;
		let h = (Math.imul(key, 0x9e3779b1) >>> 0) & (HS - 1);
		while (hKey[h] !== -1 && hKey[h] !== key) h = (h + 1) & (HS - 1);
		let e: number;
		if (hKey[h] === -1) {
			e = pA.length;
			hKey[h] = key;
			hVal[h] = e;
			pA.push(a);
			pB.push(b);
			pLen.push(0);
			pSum.push(0);
		} else e = hVal[h];
		const p = i * 4;
		const q = j * 4;
		pLen[e]++;
		pSum[e] += Math.sqrt(
			(feat[p] - feat[q]) ** 2 + (feat[p + 1] - feat[q + 1]) ** 2 + (feat[p + 2] - feat[q + 2]) ** 2 + (feat[p + 3] - feat[q + 3]) ** 2
		);
	};
	for (let y = 0; y < wh; y++) {
		for (let x = 0; x < ww; x++) {
			const i = y * ww + x;
			if (x < ww - 1) addPair(i, i + 1);
			if (y < wh - 1) addPair(i, i + ww);
		}
	}
	const np = pA.length;
	const deg = new Int32Array(nsp + 1);
	for (let e = 0; e < np; e++) {
		deg[pA[e]]++;
		deg[pB[e]]++;
	}
	const rowPtr = new Int32Array(nsp + 1);
	for (let k = 0; k < nsp; k++) rowPtr[k + 1] = rowPtr[k] + deg[k];
	const fill = rowPtr.slice(0, nsp);
	const col = new Int32Array(np * 2);
	const bLen = new Float32Array(np * 2);
	const gCon = new Float32Array(np * 2);
	const gs: number[] = new Array(np);
	let g2sum = 0;
	for (let e = 0; e < np; e++) {
		const g = pSum[e] / pLen[e];
		gs[e] = g;
		g2sum += g * g;
		for (const [u, v] of [
			[pA[e], pB[e]],
			[pB[e], pA[e]]
		]) {
			const at = fill[u]++;
			col[at] = v;
			bLen[at] = pLen[e];
			gCon[at] = g;
		}
	}
	gs.sort((x, y) => x - y);
	const n0 = Math.min(6, Math.max(1, np ? gs[np >> 1] : 1));
	const beta = np ? 1 / (2 * (g2sum / np)) : 1;
	const wEdge = new Float32Array(np * 2);
	const degW = new Float64Array(nsp);
	for (let k = 0; k < nsp; k++) {
		for (let e = rowPtr[k]; e < rowPtr[k + 1]; e++) {
			wEdge[e] = bLen[e] * Math.exp(-beta * gCon[e] * gCon[e]) + 1e-6;
			degW[k] += wEdge[e];
		}
	}
	const ratios = Array.from({ length: nsp }, (_, k) => degW[k] / (area[k] || 1)).sort((x, y) => x - y);
	const gamma = 0.25 * (ratios[nsp >> 1] || 1);

	superSmartTimings.graph = performance.now() - T;
	T = performance.now();
	// 4. Palette: weighted k-means on the superpixel means.
	const K = Math.min(PALETTE_K, nsp);
	const pal = kmeans(mL, ma, mb, mA, area, sigma, null, K, 8, 12345);
	const dPal: (Float32Array | null)[] = new Array(K).fill(null);
	superSmartTimings.palette = performance.now() - T;
	return {
		W,
		H,
		s,
		ww,
		wh,
		feat,
		rgbW,
		labels,
		nsp,
		area,
		mL,
		ma,
		mb,
		mA,
		mRGB,
		sigma,
		rowPtr,
		col,
		bLen,
		gCon,
		n0,
		wEdge,
		gamma,
		palL: pal.L,
		pala: pal.a,
		palb: pal.b,
		palA: pal.A,
		palSigma: pal.sigma,
		K,
		dPal
	};
}

/** SLIC on a 4-channel feature image; returns connected labels 0..n-1. */
function slic(feat: Float32Array, w: number, h: number): Int32Array {
	const S = SLIC_S;
	const n = w * h;
	const gx = Math.max(1, Math.round(w / S));
	const gy = Math.max(1, Math.round(h / S));
	const nc = gx * gy;
	const cF = new Float64Array(nc * 4);
	const cX = new Float64Array(nc);
	const cY = new Float64Array(nc);
	const fAt = (x: number, y: number, c: number) => feat[(y * w + x) * 4 + c];
	const grad = (x: number, y: number) => {
		const xl = Math.max(0, x - 1);
		const xr = Math.min(w - 1, x + 1);
		const yu = Math.max(0, y - 1);
		const yd = Math.min(h - 1, y + 1);
		let g = 0;
		for (let c = 0; c < 4; c++) g += (fAt(xr, y, c) - fAt(xl, y, c)) ** 2 + (fAt(x, yd, c) - fAt(x, yu, c)) ** 2;
		return g;
	};
	for (let j = 0; j < gy; j++) {
		for (let i = 0; i < gx; i++) {
			const k = j * gx + i;
			let bx = Math.min(w - 1, Math.floor(((i + 0.5) * w) / gx));
			let by = Math.min(h - 1, Math.floor(((j + 0.5) * h) / gy));
			let best = Infinity;
			const ox = bx;
			const oy = by;
			for (let dy = -1; dy <= 1; dy++) {
				for (let dx = -1; dx <= 1; dx++) {
					const x = ox + dx;
					const y = oy + dy;
					if (x < 0 || y < 0 || x >= w || y >= h) continue;
					const g = grad(x, y);
					if (g < best) {
						best = g;
						bx = x;
						by = y;
					}
				}
			}
			cX[k] = bx;
			cY[k] = by;
			for (let c = 0; c < 4; c++) cF[k * 4 + c] = fAt(bx, by, c);
		}
	}
	const label = new Int32Array(n).fill(-1);
	const distA = new Float32Array(n);
	const sxy = (SLIC_M / S) ** 2;
	const acc = new Float64Array(nc * 7);
	for (let it = 0; it < SLIC_ITERS; it++) {
		distA.fill(Infinity);
		for (let k = 0; k < nc; k++) {
			const cx = cX[k];
			const cy = cY[k];
			const x0 = Math.max(0, Math.floor(cx - S));
			const x1 = Math.min(w, Math.ceil(cx + S + 1));
			const y0 = Math.max(0, Math.floor(cy - S));
			const y1 = Math.min(h, Math.ceil(cy + S + 1));
			const c0 = cF[k * 4];
			const c1 = cF[k * 4 + 1];
			const c2 = cF[k * 4 + 2];
			const c3 = cF[k * 4 + 3];
			for (let y = y0; y < y1; y++) {
				const dy2 = (y - cy) ** 2;
				let i = y * w + x0;
				for (let x = x0; x < x1; x++, i++) {
					const q = i * 4;
					const d0 = feat[q] - c0;
					const d1 = feat[q + 1] - c1;
					const d2 = feat[q + 2] - c2;
					const d3 = feat[q + 3] - c3;
					const D = d0 * d0 + d1 * d1 + d2 * d2 + d3 * d3 + sxy * ((x - cx) ** 2 + dy2);
					if (D < distA[i]) {
						distA[i] = D;
						label[i] = k;
					}
				}
			}
		}
		acc.fill(0);
		for (let i = 0; i < n; i++) {
			const k = label[i];
			if (k < 0) continue;
			const q = i * 4;
			const o = k * 7;
			acc[o] += feat[q];
			acc[o + 1] += feat[q + 1];
			acc[o + 2] += feat[q + 2];
			acc[o + 3] += feat[q + 3];
			acc[o + 4] += i % w;
			acc[o + 5] += (i / w) | 0;
			acc[o + 6]++;
		}
		for (let k = 0; k < nc; k++) {
			const o = k * 7;
			const c = acc[o + 6];
			if (!c) continue;
			for (let ch = 0; ch < 4; ch++) cF[k * 4 + ch] = acc[o + ch] / c;
			cX[k] = acc[o + 4] / c;
			cY[k] = acc[o + 5] / c;
		}
	}
	// Connectivity: relabel 4-connected components; tiny ones join a neighbour.
	const out = new Int32Array(n).fill(-1);
	const minSize = (S * S) >> 2;
	const stack = new Int32Array(n);
	const comp = new Int32Array(n);
	let next = 0;
	for (let start = 0; start < n; start++) {
		if (out[start] >= 0) continue;
		const old = label[start];
		let adj = -1;
		const sx = start % w;
		if (sx > 0 && out[start - 1] >= 0) adj = out[start - 1];
		else if (start >= w && out[start - w] >= 0) adj = out[start - w];
		let top = 0;
		let size = 0;
		stack[top++] = start;
		out[start] = next;
		while (top > 0) {
			const i = stack[--top];
			comp[size++] = i;
			const x = i % w;
			if (x > 0 && out[i - 1] < 0 && label[i - 1] === old) {
				out[i - 1] = next;
				stack[top++] = i - 1;
			}
			if (x < w - 1 && out[i + 1] < 0 && label[i + 1] === old) {
				out[i + 1] = next;
				stack[top++] = i + 1;
			}
			if (i >= w && out[i - w] < 0 && label[i - w] === old) {
				out[i - w] = next;
				stack[top++] = i - w;
			}
			if (i < n - w && out[i + w] < 0 && label[i + w] === old) {
				out[i + w] = next;
				stack[top++] = i + w;
			}
		}
		if (size < minSize && adj >= 0) {
			for (let c = 0; c < size; c++) out[comp[c]] = adj;
		} else next++;
	}
	return out;
}

interface Clusters {
	L: Float32Array;
	a: Float32Array;
	b: Float32Array;
	A: Float32Array;
	sigma: Float32Array;
}

/** Weighted k-means (k-means++ init, fixed seed) over superpixel means;
 * `subset` limits it to some superpixels. Spreads pooled per cluster. */
function kmeans(
	mL: Float32Array,
	ma: Float32Array,
	mb: Float32Array,
	mA: Float32Array,
	wt: Float32Array,
	sig: Float32Array,
	subset: Int32Array | null,
	K: number,
	iters: number,
	seed: number
): Clusters {
	const ids = subset ?? Int32Array.from({ length: mL.length }, (_, i) => i);
	const m = ids.length;
	const rand = rng(seed);
	const cL = new Float32Array(K);
	const ca = new Float32Array(K);
	const cb = new Float32Array(K);
	const cA = new Float32Array(K);
	const d4 = (i: number, j: number) =>
		(mL[i] - cL[j]) ** 2 + (ma[i] - ca[j]) ** 2 + (mb[i] - cb[j]) ** 2 + ((mA[i] - cA[j]) * 100) ** 2;
	const setC = (j: number, i: number) => {
		cL[j] = mL[i];
		ca[j] = ma[i];
		cb[j] = mb[i];
		cA[j] = mA[i];
	};
	// k-means++ (weighted): first = heaviest, then proportional to w·D².
	let first = ids[0];
	for (const i of ids) if (wt[i] > wt[first]) first = i;
	setC(0, first);
	const best = new Float64Array(m).fill(Infinity);
	for (let j = 1; j < K; j++) {
		let total = 0;
		for (let t = 0; t < m; t++) {
			const d = d4(ids[t], j - 1);
			if (d < best[t]) best[t] = d;
			total += best[t] * wt[ids[t]];
		}
		let r = rand() * total;
		let pick = ids[m - 1];
		for (let t = 0; t < m; t++) {
			r -= best[t] * wt[ids[t]];
			if (r <= 0) {
				pick = ids[t];
				break;
			}
		}
		setC(j, pick);
	}
	const assign = new Int32Array(m);
	const acc = new Float64Array(K * 5);
	for (let it = 0; it < iters; it++) {
		for (let t = 0; t < m; t++) {
			let bj = 0;
			let bd = Infinity;
			for (let j = 0; j < K; j++) {
				const d = d4(ids[t], j);
				if (d < bd) {
					bd = d;
					bj = j;
				}
			}
			assign[t] = bj;
		}
		acc.fill(0);
		for (let t = 0; t < m; t++) {
			const i = ids[t];
			const o = assign[t] * 5;
			const w = wt[i];
			acc[o] += mL[i] * w;
			acc[o + 1] += ma[i] * w;
			acc[o + 2] += mb[i] * w;
			acc[o + 3] += mA[i] * w;
			acc[o + 4] += w;
		}
		for (let j = 0; j < K; j++) {
			const o = j * 5;
			if (!acc[o + 4]) continue;
			cL[j] = acc[o] / acc[o + 4];
			ca[j] = acc[o + 1] / acc[o + 4];
			cb[j] = acc[o + 2] / acc[o + 4];
			cA[j] = acc[o + 3] / acc[o + 4];
		}
	}
	const vs = new Float64Array(K);
	const ws = new Float64Array(K);
	for (let t = 0; t < m; t++) {
		const i = ids[t];
		const j = assign[t];
		vs[j] += wt[i] * (sig[i] * sig[i] + d4(i, j));
		ws[j] += wt[i];
	}
	const sigma = new Float32Array(K);
	for (let j = 0; j < K; j++) sigma[j] = ws[j] ? Math.sqrt(vs[j] / ws[j]) : 0;
	return { L: cL, a: ca, b: cb, A: cA, sigma };
}

// ── Tier C: per click ─────────────────────────────────────────────────────

export interface SuperSmartClick {
	layer: SuperSmartLayer;
	s0: number;
	global: boolean;
	/** Combined distance per superpixel. */
	d: Float32Array;
	/** Appearance distance of each palette colour to the clicked material. */
	dFpal: Float32Array;
	/** Warm start of the walker (last tolerance's solution). */
	x: Float64Array | null;
	/** The last result and the superpixel selection it came from: a
	 * tolerance step that selects the same superpixels reuses the mask. */
	lastSel: Uint8Array | null;
	lastMask: Uint8Array | null;
	/** null: clicked detail smaller than a superpixel → plain Smart flood. */
	fallback: boolean;
	sx: number;
	sy: number;
}

export function prepareSuperSmartClick(
	L: SuperSmartLayer,
	straight: Uint8ClampedArray,
	sx: number,
	sy: number,
	mode: 'contiguous' | 'global'
): SuperSmartClick {
	sx = Math.min(L.W - 1, Math.max(0, Math.floor(sx)));
	sy = Math.min(L.H - 1, Math.max(0, Math.floor(sy)));
	const wx = Math.min(L.ww - 1, Math.floor(sx / L.s));
	const wy = Math.min(L.wh - 1, Math.floor(sy / L.s));
	const s0 = L.labels[wy * L.ww + wx];
	const base: SuperSmartClick = {
		layer: L,
		s0,
		global: mode === 'global',
		d: new Float32Array(0),
		dFpal: new Float32Array(0),
		x: null,
		lastSel: null,
		lastMask: null,
		fallback: true,
		sx,
		sy
	};
	// Fallback: transparent click, or a detail smaller than its superpixel.
	const o = (sy * L.W + sx) * 4;
	if (straight[o + 3] < 13) return base;
	// Compared at working resolution (same averaging as the superpixel
	// stats — the full-res pixel would carry all the sensor noise).
	const q = (wy * L.ww + wx) * 4;
	const fw = L.feat;
	const dClick = Math.sqrt(
		(fw[q] - L.mL[s0]) ** 2 + (fw[q + 1] - L.ma[s0]) ** 2 + (fw[q + 2] - L.mb[s0]) ** 2 + (fw[q + 3] - L.mA[s0] * 100) ** 2
	);
	if (dClick > Math.max(3, 2 * L.sigma[s0])) return base;

	// Foreground core: BFS over similar, weakly separated neighbours.
	const { rowPtr, col, gCon, n0 } = L;
	const coreTh = Math.max(2, L.sigma[s0]);
	const inCore = new Uint8Array(L.nsp);
	const core: number[] = [s0];
	inCore[s0] = 1;
	for (let h = 0; h < core.length && core.length < 64; h++) {
		const u = core[h];
		for (let e = rowPtr[u]; e < rowPtr[u + 1] && core.length < 64; e++) {
			const t = col[e];
			if (inCore[t] || gCon[e] > 1.5 * n0) continue;
			if (dist(L.mL[t], L.ma[t], L.mb[t], L.mA[t], L.mL[s0], L.ma[s0], L.mb[s0], L.mA[s0]) > coreTh) continue;
			inCore[t] = 1;
			core.push(t);
		}
	}
	const Kf = Math.min(3, core.length);
	const fg = kmeans(L.mL, L.ma, L.mb, L.mA, L.area, L.sigma, Int32Array.from(core), Kf, 6, 777);

	const dF = (Lx: number, ax: number, bx: number, Ax: number) => {
		let best = Infinity;
		for (let k = 0; k < Kf; k++) {
			const v = dist(Lx, ax, bx, Ax, fg.L[k], fg.a[k], fg.b[k], fg.A[k]) - fg.sigma[k];
			if (v < best) best = v;
		}
		return Math.max(0, best);
	};
	const d = new Float32Array(L.nsp);
	for (let k = 0; k < L.nsp; k++) d[k] = dF(L.mL[k], L.ma[k], L.mb[k], L.mA[k]);
	const dFpal = new Float32Array(L.K);
	for (let j = 0; j < L.K; j++) dFpal[j] = dF(L.palL[j], L.pala[j], L.palb[j], L.palA[j]);

	if (mode === 'contiguous') {
		// Geodesic shading distance: Dijkstra, hop cost = contrast above noise.
		const geo = dijkstra(L, s0);
		for (let k = 0; k < L.nsp; k++) if (geo[k] < d[k]) d[k] = geo[k];
	}
	return { ...base, d, dFpal, fallback: false };
}

function dijkstra(L: SuperSmartLayer, src: number): Float32Array {
	const n = L.nsp;
	const dist = new Float32Array(n).fill(Infinity);
	const heapN = new Int32Array(L.col.length + n);
	const heapD = new Float32Array(L.col.length + n);
	let size = 0;
	const push = (node: number, dd: number) => {
		let i = size++;
		while (i > 0) {
			const p = (i - 1) >> 1;
			if (heapD[p] <= dd) break;
			heapN[i] = heapN[p];
			heapD[i] = heapD[p];
			i = p;
		}
		heapN[i] = node;
		heapD[i] = dd;
	};
	const pop = (): number => {
		const top = heapN[0];
		const lastN = heapN[--size];
		const lastD = heapD[size];
		let i = 0;
		for (;;) {
			let c = 2 * i + 1;
			if (c >= size) break;
			if (c + 1 < size && heapD[c + 1] < heapD[c]) c++;
			if (heapD[c] >= lastD) break;
			heapN[i] = heapN[c];
			heapD[i] = heapD[c];
			i = c;
		}
		heapN[i] = lastN;
		heapD[i] = lastD;
		return top;
	};
	dist[src] = 0;
	push(src, 0);
	const done = new Uint8Array(n);
	while (size > 0) {
		const dTop = heapD[0];
		const u = pop();
		if (done[u] || dTop > dist[u]) continue;
		done[u] = 1;
		for (let e = L.rowPtr[u]; e < L.rowPtr[u + 1]; e++) {
			const v = L.col[e];
			const nd = dist[u] + Math.max(0, L.gCon[e] - L.n0);
			if (nd < dist[v]) {
				dist[v] = nd;
				push(v, nd);
			}
		}
	}
	return dist;
}

/** Distance of every superpixel to palette colour j beyond its spread. */
function palDist(L: SuperSmartLayer, j: number): Float32Array {
	let d = L.dPal[j];
	if (d) return d;
	d = new Float32Array(L.nsp);
	for (let k = 0; k < L.nsp; k++) {
		d[k] = Math.max(0, dist(L.mL[k], L.ma[k], L.mb[k], L.mA[k], L.palL[j], L.pala[j], L.palb[j], L.palA[j]) - L.palSigma[j]);
	}
	L.dPal[j] = d;
	return d;
}

// ── Tier T: per tolerance ─────────────────────────────────────────────────

/** The wand mask (0..255, soft at the edges) for a prepared click. */
export function superSmartMask(C: SuperSmartClick, straight: Uint8ClampedArray, tolerance: number): Uint8Array {
	const L = C.layer;
	const { W, H } = L;
	if (C.fallback) return smartWandMask(straight, W, H, C.sx, C.sy, tolerance, C.global ? 'global' : 'contiguous');
	const tau = toleranceToDeltaE(tolerance);
	if (tau >= 100) return new Uint8Array(W * H).fill(255);
	const n = L.nsp;

	const Ts = performance.now();
	// 6. Prior.
	const wLog = 1 + 0.1 * tau;
	const act: number[] = [];
	for (let j = 0; j < L.K; j++) if (C.dFpal[j] > tau + 2) act.push(j);
	const lam = new Float64Array(n);
	for (let k = 0; k < n; k++) {
		const lf = 1 / (1 + Math.exp((C.d[k] - tau - 1) / wLog));
		let bb = 0;
		if (act.length) {
			let dB = Infinity;
			for (const j of act) {
				const v = palDist(L, j)[k];
				if (v < dB) dB = v;
			}
			// Only where the superpixel is closer to that background colour than
			// to the clicked material along its path (a sky gradient whose far
			// end looks like a palette colour is still reached by dGeo ≈ 0).
			if (dB < C.d[k]) bb = Math.exp(-(dB * dB) / 8);
		}
		lam[k] = lf * (1 - 0.8 * bb);
	}

	// 7. Random walker with priors: (L + γA) x = γAλ, x[s0] = 1.
	const x = solveRW(L, C.s0, lam, C.x);
	C.x = x;
	const selSp = new Uint8Array(n);
	for (let k = 0; k < n; k++) if (x[k] >= 0.5) selSp[k] = 1;
	selSp[C.s0] = 1;
	if (!C.global) {
		// Only the component of the click.
		const keep = new Uint8Array(n);
		const st = [C.s0];
		keep[C.s0] = 1;
		while (st.length) {
			const u = st.pop()!;
			for (let e = L.rowPtr[u]; e < L.rowPtr[u + 1]; e++) {
				const v = L.col[e];
				if (selSp[v] && !keep[v]) {
					keep[v] = 1;
					st.push(v);
				}
			}
		}
		for (let k = 0; k < n; k++) selSp[k] = keep[k];
	}

	superSmartTimings.solve = performance.now() - Ts;
	if (C.lastSel && C.lastMask) {
		let same = true;
		for (let k = 0; k < n; k++) {
			if (C.lastSel[k] !== selSp[k]) {
				same = false;
				break;
			}
		}
		if (same) {
			superSmartTimings.band = 0;
			return C.lastMask;
		}
	}
	// 8. Full-res mask with band refinement.
	const Tb = performance.now();
	const out = refineBand(L, straight, selSp, x);
	superSmartTimings.band = performance.now() - Tb;
	C.lastSel = selSp;
	C.lastMask = out;
	return out;
}

function solveRW(L: SuperSmartLayer, s0: number, lam: Float64Array, warm: Float64Array | null): Float64Array {
	const n = L.nsp;
	const { rowPtr, col, wEdge, area, gamma } = L;
	const diag = new Float64Array(n);
	const b = new Float64Array(n);
	for (let k = 0; k < n; k++) {
		let d = gamma * area[k];
		let r = gamma * area[k] * lam[k];
		for (let e = rowPtr[k]; e < rowPtr[k + 1]; e++) {
			d += wEdge[e];
			if (col[e] === s0) r += wEdge[e];
		}
		diag[k] = d;
		b[k] = r;
	}
	const x = new Float64Array(n);
	if (warm && warm.length === n) x.set(warm);
	else for (let k = 0; k < n; k++) x[k] = lam[k];
	x[s0] = 1;
	const apply = (v: Float64Array, out: Float64Array) => {
		for (let k = 0; k < n; k++) {
			if (k === s0) {
				out[k] = v[k];
				continue;
			}
			let sum = diag[k] * v[k];
			for (let e = rowPtr[k]; e < rowPtr[k + 1]; e++) {
				const c = col[e];
				if (c !== s0) sum -= wEdge[e] * v[c];
			}
			out[k] = sum;
		}
	};
	b[s0] = 1;
	diag[s0] = 1;
	const r = new Float64Array(n);
	const z = new Float64Array(n);
	const p = new Float64Array(n);
	const q = new Float64Array(n);
	apply(x, q);
	let bn = 0;
	for (let k = 0; k < n; k++) {
		r[k] = b[k] - q[k];
		z[k] = r[k] / diag[k];
		p[k] = z[k];
		bn += b[k] * b[k];
	}
	bn = Math.sqrt(bn) || 1;
	let rz = 0;
	for (let k = 0; k < n; k++) rz += r[k] * z[k];
	for (let it = 0; it < 300; it++) {
		apply(p, q);
		let pq = 0;
		for (let k = 0; k < n; k++) pq += p[k] * q[k];
		if (pq <= 0) break;
		const al = rz / pq;
		let rr = 0;
		for (let k = 0; k < n; k++) {
			x[k] += al * p[k];
			r[k] -= al * q[k];
			rr += r[k] * r[k];
		}
		if (Math.sqrt(rr) / bn < 1e-4) break;
		let rzn = 0;
		for (let k = 0; k < n; k++) {
			z[k] = r[k] / diag[k];
			rzn += r[k] * z[k];
		}
		const be = rzn / rz;
		rz = rzn;
		for (let k = 0; k < n; k++) p[k] = z[k] + be * p[k];
	}
	return x;
}

/** Superpixels with a colour spread above this are "mixed" (they straddle
 * an edge) — their own mean is no reference for their pixels. */
const MIXED_SIGMA = 6;

/**
 * Full-resolution mask. Superpixels away from the decision boundary are
 * filled solid (exactly 0 / 255). Every pixel of a boundary superpixel — and
 * of mixed superpixels next to one — is decided on its own: it goes to the
 * side whose nearby superpixel colour it is closest to (the selected or the
 * unselected neighbours, local references so gradients still work), with
 * fractional alpha from projecting it between those two colours. A light
 * guided filter then only removes projection noise. So edges follow the real
 * outline (leaf serrations, thin gaps) instead of superpixel shapes.
 */
function refineBand(L: SuperSmartLayer, straight: Uint8ClampedArray, selSp: Uint8Array, x: Float64Array): Uint8Array {
	const { W, H, s, ww, wh, labels, nsp, rowPtr, col } = L;
	void x;
	// 1. Which superpixels are refined per pixel.
	const refine = new Uint8Array(nsp);
	for (let k = 0; k < nsp; k++) {
		for (let e = rowPtr[k]; e < rowPtr[k + 1]; e++) {
			if (selSp[col[e]] !== selSp[k]) {
				refine[k] = 1;
				break;
			}
		}
	}
	// Mixed superpixels touching a boundary superpixel (thin wedges / tips).
	const ring = refine.slice();
	for (let k = 0; k < nsp; k++) {
		if (!ring[k]) continue;
		for (let e = rowPtr[k]; e < rowPtr[k + 1]; e++) {
			const t = col[e];
			if (!refine[t] && L.sigma[t] > MIXED_SIGMA) refine[t] = 1;
		}
	}

	// 2. Candidate references per refined superpixel: itself (unless mixed)
	// and its neighbours, split by decision.
	const candF: Int32Array[] = new Array(nsp);
	const candB: Int32Array[] = new Array(nsp);
	for (let k = 0; k < nsp; k++) {
		if (!refine[k]) continue;
		const f: number[] = [];
		const b: number[] = [];
		const consider = (t: number) => {
			if (L.sigma[t] > MIXED_SIGMA * 2 && t !== k) return;
			(selSp[t] ? f : b).push(t);
		};
		if (L.sigma[k] <= MIXED_SIGMA) consider(k);
		for (let e = rowPtr[k]; e < rowPtr[k + 1]; e++) consider(col[e]);
		// A mixed superpixel with no clean neighbour on one side still needs a
		// reference: fall back to all neighbours of that decision.
		if (!f.length || !b.length) {
			for (let e = rowPtr[k]; e < rowPtr[k + 1]; e++) {
				const t = col[e];
				if (selSp[t] && !f.length) f.push(t);
				else if (!selSp[t] && !b.length) b.push(t);
			}
			if (selSp[k] && !f.length) f.push(k);
			if (!selSp[k] && !b.length) b.push(k);
		}
		candF[k] = Int32Array.from(f);
		candB[k] = Int32Array.from(b);
	}

	const Tg0 = performance.now();
	const mask = new Uint8Array(W * H);
	const p8 = new Uint8Array(W * H);
	const band = new Uint8Array(ww * wh);
	const tiles = new Set<number>();
	const T = 32;
	const tilesX = Math.ceil(W / T);
	const lab = new Float64Array(3);
	const { mL, ma, mb, mA, mRGB } = L;
	for (let wy = 0; wy < wh; wy++) {
		const y0 = wy * s;
		const y1 = Math.min(H, y0 + s);
		for (let wx = 0; wx < ww; wx++) {
			const wi = wy * ww + wx;
			const k = labels[wi];
			const x0 = wx * s;
			const x1 = Math.min(W, x0 + s);
			if (!refine[k]) {
				if (selSp[k]) for (let y = y0; y < y1; y++) mask.fill(255, y * W + x0, y * W + x1);
				continue;
			}
			band[wi] = 1;
			tiles.add(((y0 / T) | 0) * tilesX + ((x0 / T) | 0));
			tiles.add((((y1 - 1) / T) | 0) * tilesX + (((x1 - 1) / T) | 0));
			const cf = candF[k];
			const cb = candB[k];
			for (let y = y0; y < y1; y++) {
				for (let xx = x0; xx < x1; xx++) {
					const i = y * W + xx;
					const o = i * 4;
					const A = straight[o + 3] / 255;
					if (A > 0) toLab(straight[o], straight[o + 1], straight[o + 2], lab);
					else lab[0] = lab[1] = lab[2] = 0;
					const pL = lab[0] * (A > 0 ? 1 : 0);
					let bestF = -1;
					let dFbest = Infinity;
					for (let c = 0; c < cf.length; c++) {
						const t = cf[c];
						const d = (pL - mL[t]) ** 2 + (lab[1] - ma[t]) ** 2 + (lab[2] - mb[t]) ** 2 + ((A - mA[t]) * 100) ** 2;
						if (d < dFbest) {
							dFbest = d;
							bestF = t;
						}
					}
					let bestB = -1;
					let dBbest = Infinity;
					for (let c = 0; c < cb.length; c++) {
						const t = cb[c];
						const d = (pL - mL[t]) ** 2 + (lab[1] - ma[t]) ** 2 + (lab[2] - mb[t]) ** 2 + ((A - mA[t]) * 100) ** 2;
						if (d < dBbest) {
							dBbest = d;
							bestB = t;
						}
					}
					let a: number;
					if (bestF < 0) a = 0;
					else if (bestB < 0) a = 1;
					else {
						const hard = dFbest <= dBbest ? 1 : 0;
						const fa = mA[bestF];
						const ba = mA[bestB];
						if (Math.abs(fa - ba) > 0.3) {
							a = (A - ba) / (fa - ba);
						} else {
							const Br = mRGB[bestB * 3];
							const Bg = mRGB[bestB * 3 + 1];
							const Bb = mRGB[bestB * 3 + 2];
							const dr = mRGB[bestF * 3] - Br;
							const dg = mRGB[bestF * 3 + 1] - Bg;
							const db = mRGB[bestF * 3 + 2] - Bb;
							const den = dr * dr + dg * dg + db * db;
							if (den < 64) a = hard;
							else {
								a = ((straight[o] - Br) * dr + (straight[o + 1] - Bg) * dg + (straight[o + 2] - Bb) * db) / den;
								// The projection only shapes the transition; the
								// nearest-colour decision says which side it is on.
								if (hard && a < 0.5) a = 0.5 + 0.5 * Math.max(0, a);
								else if (!hard && a > 0.5) a = 0.5 * Math.min(1, a);
							}
						}
						a = a < 0 ? 0 : a > 1 ? 1 : a;
					}
					// Snap: noise in a textured area must not turn into a speckle
					// of half-selected pixels; only real transitions stay soft.
					a = (a - 0.15) / 0.7;
					a = a < 0 ? 0 : a > 1 ? 1 : a;
					p8[i] = Math.round(a * 255);
				}
			}
		}
	}

	superSmartTimings.bandAlpha = performance.now() - Tg0;
	const Tg = performance.now();
	guidedFilterBand(straight, W, H, p8, band, ww, s, tiles, T, mask);
	superSmartTimings.guided = performance.now() - Tg;
	return mask;
}

/** Colour guided filter (r = 1, ε = 2e-4, guide RGB 0..1) evaluated per
 * T×T tile that holds band pixels; writes only band pixels into `mask`.
 * Box means by running sums (O(1) per pixel and channel). */
function guidedFilterBand(
	straight: Uint8ClampedArray,
	W: number,
	H: number,
	p8: Uint8Array,
	band: Uint8Array,
	ww: number,
	s: number,
	tiles: Set<number>,
	T: number,
	mask: Uint8Array
): void {
	// Small window and ε: it only cleans projection noise and snaps the
	// transition to the guide's edge — it must not round the outline off.
	const r = 1;
	const eps = 2e-4;
	const pad = 2 * r;
	const PW = T + 2 * pad;
	const S2 = PW * PW;
	const NCH = 13; // I(3), II(6), p, Ip(3)
	const ch = new Float32Array(NCH * S2);
	const tmp = new Float32Array(S2);
	const ab = new Float32Array(4 * S2);
	const tilesX = Math.ceil(W / T);
	const box = (src: Float32Array, n: number) => {
		for (let c = 0; c < n; c++) {
			const base = c * S2;
			// Horizontal running sums (edge-clamped window count).
			for (let y = 0; y < PW; y++) {
				const row = base + y * PW;
				let sum = 0;
				for (let k = 0; k <= r; k++) sum += src[row + k];
				for (let x = 0; x < PW; x++) {
					const lo = x - r - 1;
					const hi = x + r;
					if (x > 0) {
						if (hi < PW) sum += src[row + hi];
						if (lo >= 0) sum -= src[row + lo];
					}
					const cnt = Math.min(PW - 1, x + r) - Math.max(0, x - r) + 1;
					tmp[y * PW + x] = sum / cnt;
				}
			}
			for (let x = 0; x < PW; x++) {
				let sum = 0;
				for (let k = 0; k <= r; k++) sum += tmp[k * PW + x];
				for (let y = 0; y < PW; y++) {
					const lo = y - r - 1;
					const hi = y + r;
					if (y > 0) {
						if (hi < PW) sum += tmp[hi * PW + x];
						if (lo >= 0) sum -= tmp[lo * PW + x];
					}
					const cnt = Math.min(PW - 1, y + r) - Math.max(0, y - r) + 1;
					src[base + y * PW + x] = sum / cnt;
				}
			}
		}
	};
	for (const tile of tiles) {
		const tx = (tile % tilesX) * T;
		const ty = ((tile / tilesX) | 0) * T;
		const tx1 = Math.min(W, tx + T);
		const ty1 = Math.min(H, ty + T);
		// A tile whose p is all 0 or all 255 (inside the refined zone but no
		// transition there) filters to itself: copy and skip.
		let lo = 255;
		let hi = 0;
		for (let py = 0; py < PW && !(lo < hi); py++) {
			const y = Math.min(H - 1, Math.max(0, ty - pad + py));
			const brow = ((y / s) | 0) * ww;
			for (let px = 0; px < PW; px++) {
				const x = Math.min(W - 1, Math.max(0, tx - pad + px));
				const i = y * W + x;
				const v = band[brow + ((x / s) | 0)] ? p8[i] : mask[i];
				if (v < lo) lo = v;
				if (v > hi) hi = v;
			}
		}
		if (lo === hi) {
			for (let y = ty; y < ty1; y++) {
				const brow = ((y / s) | 0) * ww;
				for (let x = tx; x < tx1; x++) if (band[brow + ((x / s) | 0)]) mask[y * W + x] = lo;
			}
			continue;
		}
		for (let py = 0; py < PW; py++) {
			const y = Math.min(H - 1, Math.max(0, ty - pad + py));
			for (let px = 0; px < PW; px++) {
				const x = Math.min(W - 1, Math.max(0, tx - pad + px));
				const i = y * W + x;
				const o = i * 4;
				const R = straight[o] / 255;
				const G = straight[o + 1] / 255;
				const B = straight[o + 2] / 255;
				// Outside the refined zone p is the solid decision.
				const P = (band[((y / s) | 0) * ww + ((x / s) | 0)] ? p8[i] : mask[i]) / 255;
				const t = py * PW + px;
				ch[t] = R;
				ch[S2 + t] = G;
				ch[2 * S2 + t] = B;
				ch[3 * S2 + t] = R * R;
				ch[4 * S2 + t] = R * G;
				ch[5 * S2 + t] = R * B;
				ch[6 * S2 + t] = G * G;
				ch[7 * S2 + t] = G * B;
				ch[8 * S2 + t] = B * B;
				ch[9 * S2 + t] = P;
				ch[10 * S2 + t] = R * P;
				ch[11 * S2 + t] = G * P;
				ch[12 * S2 + t] = B * P;
			}
		}
		box(ch, NCH);
		for (let t = 0; t < S2; t++) {
			const mr = ch[t];
			const mg = ch[S2 + t];
			const mb = ch[2 * S2 + t];
			const mp = ch[9 * S2 + t];
			const c00 = ch[3 * S2 + t] - mr * mr + eps;
			const c01 = ch[4 * S2 + t] - mr * mg;
			const c02 = ch[5 * S2 + t] - mr * mb;
			const c11 = ch[6 * S2 + t] - mg * mg + eps;
			const c12 = ch[7 * S2 + t] - mg * mb;
			const c22 = ch[8 * S2 + t] - mb * mb + eps;
			const vr = ch[10 * S2 + t] - mr * mp;
			const vg = ch[11 * S2 + t] - mg * mp;
			const vb = ch[12 * S2 + t] - mb * mp;
			const i00 = c11 * c22 - c12 * c12;
			const i01 = c02 * c12 - c01 * c22;
			const i02 = c01 * c12 - c02 * c11;
			const i11 = c00 * c22 - c02 * c02;
			const i12 = c01 * c02 - c00 * c12;
			const i22 = c00 * c11 - c01 * c01;
			const det = c00 * i00 + c01 * i01 + c02 * i02;
			const ar = (i00 * vr + i01 * vg + i02 * vb) / det;
			const ag = (i01 * vr + i11 * vg + i12 * vb) / det;
			const abb = (i02 * vr + i12 * vg + i22 * vb) / det;
			ab[t] = ar;
			ab[S2 + t] = ag;
			ab[2 * S2 + t] = abb;
			ab[3 * S2 + t] = mp - ar * mr - ag * mg - abb * mb;
		}
		box(ab, 4);
		for (let y = ty; y < ty1; y++) {
			const brow = ((y / s) | 0) * ww;
			for (let x = tx; x < tx1; x++) {
				if (!band[brow + ((x / s) | 0)]) continue;
				const i = y * W + x;
				const t = (y - ty + pad) * PW + (x - tx + pad);
				const o = i * 4;
				let q =
					ab[t] * (straight[o] / 255) + ab[S2 + t] * (straight[o + 1] / 255) + ab[2 * S2 + t] * (straight[o + 2] / 255) + ab[3 * S2 + t];
				q = q < 0 ? 0 : q > 1 ? 1 : q;
				mask[i] = Math.round(q * 255);
			}
		}
	}
}
