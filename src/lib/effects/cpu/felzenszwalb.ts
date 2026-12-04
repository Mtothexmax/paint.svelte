// Layer: effects/cpu. Felzenszwalb–Huttenlocher graph-based segmentation.
//
// P. F. Felzenszwalb, D. P. Huttenlocher, "Efficient Graph-Based Image
// Segmentation", IJCV 59(2), 2004.
//
// Pixels are graph nodes; every pixel is joined to its 8 neighbours by an edge
// weighted with the colour distance (RGB premultiplied by alpha, plus alpha,
// after a small Gaussian pre-smoothing that suppresses noise/JPEG artefacts).
// Edges are processed in ascending weight. Two components C1, C2 are merged
// when the edge between them is no heavier than either component's internal
// difference plus k/|C|:
//
//     w <= min(Int(C1) + k/|C1|, Int(C2) + k/|C2|)
//
// where Int(C) is the heaviest edge of C's minimum spanning tree — which, as
// edges arrive in sorted order, is simply the weight of the edge that last
// merged into C. Larger k → larger segments. A final pass merges components
// smaller than `minSize` with their neighbour across the lightest edge.
//
// Implementation notes (for multi-megapixel images in a worker):
//  - weights are quantised to 1/64 and sorted with a COUNTING sort, O(n);
//  - an edge is identified by `pixel*4 + direction` (right, down,
//    down-right, up-right), so no endpoint arrays are needed;
//  - union–find uses union by size and path halving.

export interface FelzenszwalbOptions {
	/** Gaussian pre-smoothing (0 = none). The paper uses 0.8. */
	sigma: number;
	/** Scale parameter k (observation scale, larger = bigger segments). */
	k: number;
	/** Components below this many pixels are merged into a neighbour. */
	minSize: number;
	/** 0 mean colour, 1 random colours, 2 mean colour + boundaries,
	 *  3 original + boundaries */
	output: number;
	/** 0xRRGGBB for boundary output modes. */
	boundaryColor: number;
	/** 1 = merge thin slivers left along smoothed edges (default on). */
	mergeThin?: number;
}

const SCALE = 64;
/** Max distance √(4·255²) = 510 → 510·64 = 32640 buckets. */
const BUCKETS = 32768;
const NONE = 0xffff;

function gaussianBlur(ch: Float32Array, w: number, h: number, sigma: number, tmp: Float32Array): void {
	const r = Math.max(1, Math.ceil(sigma * 4));
	const kernel = new Float32Array(2 * r + 1);
	let sum = 0;
	for (let i = -r; i <= r; i++) {
		const v = Math.exp(-(i * i) / (2 * sigma * sigma));
		kernel[i + r] = v;
		sum += v;
	}
	for (let i = 0; i < kernel.length; i++) kernel[i] /= sum;
	// horizontal → tmp
	for (let y = 0; y < h; y++) {
		const row = y * w;
		for (let x = 0; x < w; x++) {
			let acc = 0;
			for (let i = -r; i <= r; i++) {
				const xx = x + i < 0 ? 0 : x + i >= w ? w - 1 : x + i;
				acc += ch[row + xx] * kernel[i + r];
			}
			tmp[row + x] = acc;
		}
	}
	// vertical → ch
	for (let y = 0; y < h; y++) {
		for (let x = 0; x < w; x++) {
			let acc = 0;
			for (let i = -r; i <= r; i++) {
				const yy = y + i < 0 ? 0 : y + i >= h ? h - 1 : y + i;
				acc += tmp[yy * w + x] * kernel[i + r];
			}
			ch[y * w + x] = acc;
		}
	}
}

