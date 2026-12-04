// Layer: effects/cpu. Noise-robust Fuzzy C-Means segmentation with a Markov
// random-field label prior.
//
// Background: Ru Xu, "Fuzzy C-means Clustering Image Segmentation Algorithm
// Based on Hidden Markov Model" (Mobile Networks and Applications, 2022)
// segments black-and-white images corrupted by Gaussian noise with FCM whose
// memberships are regularised by a Markov model of the neighbourhood. This is
// a practical, fast realisation of that idea in two well-known stages:
//
// 1. EnFCM (Szilágyi et al., 2003): each pixel is blended with the mean of its
//    8 neighbours, ξ = (x + α·x̄) / (1 + α) — the α-weighted local term that
//    makes FCM robust to noise — and standard FCM then runs on the 256-bin
//    HISTOGRAM of ξ, so it costs O(256·C) per iteration whatever the image
//    size:
//        u_il = 1 / Σ_j (|l − v_i| / |l − v_j|)^(2/(m−1))
//        v_i  = Σ_l h_l u_il^m l / Σ_l h_l u_il^m
// 2. Markov random field (Potts prior) on the hard labels, solved with ICM
//    (iterated conditional modes): every pixel takes the label minimising
//        −ln u_i(ξ_p) + β · #{8-neighbours with a different label}
//    which removes isolated mislabelled pixels the way the paper's Markov
//    model does, while keeping real boundaries.
//
// Clusters are ordered dark → bright, so with 2 clusters and "Even steps"
// output the result is a clean black-and-white segmentation.

export interface FuzzyCMeansOptions {
	/** Number of clusters C (2..8). */
	clusters: number;
	/** Fuzziness exponent m (> 1). */
	fuzziness: number;
	/** Neighbourhood weight 0..100 → α 0..4 (noise suppression). */
	noise: number;
	/** Markov smoothing 0..100 → β 0..3. */
	smoothing: number;
	/** 0 even steps (black → white), 1 cluster brightness, 2 mean colour */
	output: number;
}

const EPS = 1e-9;

export interface FcmResult {
	labels: Uint8Array;
	centers: number[];
	/** Pixels with alpha 0 are not segmented. */
	valid: Uint8Array;
}

