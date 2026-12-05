// Layer: effects/cpu. Hierarchical Histogram Threshold Segmentation (HHTS).
//
// Chang, Seibt, von Rymon Lipinski: "Hierarchical Histogram Threshold
// Segmentation – Auto-terminating High-detail Oversegmentation", CVPR 2024.
// Port of the authors' reference implementation
// (https://github.com/changtvs/HHTS, Apache-2.0, © TH Nürnberg Game Tech Lab).
//
// Top-down: start with one segment, repeatedly take the segment with the
// largest split criterion  max_c( stdDev_c · size² )  over up to nine 8-bit
// channels (RGB, HSV, Lab in OpenCV's 8-bit encodings), and split it on the
// best channel:
//   1. histogram of that channel inside the segment, bins = min(B, width),
//      range [min, max+1);
//   2. response = 1D Laplacian [1, −2, 1] (replicate border), weighted by
//      1 / (((N/2 − cum_b) / (N/2) · 2)^4 + 1) to prefer ~50/50 partitions;
//   3. threshold bin = argmax → value; low = v ≤ t, high = v > t;
//   4. 4-connected components of low and of high; components smaller than
//      the minimum size are "small" and get absorbed by flooding from the big
//      components (fixed range ±1 over the class map 2 = low, 3 = small,
//      4 = high), which also joins big parts linked through small ones;
//   5. if either side has no big component the channel is exhausted for this
//      segment and the next-best channel is tried.
// Segments stop splitting when every channel is exhausted (width < 2 or no
// valid partition) or size/2 < min size ("auto-termination"), or when the
// requested number of superpixels is reached.
//
// Differences from the reference: segments keep explicit pixel lists instead
// of full-image masks (O(segment) per split instead of O(image)); a binary
// heap replaces the sorted vector; the colour conversions follow OpenCV's
// formulas in floating point (may differ by ±1 from its lookup tables).

import { renderLabels } from './renderLabels';

export interface HhtsOptions {
	/** Target number of segments; 0 = auto-terminate (split until exhausted). */
	superpixels: number;
	/** Histogram bins (reference examples: 32). */
	bins: number;
	/** Minimum segment size in pixels (reference: 64). */
	minSize: number;
	rgb: number;
	hsv: number;
	lab: number;
	/** 3×3 Gaussian blur on the channels before segmenting. */
	blur: number;
	output: number;
	boundaryColor: number;
}

// ---------------------------------------------------------------- channels