/** Segments the image; returns the component root of every pixel. */
export function felzenszwalbLabels(
	src: Uint8ClampedArray,
	w: number,
	h: number,
	sigma: number,
	k: number,
	minSize: number,
	mergeThin = true
): Int32Array {
	const n = w * h;
	// Features: straight RGB premultiplied by alpha (so fully transparent
	// pixels all look alike regardless of their hidden colour) + alpha.
	const c0 = new Float32Array(n);
	const c1 = new Float32Array(n);
	const c2 = new Float32Array(n);
	const c3 = new Float32Array(n);
	for (let i = 0; i < n; i++) {
		const a = src[i * 4 + 3] / 255;
		c0[i] = src[i * 4] * a;
		c1[i] = src[i * 4 + 1] * a;
		c2[i] = src[i * 4 + 2] * a;
		c3[i] = src[i * 4 + 3];
	}
	if (sigma > 0.05) {
		const tmp = new Float32Array(n);
		gaussianBlur(c0, w, h, sigma, tmp);
		gaussianBlur(c1, w, h, sigma, tmp);
		gaussianBlur(c2, w, h, sigma, tmp);
		gaussianBlur(c3, w, h, sigma, tmp);
	}

	// Edge weights (quantised) + histogram for the counting sort.
	const weight = new Uint16Array(n * 4);
	const counts = new Uint32Array(BUCKETS + 1);
	let edges = 0;
	for (let y = 0; y < h; y++) {
		for (let x = 0; x < w; x++) {
			const p = y * w + x;
			for (let d = 0; d < 4; d++) {
				let q: number;
				if (d === 0) q = x + 1 < w ? p + 1 : -1;
				else if (d === 1) q = y + 1 < h ? p + w : -1;
				else if (d === 2) q = x + 1 < w && y + 1 < h ? p + w + 1 : -1;
				else q = x + 1 < w && y > 0 ? p - w + 1 : -1;
				const e = p * 4 + d;
				if (q < 0) {
					weight[e] = NONE;
					continue;
				}
				const d0 = c0[p] - c0[q];
				const d1 = c1[p] - c1[q];
				const d2 = c2[p] - c2[q];
				const d3 = c3[p] - c3[q];
				let wq = Math.round(Math.sqrt(d0 * d0 + d1 * d1 + d2 * d2 + d3 * d3) * SCALE);
				if (wq >= BUCKETS) wq = BUCKETS - 1;
				weight[e] = wq;
				counts[wq + 1]++;
				edges++;
			}
		}
	}
	for (let i = 1; i <= BUCKETS; i++) counts[i] += counts[i - 1];
	const order = new Uint32Array(edges);
	for (let e = 0; e < n * 4; e++) {
		const wq = weight[e];
		if (wq === NONE) continue;
		order[counts[wq]++] = e;
	}

	const parent = new Int32Array(n);
	const size = new Uint32Array(n);
	const thresh = new Float32Array(n);
	for (let i = 0; i < n; i++) {
		parent[i] = i;
		size[i] = 1;
		thresh[i] = k;
	}
	const find = (x: number): number => {
		while (parent[x] !== x) {
			parent[x] = parent[parent[x]];
			x = parent[x];
		}
		return x;
	};
	const join = (a: number, b: number): number => {
		if (size[a] < size[b]) {
			const t = a;
			a = b;
			b = t;
		}
		parent[b] = a;
		size[a] += size[b];
		return a;
	};
	const other = (e: number): number => {
		const p = e >>> 2;
		const d = e & 3;
		return d === 0 ? p + 1 : d === 1 ? p + w : d === 2 ? p + w + 1 : p - w + 1;
	};

	for (let i = 0; i < edges; i++) {
		const e = order[i];
		const a = find(e >>> 2);
		const b = find(other(e));
		if (a === b) continue;
		const wgt = weight[e] / SCALE;
		if (wgt <= thresh[a] && wgt <= thresh[b]) {
			const r = join(a, b);
			thresh[r] = wgt + k / size[r];
		}
	}

	if (minSize > 1) {
		for (let i = 0; i < edges; i++) {
			const e = order[i];
			const a = find(e >>> 2);
			const b = find(other(e));
			if (a !== b && (size[a] < minSize || size[b] < minSize)) join(a, b);
		}
	}

	// Edge-ramp clean-up (extension, optional): the pre-smoothing turns every
	// hard edge into a short colour RAMP, and that ramp often survives as its
	// own 1–2 px sliver along the boundary between two regions. A sliver is a
	// component that is
	//   - thin: mean thickness 2·area / boundary-length < max(1.5, 1.5·σ) px,
	//   - a ramp: its mean colour lies BETWEEN its two main neighbours (on the
	//     segment A→B in colour space, not near either end, close to the line).
	// Only those are merged (into the neighbour across their lightest edge).
	// A thin feature with its own colour — a dark hairline or text stroke on a
	// light background — is not "between" its neighbours and is kept.
	if (mergeThin) mergeRampSlivers();

	function mergeRampSlivers(): void {
		const boundary = new Uint32Array(n);
		const pairs = (cb: (a: number, b: number) => void) => {
			for (let y = 0; y < h; y++) {
				for (let x = 0; x < w; x++) {
					const p = y * w + x;
					const a = find(p);
					if (x + 1 < w) {
						const b = find(p + 1);
						if (a !== b) cb(a, b);
					}
					if (y + 1 < h) {
						const b = find(p + w);
						if (a !== b) cb(a, b);
					}
				}
			}
		};
		pairs((a, b) => {
			boundary[a]++;
			boundary[b]++;
		});
		const limit = Math.max(1.5, sigma * 1.5);
		const thin = new Uint8Array(n);
		let anyThin = false;
		for (let i = 0; i < n; i++) {
			if (parent[i] === i && boundary[i] > 0 && (2 * size[i]) / boundary[i] < limit) {
				thin[i] = 1;
				anyThin = true;
			}
		}
		if (!anyThin) return;

		// Mean SMOOTHED feature colour per component — the ramp only exists in
		// the smoothed image (unsmoothed, a sliver's pixels are pure A or B).
		const sum = [new Float32Array(n), new Float32Array(n), new Float32Array(n), new Float32Array(n)];
		for (let p = 0; p < n; p++) {
			const r = find(p);
			sum[0][r] += c0[p];
			sum[1][r] += c1[p];
			sum[2][r] += c2[p];
			sum[3][r] += c3[p];
		}
		const mean = (r: number, c: number) => sum[c][r] / size[r];

		// Shared boundary length with each neighbour, for thin components.
		const neigh = new Map<number, Map<number, number>>();
		const add = (t: number, o: number) => {
			let m = neigh.get(t);
			if (!m) neigh.set(t, (m = new Map()));
			m.set(o, (m.get(o) ?? 0) + 1);
		};
		pairs((a, b) => {
			if (thin[a]) add(a, b);
			if (thin[b]) add(b, a);
		});

		const ramp = new Uint8Array(n);
		for (const [t, m] of neigh) {
			if (m.size < 2) continue; // enclosed: a feature of its own
			const top = [...m.entries()].sort((x, y) => y[1] - x[1]);
			const A = top[0][0];
			const B = top[1][0];
			let ab2 = 0;
			let dot = 0;
			for (let c = 0; c < 4; c++) {
				const ab = mean(B, c) - mean(A, c);
				ab2 += ab * ab;
				dot += (mean(t, c) - mean(A, c)) * ab;
			}
			if (ab2 < 1) continue;
			const u = dot / ab2; // position along A→B
			let d2 = 0;
			for (let c = 0; c < 4; c++) {
				const onLine = mean(A, c) + u * (mean(B, c) - mean(A, c));
				d2 += (mean(t, c) - onLine) ** 2;
			}
			const dist = Math.sqrt(d2);
			if (u > 0.08 && u < 0.92 && dist < 0.25 * Math.sqrt(ab2) + 6) ramp[t] = 1;
		}

		for (let i = 0; i < edges; i++) {
			const e = order[i];
			const a = find(e >>> 2);
			const b = find(other(e));
			if (a === b || !(ramp[a] || ramp[b])) continue;
			const keep = size[a] >= size[b] ? ramp[a] : ramp[b];
			ramp[join(a, b)] = keep;
		}
	}

	const labels = new Int32Array(n);
	for (let i = 0; i < n; i++) labels[i] = find(i);
	return labels;
}

