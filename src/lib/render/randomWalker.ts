// Layer: render (pure CPU, no Pixi). Random Walker segmentation (Leo Grady,
// "Random Walks for Image Segmentation", IEEE TPAMI 2006) on a small window.
//
// The window is a 4-connected pixel grid. Two kinds of seeds are fixed: label
// 1 (e.g. "erase") and label 0 ("keep"). For every other pixel the result is
// the probability that a random walker starting there reaches a 1-seed before
// a 0-seed, where each step prefers similar neighbours: the edge weight is
// w = exp(-β · |ΔLab|²). Walkers rarely cross a colour edge, so the
// probabilities jump at edges and stay flat inside regions — and in between
// (anti-aliasing, hair, fur) they come out fractional, a natural soft matte.
//
// Mathematically that is the combinatorial Dirichlet problem L_U x = −B x_S
// (L = graph Laplacian of the unknown pixels). Solved with a Jacobi-
// preconditioned conjugate gradient. A tiny pull λ towards a prior keeps the
// system positive definite even for unknown pixels that touch no seed.

/** Seed label: 1 / 0 fixed, -1 unknown. */
export const UNKNOWN = -1;

export interface RandomWalkerOptions {
	/** Edge sensitivity: w = exp(−β·(ΔLab/100)²). Default 150. */
	beta?: number;
	/** Pull towards `prior` (regularisation). Default 1e-5. */
	lambda?: number;
	/** CG iteration cap. Default 400. */
	maxIterations?: number;
	/** Relative residual to stop at. Default 1e-4. */
	tolerance?: number;
}

/**
 * Probability (0..1) per pixel of the window of belonging to label 1.
 * `lab`: 3 floats per pixel (CIE Lab). `label`: 1 / 0 seeds, -1 unknown.
 * `prior`: used for unknown pixels as the start value and the weak pull.
 * Seeds are returned as their label.
 */
export function randomWalker(
	lab: Float32Array,
	w: number,
	h: number,
	label: Int8Array,
	prior: Float32Array,
	opts: RandomWalkerOptions = {}
): Float32Array {
	const n = w * h;
	const out = new Float32Array(n);
	const lambda = opts.lambda ?? 1e-5;
	const maxIt = opts.maxIterations ?? 400;
	const tol = opts.tolerance ?? 1e-4;

	// Unknowns get dense indices.
	const idx = new Int32Array(n).fill(-1);
	let m = 0;
	for (let i = 0; i < n; i++) {
		if (label[i] === UNKNOWN) idx[i] = m++;
		else out[i] = label[i];
	}
	if (m === 0) return out;

	// Edge weights to the right / down neighbour: w = exp(−β·(ΔLab/100)²), the
	// scale Grady uses for intensities in 0..1. With β = 150: ΔE 3 (noise)
	// → 0.87, ΔE 10 → 0.22, ΔE 20 → 0.0025 — walkers cross noise freely and
	// real edges hardly ever.
	const wR = new Float32Array(n);
	const wD = new Float32Array(n);
	const beta = (opts.beta ?? 150) / 10000;
	for (let y = 0; y < h; y++) {
		for (let x = 0; x < w; x++) {
			const i = y * w + x;
			const o = i * 3;
			if (x < w - 1) {
				const p = o + 3;
				const d = (lab[o] - lab[p]) ** 2 + (lab[o + 1] - lab[p + 1]) ** 2 + (lab[o + 2] - lab[p + 2]) ** 2;
				wR[i] = Math.exp(-beta * d) + 1e-8;
			}
			if (y < h - 1) {
				const p = o + w * 3;
				const d = (lab[o] - lab[p]) ** 2 + (lab[o + 1] - lab[p + 1]) ** 2 + (lab[o + 2] - lab[p + 2]) ** 2;
				wD[i] = Math.exp(-beta * d) + 1e-8;
			}
		}
	}

	// System A x = b over the unknowns: A = D − W_UU + λI, b = W_US x_S + λ prior.
	const pix = new Int32Array(m);
	const diag = new Float64Array(m);
	const b = new Float64Array(m);
	const x = new Float64Array(m);
	for (let i = 0; i < n; i++) {
		const k = idx[i];
		if (k < 0) continue;
		pix[k] = i;
		const px = i % w;
		let d = lambda;
		let rhs = lambda * prior[i];
		const add = (j: number, wt: number) => {
			d += wt;
			if (idx[j] < 0) rhs += wt * label[j];
		};
		if (px > 0) add(i - 1, wR[i - 1]);
		if (px < w - 1) add(i + 1, wR[i]);
		if (i >= w) add(i - w, wD[i - w]);
		if (i < n - w) add(i + w, wD[i]);
		diag[k] = d;
		b[k] = rhs;
		x[k] = prior[i];
	}

	const apply = (v: Float64Array, res: Float64Array) => {
		for (let k = 0; k < m; k++) {
			const i = pix[k];
			const px = i % w;
			let s = diag[k] * v[k];
			let j: number;
			if (px > 0 && (j = idx[i - 1]) >= 0) s -= wR[i - 1] * v[j];
			if (px < w - 1 && (j = idx[i + 1]) >= 0) s -= wR[i] * v[j];
			if (i >= w && (j = idx[i - w]) >= 0) s -= wD[i - w] * v[j];
			if (i < n - w && (j = idx[i + w]) >= 0) s -= wD[i] * v[j];
			res[k] = s;
		}
	};

	// Jacobi-preconditioned conjugate gradient.
	const r = new Float64Array(m);
	const z = new Float64Array(m);
	const p = new Float64Array(m);
	const q = new Float64Array(m);
	apply(x, q);
	let bNorm = 0;
	for (let k = 0; k < m; k++) {
		r[k] = b[k] - q[k];
		z[k] = r[k] / diag[k];
		p[k] = z[k];
		bNorm += b[k] * b[k];
	}
	bNorm = Math.sqrt(bNorm) || 1;
	let rz = 0;
	for (let k = 0; k < m; k++) rz += r[k] * z[k];
	for (let it = 0; it < maxIt; it++) {
		apply(p, q);
		let pq = 0;
		for (let k = 0; k < m; k++) pq += p[k] * q[k];
		if (pq <= 0) break;
		const alpha = rz / pq;
		let rr = 0;
		for (let k = 0; k < m; k++) {
			x[k] += alpha * p[k];
			r[k] -= alpha * q[k];
			rr += r[k] * r[k];
		}
		if (Math.sqrt(rr) / bNorm < tol) break;
		let rzNew = 0;
		for (let k = 0; k < m; k++) {
			z[k] = r[k] / diag[k];
			rzNew += r[k] * z[k];
		}
		const beta2 = rzNew / rz;
		rz = rzNew;
		for (let k = 0; k < m; k++) p[k] = z[k] + beta2 * p[k];
	}

	for (let k = 0; k < m; k++) out[pix[k]] = x[k] < 0 ? 0 : x[k] > 1 ? 1 : x[k];
	return out;
}
