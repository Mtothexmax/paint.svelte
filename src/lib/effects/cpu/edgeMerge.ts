// Layer: effects/cpu. Superpixel segmentation via edge extension and adaptive
// region merging — after K. Wang, Y. Men, Y. Liu et al., "Superpixel
// segmentation of remote sensing images via edge extension and adaptive region
// merging", J. Vis. Commun. Image Represent. (2025), doi:10.1016/j.jvcir.2025.104628.
//
// The paper is closed access; this is a reconstruction of its published
// pipeline, not a transcription of its equations:
//   1. SLIC superpixels in CIELAB (grid seeds moved to the lowest gradient,
//      10 iterations, connectivity enforcement).
//   2. Pyramid multi-scale Canny on L* (levels 1, ½, ¼): a full-resolution
//      edge is kept when a coarser level confirms it nearby (suppresses
//      texture noise) or when it is very strong.
//   3. Gradient-guided endpoint extension: from every open contour end, walk
//      forward (direction estimated from the last pixels of the chain), at each
//      step taking the forward neighbour with the highest gradient, until the
//      walk touches another edge / superpixel boundary / the image border
//      (contour closed → kept) or the gradient fades or the length limit is hit
//      (discarded).
//   4. Fusion: initial regions = superpixels cut by the closed edges
//      (4-connected), edge pixels joined to the most similar neighbour region.
//   5. Region adjacency graph merging, cheapest pair first. Dissimilarity =
//      ΔE(mean Lab) + texture distance (GLCM contrast / homogeneity / energy /
//      entropy on 8 grey levels) + edge evidence on the shared boundary +
//      a geometry term (short shared boundary → less likely). A pair merges
//      when it is below the regionally adaptive threshold
//      min(τ(A), τ(B)), τ(R) = σ_colour(R) + k / √|R|, or when a region is
//      below the minimum size.

import { renderLabels } from './renderLabels';

export interface EdgeMergeOptions {
	/** Number of SLIC superpixels. */
	superpixels: number;
	/** SLIC compactness m. */
	compactness: number;
	/** 0..100: higher → more Canny edges. */
	edgeSensitivity: number;
	/** Maximum endpoint extension length in pixels (0 = off). */
	extension: number;
	/** Merge scale k of the adaptive threshold (0 = no merging). */
	mergeScale: number;
	/** Weight of the GLCM texture term. */
	texture: number;
	/** Regions smaller than this are always merged. */
	minSize: number;
	output: number;
	boundaryColor: number;
}

const DX = [1, 1, 0, -1, -1, -1, 0, 1];
const DY = [0, 1, 1, 1, 0, -1, -1, -1];

// ------------------------------------------------------------------- helpers

function toLab(src: Uint8ClampedArray, n: number): Float32Array {
	const lut = new Float64Array(256);
	for (let i = 0; i < 256; i++) {
		const c = i / 255;
		lut[i] = c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
	}
	const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
	const lab = new Float32Array(n * 3);
	for (let i = 0; i < n; i++) {
		const r = lut[src[i * 4]];
		const g = lut[src[i * 4 + 1]];
		const b = lut[src[i * 4 + 2]];
		const fx = f((0.412453 * r + 0.35758 * g + 0.180423 * b) / 0.950456);
		const fy = f(0.212671 * r + 0.71516 * g + 0.072169 * b);
		const fz = f((0.019334 * r + 0.119193 * g + 0.950227 * b) / 1.088754);
		lab[i * 3] = 116 * fy - 16;
		lab[i * 3 + 1] = 500 * (fx - fy);
		lab[i * 3 + 2] = 200 * (fy - fz);
	}
	return lab;
}