function hashColor(root: number): [number, number, number] {
	let x = (root + 0x9e3779b9) | 0;
	x = Math.imul(x ^ (x >>> 16), 0x85ebca6b);
	x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35);
	x ^= x >>> 16;
	// Keep colours reasonably bright and distinct.
	return [64 + (x & 0xbf), 64 + ((x >>> 8) & 0xbf), 64 + ((x >>> 16) & 0xbf)];
}

export function felzenszwalb(
	src: Uint8ClampedArray,
	w: number,
	h: number,
	o: FelzenszwalbOptions
): Uint8ClampedArray {
	const n = w * h;
	const labels = felzenszwalbLabels(
		src,
		w,
		h,
		Math.max(0, o.sigma),
		Math.max(1, o.k),
		Math.max(0, Math.round(o.minSize)),
		o.mergeThin !== 0
	);
	const out = new Uint8ClampedArray(src.length);
	const mode = Math.round(o.output);

	if (mode === 1) {
		const cache = new Map<number, [number, number, number]>();
		for (let i = 0; i < n; i++) {
			const root = labels[i];
			let c = cache.get(root);
			if (!c) {
				c = hashColor(root);
				cache.set(root, c);
			}
			out[i * 4] = c[0];
			out[i * 4 + 1] = c[1];
			out[i * 4 + 2] = c[2];
			out[i * 4 + 3] = src[i * 4 + 3];
		}
		return out;
	}

	if (mode === 3) {
		out.set(src);
	} else {
		// Alpha-weighted mean colour per component (straight colours).
		const sr = new Float64Array(n);
		const sg = new Float64Array(n);
		const sb = new Float64Array(n);
		const sa = new Float64Array(n);
		for (let i = 0; i < n; i++) {
			const root = labels[i];
			const a = src[i * 4 + 3];
			sr[root] += src[i * 4] * a;
			sg[root] += src[i * 4 + 1] * a;
			sb[root] += src[i * 4 + 2] * a;
			sa[root] += a;
		}
		for (let i = 0; i < n; i++) {
			const root = labels[i];
			const a = sa[root];
			if (a > 0) {
				out[i * 4] = sr[root] / a;
				out[i * 4 + 1] = sg[root] / a;
				out[i * 4 + 2] = sb[root] / a;
			}
			out[i * 4 + 3] = src[i * 4 + 3];
		}
	}

	if (mode === 2 || mode === 3) {
		const br = (o.boundaryColor >> 16) & 255;
		const bg = (o.boundaryColor >> 8) & 255;
		const bb = o.boundaryColor & 255;
		for (let y = 0; y < h; y++) {
			for (let x = 0; x < w; x++) {
				const p = y * w + x;
				const l = labels[p];
				const edge = (x + 1 < w && labels[p + 1] !== l) || (y + 1 < h && labels[p + w] !== l);
				if (!edge) continue;
				out[p * 4] = br;
				out[p * 4 + 1] = bg;
				out[p * 4 + 2] = bb;
				out[p * 4 + 3] = 255;
			}
		}
	}
	return out;
}
