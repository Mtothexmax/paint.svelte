// Layer: core (framework-free). Exact Euclidean distance transform
// (Felzenszwalb & Huttenlocher, linear time). Used by Update Selection
// (grow / shrink) and Content-Aware Fill's inner feather.

const INF = 1e20;

/**
 * 1-D squared Euclidean distance transform (Felzenszwalb & Huttenlocher) of
 * `f` (0 at feature cells, INF elsewhere), written to `d`.
 */
function edt1d(f: Float64Array, n: number, d: Float64Array, v: Int32Array, z: Float64Array): void {
	let k = 0;
	v[0] = 0;
	z[0] = -INF;
	z[1] = INF;
	for (let q = 1; q < n; q++) {
		let s = (f[q] + q * q - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
		while (s <= z[k]) {
			k--;
			s = (f[q] + q * q - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
		}
		k++;
		v[k] = q;
		z[k] = s;
		z[k + 1] = INF;
	}
	k = 0;
	for (let q = 0; q < n; q++) {
		while (z[k + 1] < q) k++;
		const dq = q - v[k];
		d[q] = dq * dq + f[v[k]];
	}
}

/** Squared distance of every cell of a w×h grid to the nearest cell where
 * `isFeature` is true. */
export function edt2d(w: number, h: number, isFeature: (i: number) => boolean): Float32Array {
	const out = new Float32Array(w * h);
	const n = Math.max(w, h);
	const f = new Float64Array(n);
	const d = new Float64Array(n);
	const v = new Int32Array(n);
	const z = new Float64Array(n + 1);
	// columns
	for (let x = 0; x < w; x++) {
		for (let y = 0; y < h; y++) f[y] = isFeature(y * w + x) ? 0 : INF;
		edt1d(f, h, d, v, z);
		for (let y = 0; y < h; y++) out[y * w + x] = d[y];
	}
	// rows
	for (let y = 0; y < h; y++) {
		const row = y * w;
		for (let x = 0; x < w; x++) f[x] = out[row + x];
		edt1d(f, w, d, v, z);
		for (let x = 0; x < w; x++) out[row + x] = d[x];
	}
	return out;
}
