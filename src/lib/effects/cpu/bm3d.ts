// Layer: effects/cpu. BM3D denoising — Dabov, Foi, Katkovnik, Egiazarian,
// "Image denoising by sparse 3-D transform-domain collaborative filtering",
// IEEE TIP 16(8), 2007 (colour variant: CBM3D, ICIP 2007).
//
// Colour: RGB → orthonormal opponent space (Y, U, V); an orthonormal
// transform keeps i.i.d. noise σ unchanged in every channel. Block matching
// runs on Y only and the groups are shared by all three channels.
//
// Step 1 (basic estimate): for reference blocks on a grid (step Np), find up
//   to N most similar 8×8 blocks within a search window (mean squared
//   difference < τ_match), stack them (size rounded down to a power of 2),
//   3-D transform = orthonormal 2-D DCT per block + 1-D Haar across the stack,
//   hard-threshold at λ = 2.7 σ (DC kept), invert, and aggregate every block
//   with weight 1 / (σ² · #non-zero) times a 2-D Kaiser window (β = 2).
// Step 2 (final estimate): match again on the basic estimate (τ = 400),
//   transform the noisy AND basic groups, apply the empirical Wiener
//   shrinkage W = B² / (B² + σ²) to the noisy spectrum, invert, aggregate
//   with weight 1 / (σ² · ‖W‖²).
//
// Speed: the 8-point DCT uses the even/odd decomposition (32 instead of
// 64 multiplies), block matching stops a candidate early once it can no
// longer enter the current best-N list.

export interface Bm3dOptions {
	/** Noise standard deviation in 0..255 units. */
	sigma: number;
	/** 0 fast, 1 normal, 2 high (reference-like). */
	quality: number;
	/** 1 = run the Wiener (second) step. */
	wiener: number;
}

export const B = 8; // block size
const BB = B * B;

export interface Preset {
	step: number;
	radius: number;
	n1: number;
	n2: number;
}
export const PRESETS: Preset[] = [
	{ step: 6, radius: 7, n1: 8, n2: 8 },
	{ step: 4, radius: 10, n1: 16, n2: 16 },
	{ step: 3, radius: 16, n1: 16, n2: 32 }
];

/**
 * Rows of context a strip needs on each side when the image is processed in
 * parallel strips: search radius + two blocks (reference grid + Wiener step).
 */
export function bm3dOverlap(quality: number): number {
	const p = PRESETS[Math.max(0, Math.min(2, Math.round(quality)))];
	return p.radius + 2 * B + p.step;
}

// ------------------------------------------------------------- transforms

const CE = new Float64Array(16); // even rows: C[2m][n], m,n < 4
const CO = new Float64Array(16); // odd rows:  C[2m+1][n]
for (let m = 0; m < 4; m++) {
	for (let n = 0; n < 4; n++) {
		const ke = 2 * m;
		const ko = 2 * m + 1;
		CE[m * 4 + n] = (ke === 0 ? Math.sqrt(1 / 8) : 0.5) * Math.cos(((2 * n + 1) * ke * Math.PI) / 16);
		CO[m * 4 + n] = 0.5 * Math.cos(((2 * n + 1) * ko * Math.PI) / 16);
	}
}
const s4 = new Float64Array(4);
const d4 = new Float64Array(4);

function dct8(v: Float32Array, off: number, stride: number): void {
	for (let n = 0; n < 4; n++) {
		const a = v[off + n * stride];
		const b = v[off + (7 - n) * stride];
		s4[n] = a + b;
		d4[n] = a - b;
	}
	for (let m = 0; m < 4; m++) {
		const r = m * 4;
		v[off + 2 * m * stride] = CE[r] * s4[0] + CE[r + 1] * s4[1] + CE[r + 2] * s4[2] + CE[r + 3] * s4[3];
		v[off + (2 * m + 1) * stride] = CO[r] * d4[0] + CO[r + 1] * d4[1] + CO[r + 2] * d4[2] + CO[r + 3] * d4[3];
	}
}

function idct8(v: Float32Array, off: number, stride: number): void {
	for (let m = 0; m < 4; m++) {
		s4[m] = v[off + 2 * m * stride];
		d4[m] = v[off + (2 * m + 1) * stride];
	}
	for (let n = 0; n < 4; n++) {
		const e = CE[n] * s4[0] + CE[4 + n] * s4[1] + CE[8 + n] * s4[2] + CE[12 + n] * s4[3];
		const o = CO[n] * d4[0] + CO[4 + n] * d4[1] + CO[8 + n] * d4[2] + CO[12 + n] * d4[3];
		v[off + n * stride] = e + o;
		v[off + (7 - n) * stride] = e - o;
	}
}