function srgbToLinear(v: number): number {
	const c = v / 255;
	return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

function labF(t: number): number {
	return t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116;
}

function blur3(src: Uint8Array, w: number, h: number): Uint8Array {
	// OpenCV GaussianBlur 3×3, σ = 0 → [1 2 1]/4 separable, BORDER_REFLECT_101.
	const rx = (x: number) => (x < 0 ? (w > 1 ? 1 : 0) : x >= w ? (w > 1 ? w - 2 : 0) : x);
	const ry = (y: number) => (y < 0 ? (h > 1 ? 1 : 0) : y >= h ? (h > 1 ? h - 2 : 0) : y);
	const tmp = new Uint16Array(w * h);
	for (let y = 0; y < h; y++) {
		const row = y * w;
		for (let x = 0; x < w; x++) tmp[row + x] = src[row + rx(x - 1)] + 2 * src[row + x] + src[row + rx(x + 1)];
	}
	const out = new Uint8Array(w * h);
	for (let y = 0; y < h; y++) {
		const a = ry(y - 1) * w;
		const b = y * w;
		const c = ry(y + 1) * w;
		for (let x = 0; x < w; x++) out[b + x] = (tmp[a + x] + 2 * tmp[b + x] + tmp[c + x] + 8) >> 4;
	}
	return out;
}

function buildChannels(src: Uint8ClampedArray, w: number, h: number, o: HhtsOptions): Uint8Array[] {
	const n = w * h;
	const channels: Uint8Array[] = [];
	const useRgb = o.rgb !== 0;
	const useHsv = o.hsv !== 0;
	const useLab = o.lab !== 0 || (!useRgb && !useHsv); // never zero channels
	if (useRgb) {
		const r = new Uint8Array(n);
		const g = new Uint8Array(n);
		const b = new Uint8Array(n);
		for (let i = 0; i < n; i++) {
			r[i] = src[i * 4];
			g[i] = src[i * 4 + 1];
			b[i] = src[i * 4 + 2];
		}
		channels.push(r, g, b);
	}
	if (useHsv) {
		const H = new Uint8Array(n);
		const S = new Uint8Array(n);
		const V = new Uint8Array(n);
		for (let i = 0; i < n; i++) {
			const r = src[i * 4];
			const g = src[i * 4 + 1];
			const b = src[i * 4 + 2];
			const v = Math.max(r, g, b);
			const d = v - Math.min(r, g, b);
			let hue = 0;
			if (d > 0) {
				if (v === r) hue = (60 * (g - b)) / d;
				else if (v === g) hue = 120 + (60 * (b - r)) / d;
				else hue = 240 + (60 * (r - g)) / d;
				if (hue < 0) hue += 360;
			}
			H[i] = Math.round(hue / 2) % 180; // OpenCV 8-bit hue: 0..179
			S[i] = v === 0 ? 0 : Math.round((255 * d) / v);
			V[i] = v;
		}
		channels.push(H, S, V);
	}
	if (useLab) {
		const lut = new Float64Array(256);
		for (let i = 0; i < 256; i++) lut[i] = srgbToLinear(i);
		const L = new Uint8Array(n);
		const A = new Uint8Array(n);
		const B = new Uint8Array(n);
		for (let i = 0; i < n; i++) {
			const r = lut[src[i * 4]];
			const g = lut[src[i * 4 + 1]];
			const b = lut[src[i * 4 + 2]];
			const X = (0.412453 * r + 0.35758 * g + 0.180423 * b) / 0.950456;
			const Y = 0.212671 * r + 0.71516 * g + 0.072169 * b;
			const Z = (0.019334 * r + 0.119193 * g + 0.950227 * b) / 1.088754;
			const fy = labF(Y);
			const l = Y > 0.008856 ? 116 * fy - 16 : 903.3 * Y;
			L[i] = Math.max(0, Math.min(255, Math.round((l * 255) / 100)));
			A[i] = Math.max(0, Math.min(255, Math.round(500 * (labF(X) - fy) + 128)));
			B[i] = Math.max(0, Math.min(255, Math.round(200 * (fy - labF(Z)) + 128)));
		}
		channels.push(L, A, B);
	}
	return o.blur !== 0 ? channels.map((c) => blur3(c, w, h)) : channels;
}

// ---------------------------------------------------------------- segments

interface Segment {
	id: number;
	pixels: Int32Array;
	/** Per channel: min, max, split criterion (−1 = exhausted). */
	cmin: Int32Array;
	cmax: Int32Array;
	crit: Float64Array;
	splitCrit: number;
	splitCh: number;
}

function makeSegment(channels: Uint8Array[], pixels: Int32Array, id: number, minSize: number): Segment {
	const C = channels.length;
	const seg: Segment = {
		id,
		pixels,
		cmin: new Int32Array(C),
		cmax: new Int32Array(C),
		crit: new Float64Array(C).fill(-1),
		splitCrit: -1,
		splitCh: -1
	};
	const size = pixels.length;
	if (size / 2 < minSize) return seg; // not size-splittable
	for (let c = 0; c < C; c++) {
		const ch = channels[c];
		let lo = 255;
		let hi = 0;
		let sum = 0;
		let sum2 = 0;
		for (let k = 0; k < size; k++) {
			const v = ch[pixels[k]];
			if (v < lo) lo = v;
			if (v > hi) hi = v;
			sum += v;
			sum2 += v * v;
		}
		seg.cmin[c] = lo;
		seg.cmax[c] = hi;
		if (hi - lo < 2) continue; // too narrow → exhausted
		const mean = sum / size;
		const sd = Math.sqrt(Math.max(0, sum2 / size - mean * mean));
		seg.crit[c] = sd * size * size;
		if (seg.crit[c] > seg.splitCrit) {
			seg.splitCrit = seg.crit[c];
			seg.splitCh = c;
		}
	}
	return seg;
}

function isSplittable(s: Segment, minSize: number): boolean {
	return s.splitCrit > 0 && s.pixels.length / 2 >= minSize;
}

/** Max-heap on splitCrit. */
class SegmentHeap {
	items: Segment[] = [];
	get size() {
		return this.items.length;
	}
	push(s: Segment) {
		const a = this.items;
		a.push(s);
		let i = a.length - 1;
		while (i > 0) {
			const p = (i - 1) >> 1;
			if (a[p].splitCrit >= a[i].splitCrit) break;
			[a[p], a[i]] = [a[i], a[p]];
			i = p;
		}
	}
	pop(): Segment {
		const a = this.items;
		const top = a[0];
		const last = a.pop()!;
		if (a.length > 0) {
			a[0] = last;
			let i = 0;
			for (;;) {
				const l = 2 * i + 1;
				const r = l + 1;
				let m = i;
				if (l < a.length && a[l].splitCrit > a[m].splitCrit) m = l;
				if (r < a.length && a[r].splitCrit > a[m].splitCrit) m = r;
				if (m === i) break;
				[a[m], a[i]] = [a[i], a[m]];
				i = m;
			}
		}
		return top;
	}
}

function channelThreshold(ch: Uint8Array, pixels: Int32Array, lo: number, hi: number, maxBins: number): number {
	const width = hi - lo;
	const bins = Math.max(1, Math.min(maxBins, width));
	const span = hi + 1 - lo;
	const hist = new Float64Array(bins);
	for (let k = 0; k < pixels.length; k++) hist[Math.floor(((ch[pixels[k]] - lo) * bins) / span)]++;
	// Total as in the reference: int(cum[last]), mean = int(total / 2).
	const total = pixels.length;
	const mean = Math.floor(total / 2);
	let cum = 0;
	let best = -Infinity;
	let bestBin = 0;
	for (let b = 0; b < bins; b++) {
		cum += hist[b];
		const left = hist[b > 0 ? b - 1 : 0];
		const right = hist[b < bins - 1 ? b + 1 : bins - 1];
		const response = left - 2 * hist[b] + right;
		const t = ((mean - cum) / mean) * 2;
		const weight = 1 / (t * t * t * t + 1);
		const v = response * weight;
		if (v > best) {
			best = v;
			bestBin = b;
		}
	}
	return Math.trunc(lo + 0.5 * ((span * (2 * bestBin + 1)) / bins - 1));
}

export function hhtsLabels(src: Uint8ClampedArray, w: number, h: number, o: HhtsOptions): Int32Array {
	const n = w * h;
	const minSize = Math.max(1, Math.round(o.minSize));
	const maxBins = Math.max(2, Math.round(o.bins));
	const target = Math.max(0, Math.round(o.superpixels));
	const channels = buildChannels(src, w, h, o);

	const labels = new Int32Array(n); // all pixels start in segment 0
	// Scratch, indexed by pixel; `stamp` marks membership of the segment being split.
	const stamp = new Int32Array(n);
	const cls = new Uint8Array(n); // 0 none, 2 low-big, 3 small, 4 high-big, 6 flooded
	const comp = new Int32Array(n); // component index (low/high pass)
	const queue = new Int32Array(n);
	let curStamp = 0;

	const all = new Int32Array(n);
	for (let i = 0; i < n; i++) all[i] = i;
	const heap = new SegmentHeap();
	let nextLabel = 1;
	const root = makeSegment(channels, all, 0, minSize);
	if (isSplittable(root, minSize)) heap.push(root);

	const reinsertWithoutChannel = (s: Segment) => {
		s.crit[s.splitCh] = -1;
		s.splitCrit = -1;
		s.splitCh = -1;
		for (let c = 0; c < s.crit.length; c++) {
			if (s.crit[c] > s.splitCrit) {
				s.splitCrit = s.crit[c];
				s.splitCh = c;
			}
		}
		if (isSplittable(s, minSize)) heap.push(s);
	};

	while (heap.size > 0 && (target === 0 || nextLabel < target)) {
		const seg = heap.pop();
		const px = seg.pixels;
		const ch = channels[seg.splitCh];
		const t = channelThreshold(ch, px, seg.cmin[seg.splitCh], seg.cmax[seg.splitCh], maxBins);

		curStamp++;
		for (let k = 0; k < px.length; k++) {
			stamp[px[k]] = curStamp;
			comp[px[k]] = -1;
		}

		// 4-connected components of each side, in raster order of first pixel.
		// px is kept in raster order, so iterating it gives that order.
		const seeds: number[] = [];
		let bigLow = false;
		let bigHigh = false;
		let compId = 0;
		for (let k = 0; k < px.length; k++) {
			const s = px[k];
			if (comp[s] !== -1) continue;
			const high = ch[s] > t;
			let qh = 0;
			let qt = 0;
			queue[qt++] = s;
			comp[s] = compId;
			while (qh < qt) {
				const p = queue[qh++];
				const x = p % w;
				for (let d = 0; d < 4; d++) {
					const q = d === 0 ? (x > 0 ? p - 1 : -1) : d === 1 ? (x < w - 1 ? p + 1 : -1) : d === 2 ? p - w : p + w < n ? p + w : -1;
					if (q < 0 || stamp[q] !== curStamp || comp[q] !== -1) continue;
					if (ch[q] > t !== high) continue;
					comp[q] = compId;
					queue[qt++] = q;
				}
			}
			const big = qt >= minSize;
			const v = big ? (high ? 4 : 2) : 3;
			for (let i = 0; i < qt; i++) cls[queue[i]] = v;
			if (big) {
				seeds.push(s);
				if (high) bigHigh = true;
				else bigLow = true;
			}
			compId++;
		}

		if (!bigLow || !bigHigh) {
			for (let k = 0; k < px.length; k++) cls[px[k]] = 0;
			reinsertWithoutChannel(seg);
			continue;
		}

		// Reference order: low seeds first, then high seeds (each in raster order).
		const ordered = seeds.filter((s) => cls[s] === 2).concat(seeds.filter((s) => cls[s] === 4));

		let first = true;
		for (const s of ordered) {
			const sv = cls[s];
			if (sv !== 2 && sv !== 4) continue; // already flooded by an earlier seed
			// Fixed-range flood (±1 of the seed's class): low takes 2,3; high takes 3,4.
			let qh = 0;
			let qt = 0;
			queue[qt++] = s;
			cls[s] = 6;
			while (qh < qt) {
				const p = queue[qh++];
				const x = p % w;
				for (let d = 0; d < 4; d++) {
					const q = d === 0 ? (x > 0 ? p - 1 : -1) : d === 1 ? (x < w - 1 ? p + 1 : -1) : d === 2 ? p - w : p + w < n ? p + w : -1;
					if (q < 0 || stamp[q] !== curStamp) continue;
					const c = cls[q];
					if (c === 0 || c === 6 || c < sv - 1 || c > sv + 1) continue;
					cls[q] = 6;
					queue[qt++] = q;
				}
			}
			const childPx = queue.slice(0, qt).sort();
			for (let i = 0; i < qt; i++) cls[childPx[i]] = 0; // claimed
			const id = first ? seg.id : nextLabel++;
			if (!first) for (let i = 0; i < qt; i++) labels[childPx[i]] = id;
			const child = makeSegment(channels, childPx, id, minSize);
			if (isSplittable(child, minSize)) heap.push(child);
			first = false;
		}
		for (let k = 0; k < px.length; k++) cls[px[k]] = 0; // unreached small parts keep the parent id
	}
	return labels;
}

export function hhts(src: Uint8ClampedArray, w: number, h: number, o: HhtsOptions): Uint8ClampedArray {
	return renderLabels(src, w, h, hhtsLabels(src, w, h, o), o.output, o.boundaryColor);
}
