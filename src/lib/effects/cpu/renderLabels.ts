// Layer: effects/cpu. Shared output rendering for label-map segmentations
// (Felzenszwalb, HHTS, edge-extension merging). Labels must lie in [0, n).
//
// Modes: 0 mean colour, 1 random colours, 2 mean colour + outlines,
//        3 outlines on the original image. Alpha is passed through
//        (outline pixels become opaque).

export function hashColor(id: number): [number, number, number] {
	let x = (id + 0x9e3779b9) | 0;
	x = Math.imul(x ^ (x >>> 16), 0x85ebca6b);
	x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35);
	x ^= x >>> 16;
	// Keep colours reasonably bright and distinct.
	return [64 + (x & 0xbf), 64 + ((x >>> 8) & 0xbf), 64 + ((x >>> 16) & 0xbf)];
}

export function renderLabels(
	src: Uint8ClampedArray,
	w: number,
	h: number,
	labels: Int32Array,
	output: number,
	boundaryColor: number
): Uint8ClampedArray {
	const n = w * h;
	const out = new Uint8ClampedArray(src.length);
	const mode = Math.round(output);

	if (mode === 1) {
		const cache = new Map<number, [number, number, number]>();
		for (let i = 0; i < n; i++) {
			const id = labels[i];
			let c = cache.get(id);
			if (!c) {
				c = hashColor(id);
				cache.set(id, c);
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
		// Alpha-weighted mean colour per label (straight colours).
		const sr = new Float64Array(n);
		const sg = new Float64Array(n);
		const sb = new Float64Array(n);
		const sa = new Float64Array(n);
		for (let i = 0; i < n; i++) {
			const id = labels[i];
			const a = src[i * 4 + 3];
			sr[id] += src[i * 4] * a;
			sg[id] += src[i * 4 + 1] * a;
			sb[id] += src[i * 4 + 2] * a;
			sa[id] += a;
		}
		for (let i = 0; i < n; i++) {
			const id = labels[i];
			const a = sa[id];
			if (a > 0) {
				out[i * 4] = sr[id] / a;
				out[i * 4 + 1] = sg[id] / a;
				out[i * 4 + 2] = sb[id] / a;
			}
			out[i * 4 + 3] = src[i * 4 + 3];
		}
	}

	if (mode === 2 || mode === 3) {
		const br = (boundaryColor >> 16) & 255;
		const bg = (boundaryColor >> 8) & 255;
		const bb = boundaryColor & 255;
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