function gaussian(src: Float32Array, w: number, h: number, sigma: number): Float32Array {
	const r = Math.max(1, Math.ceil(sigma * 3));
	const k = new Float32Array(2 * r + 1);
	let s = 0;
	for (let i = -r; i <= r; i++) s += k[i + r] = Math.exp((-i * i) / (2 * sigma * sigma));
	for (let i = 0; i < k.length; i++) k[i] /= s;
	const tmp = new Float32Array(w * h);
	const out = new Float32Array(w * h);
	for (let y = 0; y < h; y++) {
		const row = y * w;
		for (let x = 0; x < w; x++) {
			let a = 0;
			for (let i = -r; i <= r; i++) {
				const xx = x + i < 0 ? 0 : x + i >= w ? w - 1 : x + i;
				a += src[row + xx] * k[i + r];
			}
			tmp[row + x] = a;
		}
	}
	for (let y = 0; y < h; y++) {
		for (let x = 0; x < w; x++) {
			let a = 0;
			for (let i = -r; i <= r; i++) {
				const yy = y + i < 0 ? 0 : y + i >= h ? h - 1 : y + i;
				a += tmp[yy * w + x] * k[i + r];
			}
			out[y * w + x] = a;
		}
	}
	return out;
}

interface Gradient {
	mag: Float32Array;
	gx: Float32Array;
	gy: Float32Array;
}

function sobel(g: Float32Array, w: number, h: number): Gradient {
	const n = w * h;
	const mag = new Float32Array(n);
	const gx = new Float32Array(n);
	const gy = new Float32Array(n);
	const at = (x: number, y: number) => g[(y < 0 ? 0 : y >= h ? h - 1 : y) * w + (x < 0 ? 0 : x >= w ? w - 1 : x)];
	for (let y = 0; y < h; y++) {
		for (let x = 0; x < w; x++) {
			const a = at(x - 1, y - 1);
			const b = at(x, y - 1);
			const c = at(x + 1, y - 1);
			const d = at(x - 1, y);
			const f = at(x + 1, y);
			const gg = at(x - 1, y + 1);
			const hh = at(x, y + 1);
			const ii = at(x + 1, y + 1);
			const sx = c + 2 * f + ii - a - 2 * d - gg;
			const sy = gg + 2 * hh + ii - a - 2 * b - c;
			const p = y * w + x;
			gx[p] = sx;
			gy[p] = sy;
			mag[p] = Math.hypot(sx, sy);
		}
	}
	return { mag, gx, gy };
}

function percentile(values: Float32Array, q: number): number {
	let max = 0;
	for (let i = 0; i < values.length; i++) if (values[i] > max) max = values[i];
	if (max <= 0) return 0;
	const bins = 2048;
	const hist = new Uint32Array(bins);
	for (let i = 0; i < values.length; i++) hist[Math.min(bins - 1, Math.floor((values[i] / max) * bins))]++;
	const target = q * values.length;
	let cum = 0;
	for (let b = 0; b < bins; b++) {
		cum += hist[b];
		if (cum >= target) return ((b + 1) / bins) * max;
	}
	return max;
}