function dct2(v: Float32Array, off: number): void {
	for (let r = 0; r < B; r++) dct8(v, off + r * B, 1);
	for (let c = 0; c < B; c++) dct8(v, off + c, B);
}

function idct2(v: Float32Array, off: number): void {
	for (let c = 0; c < B; c++) idct8(v, off + c, B);
	for (let r = 0; r < B; r++) idct8(v, off + r * B, 1);
}

const SQRT1_2 = Math.SQRT1_2;
const htmp = new Float32Array(64);

/** Orthonormal multi-level Haar along the stack (stride 64) for every coefficient. */
function haar(g: Float32Array, count: number, inverse: boolean): void {
	if (count < 2) return;
	for (let c = 0; c < BB; c++) {
		if (!inverse) {
			for (let len = count; len > 1; len >>= 1) {
				const half = len >> 1;
				for (let i = 0; i < half; i++) {
					const a = g[(2 * i) * BB + c];
					const b = g[(2 * i + 1) * BB + c];
					htmp[i] = (a + b) * SQRT1_2;
					htmp[half + i] = (a - b) * SQRT1_2;
				}
				for (let i = 0; i < len; i++) g[i * BB + c] = htmp[i];
			}
		} else {
			for (let len = 2; len <= count; len <<= 1) {
				const half = len >> 1;
				for (let i = 0; i < half; i++) {
					const a = g[i * BB + c];
					const d = g[(half + i) * BB + c];
					htmp[2 * i] = (a + d) * SQRT1_2;
					htmp[2 * i + 1] = (a - d) * SQRT1_2;
				}
				for (let i = 0; i < len; i++) g[i * BB + c] = htmp[i];
			}
		}
	}
}

export function kaiser(beta: number): Float32Array {
	const i0 = (x: number) => {
		let sum = 1;
		let term = 1;
		for (let k = 1; k < 30; k++) {
			term *= (x / (2 * k)) * (x / (2 * k));
			sum += term;
		}
		return sum;
	};
	const k1 = new Float64Array(B);
	for (let i = 0; i < B; i++) {
		const t = (2 * i) / (B - 1) - 1;
		k1[i] = i0(beta * Math.sqrt(1 - t * t)) / i0(beta);
	}
	const k2 = new Float32Array(BB);
	for (let y = 0; y < B; y++) for (let x = 0; x < B; x++) k2[y * B + x] = k1[y] * k1[x];
	return k2;
}

// ------------------------------------------------------------ block matching

function positions(size: number, step: number): number[] {
	const out: number[] = [];
	for (let p = 0; p <= size - B; p += step) out.push(p);
	if (out[out.length - 1] !== size - B) out.push(size - B);
	return out;
}

/**
 * Fills `px`/`py` with the best matches (reference first) and returns the
 * group size rounded down to a power of two.
 */
function match(
	img: Float32Array,
	w: number,
	h: number,
	rx: number,
	ry: number,
	radius: number,
	maxN: number,
	tau: number,
	px: Int32Array,
	py: Int32Array,
	pd: Float64Array
): number {
	const limit = tau * BB;
	let count = 1;
	px[0] = rx;
	py[0] = ry;
	pd[0] = -1; // the reference always stays first
	const x0 = Math.max(0, rx - radius);
	const x1 = Math.min(w - B, rx + radius);
	const y0 = Math.max(0, ry - radius);
	const y1 = Math.min(h - B, ry + radius);
	const ref = ry * w + rx;
	for (let y = y0; y <= y1; y++) {
		for (let x = x0; x <= x1; x++) {
			if (x === rx && y === ry) continue;
			const worst = count === maxN ? pd[count - 1] : Infinity;
			const cut = worst < limit ? worst : limit;
			let d = 0;
			const cand = y * w + x;
			for (let r = 0; r < B && d < cut; r++) {
				const a = ref + r * w;
				const b = cand + r * w;
				for (let c = 0; c < B; c++) {
					const t = img[a + c] - img[b + c];
					d += t * t;
				}
			}
			if (d >= cut) continue;
			// Insert sorted (index 0 is the reference).
			let i = count < maxN ? count++ : count - 1;
			while (i > 1 && pd[i - 1] > d) {
				px[i] = px[i - 1];
				py[i] = py[i - 1];
				pd[i] = pd[i - 1];
				i--;
			}
			px[i] = x;
			py[i] = y;
			pd[i] = d;
		}
	}
	let p2 = 1;
	while (p2 * 2 <= count) p2 *= 2;
	return p2;
}

function load(plane: Float32Array, w: number, x: number, y: number, g: Float32Array, k: number): void {
	const o = k * BB;
	for (let r = 0; r < B; r++) {
		const s = (y + r) * w + x;
		for (let c = 0; c < B; c++) g[o + r * B + c] = plane[s + c];
	}
}

// --------------------------------------------------------------------- steps