export function fuzzyCMeansLabels(src: Uint8ClampedArray, w: number, h: number, o: FuzzyCMeansOptions): FcmResult {
	const n = w * h;
	const C = Math.min(8, Math.max(2, Math.round(o.clusters)));
	const m = Math.max(1.05, o.fuzziness);
	const alpha = (Math.max(0, o.noise) / 100) * 4;
	const beta = (Math.max(0, o.smoothing) / 100) * 3;

	const luma = new Float32Array(n);
	const valid = new Uint8Array(n);
	for (let i = 0; i < n; i++) {
		valid[i] = src[i * 4 + 3] > 0 ? 1 : 0;
		luma[i] = 0.299 * src[i * 4] + 0.587 * src[i * 4 + 1] + 0.114 * src[i * 4 + 2];
	}

	// ξ: pixel blended with its neighbourhood mean (EnFCM), quantised.
	const xi = new Uint8Array(n);
	const hist = new Float64Array(256);
	let total = 0;
	for (let y = 0; y < h; y++) {
		for (let x = 0; x < w; x++) {
			const p = y * w + x;
			if (!valid[p]) continue;
			let s = 0;
			let c = 0;
			for (let dy = -1; dy <= 1; dy++) {
				const yy = y + dy;
				if (yy < 0 || yy >= h) continue;
				for (let dx = -1; dx <= 1; dx++) {
					if (dx === 0 && dy === 0) continue;
					const xx = x + dx;
					if (xx < 0 || xx >= w) continue;
					const q = yy * w + xx;
					if (!valid[q]) continue;
					s += luma[q];
					c++;
				}
			}
			const mean = c ? s / c : luma[p];
			const v = Math.round((luma[p] + alpha * mean) / (1 + alpha));
			xi[p] = v < 0 ? 0 : v > 255 ? 255 : v;
			hist[xi[p]]++;
			total++;
		}
	}
	const labels = new Uint8Array(n);
	if (total === 0) return { labels, centers: [], valid };

	// Initial centres at evenly spaced quantiles of the histogram.
	const centers = new Float64Array(C);
	{
		let acc = 0;
		let ci = 0;
		for (let l = 0; l < 256 && ci < C; l++) {
			acc += hist[l];
			while (ci < C && acc >= ((ci + 0.5) / C) * total) centers[ci++] = l;
		}
		for (; ci < C; ci++) centers[ci] = 255;
		// Separate coincident centres (flat images).
		for (let i = 1; i < C; i++) if (centers[i] <= centers[i - 1]) centers[i] = centers[i - 1] + 1e-3;
	}

	// FCM on the histogram.
	const u = new Float64Array(C * 256);
	const exp = 2 / (m - 1);
	const memberships = () => {
		for (let l = 0; l < 256; l++) {
			let zero = -1;
			for (let i = 0; i < C; i++) if (Math.abs(l - centers[i]) < EPS) zero = i;
			if (zero >= 0) {
				for (let i = 0; i < C; i++) u[i * 256 + l] = i === zero ? 1 : 0;
				continue;
			}
			for (let i = 0; i < C; i++) {
				const di = Math.abs(l - centers[i]);
				let s = 0;
				for (let j = 0; j < C; j++) s += Math.pow(di / Math.abs(l - centers[j]), exp);
				u[i * 256 + l] = 1 / s;
			}
		}
	};
	for (let iter = 0; iter < 300; iter++) {
		memberships();
		let change = 0;
		for (let i = 0; i < C; i++) {
			let num = 0;
			let den = 0;
			for (let l = 0; l < 256; l++) {
				if (!hist[l]) continue;
				const um = Math.pow(u[i * 256 + l], m) * hist[l];
				num += um * l;
				den += um;
			}
			if (den > 0) {
				const v = num / den;
				change = Math.max(change, Math.abs(v - centers[i]));
				centers[i] = v;
			}
		}
		if (change < 1e-4) break;
	}
	// Order clusters dark → bright, then final memberships.
	const sorted = Array.from(centers).sort((a, b) => a - b);
	for (let i = 0; i < C; i++) centers[i] = sorted[i];
	memberships();

	// Data term per cluster and grey level: −ln u.
	const cost = new Float32Array(C * 256);
	for (let i = 0; i < C * 256; i++) cost[i] = -Math.log(u[i] + 1e-4);

	// Initial hard labels: maximum membership.
	for (let p = 0; p < n; p++) {
		if (!valid[p]) continue;
		const l = xi[p];
		let best = 0;
		for (let i = 1; i < C; i++) if (u[i * 256 + l] > u[best * 256 + l]) best = i;
		labels[p] = best;
	}

	// Markov random field (Potts prior), ICM sweeps.
	if (beta > 0) {
		const cnt = new Float32Array(C);
		for (let sweep = 0; sweep < 8; sweep++) {
			let changed = 0;
			for (let y = 0; y < h; y++) {
				for (let x = 0; x < w; x++) {
					const p = y * w + x;
					if (!valid[p]) continue;
					cnt.fill(0);
					let nb = 0;
					for (let dy = -1; dy <= 1; dy++) {
						const yy = y + dy;
						if (yy < 0 || yy >= h) continue;
						for (let dx = -1; dx <= 1; dx++) {
							if (dx === 0 && dy === 0) continue;
							const xx = x + dx;
							if (xx < 0 || xx >= w) continue;
							const q = yy * w + xx;
							if (!valid[q]) continue;
							cnt[labels[q]]++;
							nb++;
						}
					}
					const l = xi[p];
					let best = labels[p];
					let bestCost = cost[best * 256 + l] + beta * (nb - cnt[best]);
					for (let i = 0; i < C; i++) {
						const c = cost[i * 256 + l] + beta * (nb - cnt[i]);
						if (c < bestCost - 1e-6) {
							bestCost = c;
							best = i;
						}
					}
					if (best !== labels[p]) {
						labels[p] = best;
						changed++;
					}
				}
			}
			if (changed === 0) break;
		}
	}
	return { labels, centers: Array.from(centers), valid };
}

export function fuzzyCMeans(
	src: Uint8ClampedArray,
	w: number,
	h: number,
	o: FuzzyCMeansOptions
): Uint8ClampedArray {
	const n = w * h;
	const out = new Uint8ClampedArray(src.length);
	const { labels, centers, valid } = fuzzyCMeansLabels(src, w, h, o);
	const C = centers.length;
	if (!C) return out;
	const mode = Math.round(o.output);

	const palette: number[][] = [];
	if (mode === 2) {
		const sum = Array.from({ length: C }, () => [0, 0, 0, 0]);
		for (let p = 0; p < n; p++) {
			if (!valid[p]) continue;
			const a = src[p * 4 + 3];
			const s = sum[labels[p]];
			s[0] += src[p * 4] * a;
			s[1] += src[p * 4 + 1] * a;
			s[2] += src[p * 4 + 2] * a;
			s[3] += a;
		}
		for (const s of sum) palette.push(s[3] > 0 ? [s[0] / s[3], s[1] / s[3], s[2] / s[3]] : [0, 0, 0]);
	} else {
		for (let i = 0; i < C; i++) {
			const g = mode === 1 ? centers[i] : (i / (C - 1)) * 255;
			palette.push([g, g, g]);
		}
	}

	for (let p = 0; p < n; p++) {
		if (!valid[p]) continue;
		const c = palette[labels[p]];
		out[p * 4] = c[0];
		out[p * 4 + 1] = c[1];
		out[p * 4 + 2] = c[2];
		out[p * 4 + 3] = src[p * 4 + 3];
	}
	return out;
}