/** Canny on a grey image; returns the edge map and the thresholds used. */
function canny(gray: Float32Array, w: number, h: number, sensitivity: number) {
	const n = w * h;
	const { mag, gx, gy } = sobel(gaussian(gray, w, h, 1), w, h);
	// Fraction of pixels treated as "not an edge": 0.93 (few) … 0.6 (many),
	// but never below a noise floor: the median gradient is ≈ 1.18 σ_noise
	// (Rayleigh), so 4 … 1 × median keeps noise responses out; plus an
	// absolute floor (Sobel ≈ 4 × ΔL*, i.e. ~1 L* unit).
	const median = percentile(mag, 0.5);
	const high = Math.max(4, percentile(mag, 0.93 - 0.0033 * sensitivity), median * (4 - 0.03 * sensitivity));
	const low = 0.4 * high;
	const nms = new Uint8Array(n); // 0 none, 1 weak, 2 strong
	for (let y = 1; y < h - 1; y++) {
		for (let x = 1; x < w - 1; x++) {
			const p = y * w + x;
			const m = mag[p];
			if (m < low) continue;
			const ax = Math.abs(gx[p]);
			const ay = Math.abs(gy[p]);
			let o: number; // neighbour offset along the gradient
			if (ay <= ax * 0.4142) o = 1;
			else if (ax <= ay * 0.4142) o = w;
			else o = gx[p] * gy[p] > 0 ? w + 1 : w - 1;
			if (m < mag[p - o] || m <= mag[p + o]) continue;
			nms[p] = m >= high ? 2 : 1;
		}
	}
	const edge = new Uint8Array(n);
	const stack: number[] = [];
	for (let p = 0; p < n; p++) {
		if (nms[p] !== 2 || edge[p]) continue;
		edge[p] = 1;
		stack.push(p);
		while (stack.length) {
			const q = stack.pop()!;
			const qx = q % w;
			for (let d = 0; d < 8; d++) {
				const x = qx + DX[d];
				if (x < 0 || x >= w) continue;
				const r = q + DY[d] * w + DX[d];
				if (r < 0 || r >= n || edge[r] || !nms[r]) continue;
				edge[r] = 1;
				stack.push(r);
			}
		}
	}
	return { edge, mag, high, low };
}

function downsample(g: Float32Array, w: number, h: number) {
	const w2 = Math.max(1, w >> 1);
	const h2 = Math.max(1, h >> 1);
	const out = new Float32Array(w2 * h2);
	for (let y = 0; y < h2; y++) {
		for (let x = 0; x < w2; x++) {
			const x0 = Math.min(w - 1, 2 * x);
			const y0 = Math.min(h - 1, 2 * y);
			const x1 = Math.min(w - 1, x0 + 1);
			const y1 = Math.min(h - 1, y0 + 1);
			out[y * w2 + x] = (g[y0 * w + x0] + g[y0 * w + x1] + g[y1 * w + x0] + g[y1 * w + x1]) / 4;
		}
	}
	return { g: out, w: w2, h: h2 };
}

// ---------------------------------------------------------------------- SLIC