function step(
	noisy: Float32Array[],
	basic: Float32Array[] | null,
	w: number,
	h: number,
	sigma: number,
	p: Preset
): Float32Array[] {
	const n = w * h;
	const wiener = basic !== null;
	const maxN = wiener ? p.n2 : p.n1;
	const tau = wiener ? 400 : sigma <= 40 ? 2500 : 5000;
	const lambda = 2.7 * sigma;
	const s2 = sigma * sigma;
	const win = kaiser(2);
	const guide = wiener ? basic![0] : noisy[0];
	const num = [new Float32Array(n), new Float32Array(n), new Float32Array(n)];
	const den = [new Float32Array(n), new Float32Array(n), new Float32Array(n)];
	const px = new Int32Array(maxN);
	const py = new Int32Array(maxN);
	const pd = new Float64Array(maxN);
	const g = new Float32Array(maxN * BB);
	const gb = new Float32Array(maxN * BB);
	const xs = positions(w, p.step);
	const ys = positions(h, p.step);

	for (const ry of ys) {
		for (const rx of xs) {
			const count = match(guide, w, h, rx, ry, p.radius, maxN, tau, px, py, pd);
			for (let ch = 0; ch < 3; ch++) {
				for (let k = 0; k < count; k++) {
					load(noisy[ch], w, px[k], py[k], g, k);
					dct2(g, k * BB);
				}
				haar(g, count, false);
				let weight: number;
				if (!wiener) {
					let nz = 0;
					const total = count * BB;
					for (let i = 1; i < total; i++) {
						if (Math.abs(g[i]) <= lambda) g[i] = 0;
						else nz++;
					}
					nz++; // DC
					weight = 1 / (s2 * nz);
				} else {
					for (let k = 0; k < count; k++) {
						load(basic![ch], w, px[k], py[k], gb, k);
						dct2(gb, k * BB);
					}
					haar(gb, count, false);
					let wsum = 0;
					const total = count * BB;
					for (let i = 0; i < total; i++) {
						const b2 = gb[i] * gb[i];
						const wc = b2 / (b2 + s2);
						g[i] *= wc;
						wsum += wc * wc;
					}
					weight = 1 / (s2 * Math.max(wsum, 1e-6));
				}
				haar(g, count, true);
				const nu = num[ch];
				const de = den[ch];
				for (let k = 0; k < count; k++) {
					const o = k * BB;
					idct2(g, o);
					for (let r = 0; r < B; r++) {
						const s = (py[k] + r) * w + px[k];
						for (let c = 0; c < B; c++) {
							const kw = weight * win[r * B + c];
							nu[s + c] += kw * g[o + r * B + c];
							de[s + c] += kw;
						}
					}
				}
			}
		}
	}
	const out: Float32Array[] = [];
	for (let ch = 0; ch < 3; ch++) {
		const o = new Float32Array(n);
		const nu = num[ch];
		const de = den[ch];
		const fallback = noisy[ch];
		for (let i = 0; i < n; i++) o[i] = de[i] > 0 ? nu[i] / de[i] : fallback[i];
		out.push(o);
	}
	return out;
}

// ------------------------------------------------------------------ entry

const K3 = 1 / Math.sqrt(3);
const K2 = 1 / Math.sqrt(2);
const K6 = 1 / Math.sqrt(6);

export function bm3d(src: Uint8ClampedArray, w: number, h: number, o: Bm3dOptions): Uint8ClampedArray {
	const n = w * h;
	const sigma = Math.max(0, o.sigma);
	if (w < B || h < B || sigma < 0.5) return src.slice();
	const preset = PRESETS[Math.max(0, Math.min(2, Math.round(o.quality)))];
	const Y = new Float32Array(n);
	const U = new Float32Array(n);
	const V = new Float32Array(n);
	for (let i = 0; i < n; i++) {
		const r = src[i * 4];
		const g = src[i * 4 + 1];
		const b = src[i * 4 + 2];
		Y[i] = (r + g + b) * K3;
		U[i] = (r - b) * K2;
		V[i] = (r - 2 * g + b) * K6;
	}
	const noisy = [Y, U, V];
	let est = step(noisy, null, w, h, sigma, preset);
	if (o.wiener !== 0) est = step(noisy, est, w, h, sigma, preset);
	const out = new Uint8ClampedArray(src.length);
	const [y, u, v] = est;
	for (let i = 0; i < n; i++) {
		out[i * 4] = y[i] * K3 + u[i] * K2 + v[i] * K6;
		out[i * 4 + 1] = y[i] * K3 - 2 * v[i] * K6;
		out[i * 4 + 2] = y[i] * K3 - u[i] * K2 + v[i] * K6;
		out[i * 4 + 3] = src[i * 4 + 3];
	}
	return out;
}