function slic(lab: Float32Array, mag: Float32Array, w: number, h: number, count: number, m: number): Int32Array {
	const n = w * h;
	const S = Math.max(2, Math.round(Math.sqrt(n / Math.max(1, count))));
	const cx: number[] = [];
	const cy: number[] = [];
	const cl: number[] = [];
	const ca: number[] = [];
	const cb: number[] = [];
	for (let y = S >> 1; y < h; y += S) {
		for (let x = S >> 1; x < w; x += S) {
			// Move the seed to the lowest gradient in its 3×3 neighbourhood.
			let bx = x;
			let by = y;
			let bm = Infinity;
			for (let dy = -1; dy <= 1; dy++) {
				for (let dx = -1; dx <= 1; dx++) {
					const xx = x + dx;
					const yy = y + dy;
					if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
					if (mag[yy * w + xx] < bm) {
						bm = mag[yy * w + xx];
						bx = xx;
						by = yy;
					}
				}
			}
			const p = by * w + bx;
			cx.push(bx);
			cy.push(by);
			cl.push(lab[p * 3]);
			ca.push(lab[p * 3 + 1]);
			cb.push(lab[p * 3 + 2]);
		}
	}
	const K = cx.length;
	const labels = new Int32Array(n).fill(-1);
	const dist = new Float32Array(n);
	const spatial = (m * m) / (S * S);
	const acc = new Float64Array(K * 6);
	for (let iter = 0; iter < 10; iter++) {
		dist.fill(Infinity);
		for (let k = 0; k < K; k++) {
			const x0 = Math.max(0, Math.floor(cx[k] - S));
			const x1 = Math.min(w - 1, Math.ceil(cx[k] + S));
			const y0 = Math.max(0, Math.floor(cy[k] - S));
			const y1 = Math.min(h - 1, Math.ceil(cy[k] + S));
			for (let y = y0; y <= y1; y++) {
				const dy = y - cy[k];
				for (let x = x0; x <= x1; x++) {
					const p = y * w + x;
					const dl = lab[p * 3] - cl[k];
					const da = lab[p * 3 + 1] - ca[k];
					const db = lab[p * 3 + 2] - cb[k];
					const dx = x - cx[k];
					const d = dl * dl + da * da + db * db + (dx * dx + dy * dy) * spatial;
					if (d < dist[p]) {
						dist[p] = d;
						labels[p] = k;
					}
				}
			}
		}
		acc.fill(0);
		for (let p = 0; p < n; p++) {
			const k = labels[p];
			if (k < 0) continue;
			const o = k * 6;
			acc[o] += p % w;
			acc[o + 1] += (p / w) | 0;
			acc[o + 2] += lab[p * 3];
			acc[o + 3] += lab[p * 3 + 1];
			acc[o + 4] += lab[p * 3 + 2];
			acc[o + 5]++;
		}
		for (let k = 0; k < K; k++) {
			const c = acc[k * 6 + 5];
			if (c === 0) continue;
			cx[k] = acc[k * 6] / c;
			cy[k] = acc[k * 6 + 1] / c;
			cl[k] = acc[k * 6 + 2] / c;
			ca[k] = acc[k * 6 + 3] / c;
			cb[k] = acc[k * 6 + 4] / c;
		}
	}
	// Connectivity enforcement: relabel 4-connected pieces; pieces below
	// S²/4 join the previously labelled neighbouring piece.
	const out = new Int32Array(n).fill(-1);
	const minPiece = Math.max(1, (S * S) >> 2);
	const queue = new Int32Array(n);
	let next = 0;
	for (let s = 0; s < n; s++) {
		if (out[s] >= 0) continue;
		const sx = s % w;
		let adjacent = -1;
		for (let d = 0; d < 8; d += 2) {
			const x = sx + DX[d];
			const q = s + DY[d] * w + DX[d];
			if (x >= 0 && x < w && q >= 0 && q < n && out[q] >= 0) adjacent = out[q];
		}
		const k = labels[s];
		let qh = 0;
		let qt = 0;
		queue[qt++] = s;
		out[s] = next;
		while (qh < qt) {
			const p = queue[qh++];
			const px = p % w;
			for (let d = 0; d < 8; d += 2) {
				const x = px + DX[d];
				const q = p + DY[d] * w + DX[d];
				if (x < 0 || x >= w || q < 0 || q >= n || out[q] >= 0 || labels[q] !== k) continue;
				out[q] = next;
				queue[qt++] = q;
			}
		}
		if (qt < minPiece && adjacent >= 0) {
			for (let i = 0; i < qt; i++) out[queue[i]] = adjacent;
		} else next++;
	}
	return out;
}

// ------------------------------------------------------- endpoint extension

function extendEndpoints(
	edge: Uint8Array,
	barrier: Uint8Array,
	mag: Float32Array,
	low: number,
	w: number,
	h: number,
	maxLen: number
): void {
	const n = w * h;
	if (maxLen <= 0) return;
	const own = new Int32Array(n); // stamp per attempt: chain tail + path
	let stamp = 0;
	const neighbours = (p: number, out: number[]) => {
		out.length = 0;
		const x = p % w;
		for (let d = 0; d < 8; d++) {
			const xx = x + DX[d];
			const q = p + DY[d] * w + DX[d];
			if (xx >= 0 && xx < w && q >= 0 && q < n && edge[q]) out.push(q);
		}
	};
	const endpoints: number[] = [];
	const nb: number[] = [];
	for (let p = 0; p < n; p++) {
		if (!edge[p]) continue;
		neighbours(p, nb);
		if (nb.length === 1) endpoints.push(p);
	}
	const path: number[] = [];
	for (const e of endpoints) {
		stamp++;
		// Trace back along the chain to estimate the outgoing direction.
		own[e] = stamp;
		let cur = e;
		let back = e;
		for (let i = 0; i < 6; i++) {
			neighbours(cur, nb);
			const nxt = nb.find((q) => own[q] !== stamp);
			if (nxt === undefined) break;
			own[nxt] = stamp;
			// Also mark its neighbours that belong to the chain (thick corners).
			back = cur = nxt;
		}
		if (back === e) continue; // isolated pixel
		const ex = e % w;
		const ey = (e / w) | 0;
		const vx = ex - (back % w);
		const vy = ey - ((back / w) | 0);
		let dir = ((Math.round(Math.atan2(vy, vx) / (Math.PI / 4)) % 8) + 8) % 8;
		path.length = 0;
		let p = e;
		let closed = false;
		for (let step = 0; step < maxLen; step++) {
			const px = p % w;
			const py = (p / w) | 0;
			// Closed when touching a foreign edge or superpixel boundary.
			if (step > 0) {
				for (let d = 0; d < 8 && !closed; d++) {
					const x = px + DX[d];
					const y = py + DY[d];
					if (x < 0 || y < 0 || x >= w || y >= h) continue;
					const q = y * w + x;
					if (own[q] !== stamp && (edge[q] || barrier[q])) closed = true;
				}
				if (closed) break;
			}
			let best = -1;
			let bestDir = dir;
			let bestMag = -1;
			let border = false;
			for (const dd of [dir, (dir + 7) % 8, (dir + 1) % 8]) {
				const x = px + DX[dd];
				const y = py + DY[dd];
				if (x < 0 || y < 0 || x >= w || y >= h) {
					border = true;
					continue;
				}
				const q = y * w + x;
				if (own[q] === stamp) continue;
				if (mag[q] > bestMag) {
					bestMag = mag[q];
					best = q;
					bestDir = dd;
				}
			}
			if (border && step > 0) {
				closed = true;
				break;
			}
			if (best < 0 || bestMag < low) break; // gradient faded
			own[best] = stamp;
			path.push(best);
			p = best;
			dir = bestDir;
		}
		if (closed) for (const q of path) edge[q] = 1;
	}
}

// ------------------------------------------------------------------ merging

const GL = 8; // GLCM grey levels

interface Adj {
	shared: number;
	edge: number;
}

function glcmFeatures(m: Float64Array, o: number, out: Float64Array, oo: number) {
	let total = 0;
	for (let i = 0; i < GL * GL; i++) total += m[o + i];
	if (total === 0) {
		out[oo] = 0;
		out[oo + 1] = 1;
		out[oo + 2] = 1;
		out[oo + 3] = 0;
		return;
	}
	let contrast = 0;
	let homog = 0;
	let energy = 0;
	let entropy = 0;
	for (let i = 0; i < GL; i++) {
		for (let j = 0; j < GL; j++) {
			const p = m[o + i * GL + j] / total;
			if (p === 0) continue;
			const d = i - j;
			contrast += d * d * p;
			homog += p / (1 + Math.abs(d));
			energy += p * p;
			entropy -= p * Math.log(p);
		}
	}
	out[oo] = contrast / ((GL - 1) * (GL - 1));
	out[oo + 1] = homog;
	out[oo + 2] = energy;
	out[oo + 3] = entropy / Math.log(GL * GL);
}

export function edgeMergeLabels(src: Uint8ClampedArray, w: number, h: number, o: EdgeMergeOptions): Int32Array {
	const n = w * h;
	const lab = toLab(src, n);
	const L = new Float32Array(n);
	for (let i = 0; i < n; i++) L[i] = lab[i * 3];

	// 1. SLIC.
	const base = canny(L, w, h, o.edgeSensitivity);
	const sp = slic(lab, base.mag, w, h, Math.max(4, Math.round(o.superpixels)), Math.max(0.1, o.compactness));

	// 2. Pyramid multi-scale Canny fusion.
	const support = new Uint8Array(n);
	let lvl = { g: L, w, h };
	for (let level = 1; level <= 2; level++) {
		lvl = downsample(lvl.g, lvl.w, lvl.h);
		if (lvl.w < 8 || lvl.h < 8) break;
		const c = canny(lvl.g, lvl.w, lvl.h, o.edgeSensitivity);
		const f = 1 << level;
		for (let y = 0; y < h; y++) {
			const yy = Math.min(lvl.h - 1, (y / f) | 0);
			for (let x = 0; x < w; x++) {
				const xx = Math.min(lvl.w - 1, (x / f) | 0);
				if (c.edge[yy * lvl.w + xx]) support[y * w + x] = 1;
			}
		}
	}
	const edge = new Uint8Array(n);
	for (let y = 0; y < h; y++) {
		for (let x = 0; x < w; x++) {
			const p = y * w + x;
			if (!base.edge[p]) continue;
			let ok = base.mag[p] >= 2 * base.high;
			for (let dy = -1; dy <= 1 && !ok; dy++) {
				for (let dx = -1; dx <= 1 && !ok; dx++) {
					const xx = x + dx;
					const yy = y + dy;
					if (xx >= 0 && yy >= 0 && xx < w && yy < h && support[yy * w + xx]) ok = true;
				}
			}
			if (ok) edge[p] = 1;
		}
	}

	// 3. Close broken contours.
	const spBoundary = new Uint8Array(n);
	for (let y = 0; y < h; y++) {
		for (let x = 0; x < w; x++) {
			const p = y * w + x;
			if ((x + 1 < w && sp[p + 1] !== sp[p]) || (y + 1 < h && sp[p + w] !== sp[p])) spBoundary[p] = 1;
		}
	}
	extendEndpoints(edge, spBoundary, base.mag, base.low, w, h, Math.round(o.extension));

	// 4. Initial regions: superpixels cut by closed edges.
	const region = new Int32Array(n).fill(-1);
	const queue = new Int32Array(n);
	let R = 0;
	for (let s = 0; s < n; s++) {
		if (region[s] >= 0 || edge[s]) continue;
		let qh = 0;
		let qt = 0;
		queue[qt++] = s;
		region[s] = R;
		while (qh < qt) {
			const p = queue[qh++];
			const px = p % w;
			for (let d = 0; d < 8; d += 2) {
				const x = px + DX[d];
				const q = p + DY[d] * w + DX[d];
				if (x < 0 || x >= w || q < 0 || q >= n) continue;
				if (region[q] >= 0 || edge[q] || sp[q] !== sp[p]) continue;
				region[q] = R;
				queue[qt++] = q;
			}
		}
		R++;
	}
	if (R === 0) return new Int32Array(n);
	// Edge pixels join the neighbouring region with the closest mean colour.
	{
		const sum = new Float64Array(R * 4);
		for (let p = 0; p < n; p++) {
			const r = region[p];
			if (r < 0) continue;
			sum[r * 4] += lab[p * 3];
			sum[r * 4 + 1] += lab[p * 3 + 1];
			sum[r * 4 + 2] += lab[p * 3 + 2];
			sum[r * 4 + 3]++;
		}
		let pending = true;
		while (pending) {
			pending = false;
			let progressed = false;
			for (let p = 0; p < n; p++) {
				if (region[p] >= 0) continue;
				const px = p % w;
				let best = -1;
				let bestD = Infinity;
				for (let d = 0; d < 8; d += 2) {
					const x = px + DX[d];
					const q = p + DY[d] * w + DX[d];
					if (x < 0 || x >= w || q < 0 || q >= n) continue;
					const r = region[q];
					if (r < 0) continue;
					const c = sum[r * 4 + 3];
					const dl = lab[p * 3] - sum[r * 4] / c;
					const da = lab[p * 3 + 1] - sum[r * 4 + 1] / c;
					const db = lab[p * 3 + 2] - sum[r * 4 + 2] / c;
					const dd = dl * dl + da * da + db * db;
					if (dd < bestD) {
						bestD = dd;
						best = r;
					}
				}
				if (best >= 0) {
					region[p] = best;
					progressed = true;
				} else pending = true;
			}
			if (!progressed) break;
		}
		for (let p = 0; p < n; p++) if (region[p] < 0) region[p] = 0;
	}

	// 5. Region statistics.
	const size = new Float64Array(R);
	const s1 = new Float64Array(R * 3);
	const s2 = new Float64Array(R);
	const glcm = new Float64Array(R * GL * GL);
	const perim = new Float64Array(R);
	const grey = new Uint8Array(n);
	for (let p = 0; p < n; p++) grey[p] = Math.max(0, Math.min(GL - 1, Math.floor((lab[p * 3] / 100) * GL)));
	const adj: Map<number, Adj>[] = Array.from({ length: R }, () => new Map());
	const link = (a: number, b: number, isEdge: boolean) => {
		let e = adj[a].get(b);
		if (!e) {
			e = { shared: 0, edge: 0 };
			adj[a].set(b, e);
			adj[b].set(a, e);
		}
		e.shared++;
		if (isEdge) e.edge++;
	};
	for (let y = 0; y < h; y++) {
		for (let x = 0; x < w; x++) {
			const p = y * w + x;
			const r = region[p];
			size[r]++;
			const l0 = lab[p * 3];
			const a0 = lab[p * 3 + 1];
			const b0 = lab[p * 3 + 2];
			s1[r * 3] += l0;
			s1[r * 3 + 1] += a0;
			s1[r * 3 + 2] += b0;
			s2[r] += l0 * l0 + a0 * a0 + b0 * b0;
			for (let side = 0; side < 2; side++) {
				const q = side === 0 ? (x + 1 < w ? p + 1 : -1) : y + 1 < h ? p + w : -1;
				if (q < 0) continue;
				const rq = region[q];
				if (rq === r) {
					const g0 = grey[p];
					const g1 = grey[q];
					glcm[r * GL * GL + g0 * GL + g1]++;
					glcm[r * GL * GL + g1 * GL + g0]++;
				} else {
					perim[r]++;
					perim[rq]++;
					link(r, rq, edge[p] === 1 || edge[q] === 1);
				}
			}
		}
	}

	const feat = new Float64Array(R * 4);
	for (let r = 0; r < R; r++) glcmFeatures(glcm, r * GL * GL, feat, r * 4);
	const sigma = (r: number) => {
		const c = size[r];
		const m2 = (s1[r * 3] ** 2 + s1[r * 3 + 1] ** 2 + s1[r * 3 + 2] ** 2) / (c * c);
		return Math.sqrt(Math.max(0, s2[r] / c - m2));
	};
	const k = Math.max(0, o.mergeScale);
	const texW = Math.max(0, o.texture) * 25;
	const minSize = Math.max(0, Math.round(o.minSize));
	const tau = (r: number) => sigma(r) + k / Math.sqrt(size[r]);
	const dissimilarity = (a: number, b: number, e: Adj) => {
		const ca = size[a];
		const cb = size[b];
		const dl = s1[a * 3] / ca - s1[b * 3] / cb;
		const da = s1[a * 3 + 1] / ca - s1[b * 3 + 1] / cb;
		const db = s1[a * 3 + 2] / ca - s1[b * 3 + 2] / cb;
		let dt = 0;
		for (let i = 0; i < 4; i++) dt += (feat[a * 4 + i] - feat[b * 4 + i]) ** 2;
		const edgeFrac = e.edge / e.shared;
		const geom = 1 - e.shared / Math.max(1, Math.min(perim[a], perim[b]));
		return Math.hypot(dl, da, db) + texW * Math.sqrt(dt) + 25 * edgeFrac + 5 * geom;
	};

	// 6. Cheapest-first merging with lazy heap entries.
	const parent = new Int32Array(R);
	for (let r = 0; r < R; r++) parent[r] = r;
	const version = new Int32Array(R);
	const hd: number[] = [];
	const ha: number[] = [];
	const hb: number[] = [];
	const hva: number[] = [];
	const hvb: number[] = [];
	const swap = (i: number, j: number) => {
		[hd[i], hd[j]] = [hd[j], hd[i]];
		[ha[i], ha[j]] = [ha[j], ha[i]];
		[hb[i], hb[j]] = [hb[j], hb[i]];
		[hva[i], hva[j]] = [hva[j], hva[i]];
		[hvb[i], hvb[j]] = [hvb[j], hvb[i]];
	};
	const push = (a: number, b: number) => {
		const e = adj[a].get(b)!;
		hd.push(dissimilarity(a, b, e));
		ha.push(a);
		hb.push(b);
		hva.push(version[a]);
		hvb.push(version[b]);
		let i = hd.length - 1;
		while (i > 0) {
			const p = (i - 1) >> 1;
			if (hd[p] <= hd[i]) break;
			swap(p, i);
			i = p;
		}
	};
	const popTop = () => {
		const last = hd.length - 1;
		swap(0, last);
		hd.pop();
		ha.pop();
		hb.pop();
		hva.pop();
		hvb.pop();
		let i = 0;
		for (;;) {
			const l = 2 * i + 1;
			const r = l + 1;
			let m = i;
			if (l < hd.length && hd[l] < hd[m]) m = l;
			if (r < hd.length && hd[r] < hd[m]) m = r;
			if (m === i) break;
			swap(m, i);
			i = m;
		}
	};
	if (k > 0 || minSize > 0) {
		for (let a = 0; a < R; a++) for (const b of adj[a].keys()) if (a < b) push(a, b);
		while (hd.length > 0) {
			const d = hd[0];
			const a = ha[0];
			const b = hb[0];
			const stale = hva[0] !== version[a] || hvb[0] !== version[b] || parent[a] !== a || parent[b] !== b;
			popTop();
			if (stale) continue;
			const small = size[a] < minSize || size[b] < minSize;
			if (!small && (k === 0 || d > Math.min(tau(a), tau(b)))) continue;
			// Merge the smaller into the larger.
			const [keep, gone] = size[a] >= size[b] ? [a, b] : [b, a];
			const shared = adj[keep].get(gone)!.shared;
			parent[gone] = keep;
			size[keep] += size[gone];
			s1[keep * 3] += s1[gone * 3];
			s1[keep * 3 + 1] += s1[gone * 3 + 1];
			s1[keep * 3 + 2] += s1[gone * 3 + 2];
			s2[keep] += s2[gone];
			perim[keep] += perim[gone] - 2 * shared;
			for (let i = 0; i < GL * GL; i++) glcm[keep * GL * GL + i] += glcm[gone * GL * GL + i];
			glcmFeatures(glcm, keep * GL * GL, feat, keep * 4);
			adj[keep].delete(gone);
			for (const [c, e] of adj[gone]) {
				if (c === keep) continue;
				adj[c].delete(gone);
				const existing = adj[keep].get(c);
				if (existing) {
					existing.shared += e.shared;
					existing.edge += e.edge;
				} else {
					adj[keep].set(c, e);
					adj[c].set(keep, e);
				}
			}
			adj[gone].clear();
			version[keep]++;
			for (const c of adj[keep].keys()) push(keep, c);
		}
	}
	const find = (r: number) => {
		while (parent[r] !== r) r = parent[r] = parent[parent[r]];
		return r;
	};
	const labels = new Int32Array(n);
	for (let p = 0; p < n; p++) labels[p] = find(region[p]);
	return labels;
}

export function edgeMerge(src: Uint8ClampedArray, w: number, h: number, o: EdgeMergeOptions): Uint8ClampedArray {
	return renderLabels(src, w, h, edgeMergeLabels(src, w, h, o), o.output, o.boundaryColor);
}
