// Layer: effects/cpu. Content-Aware Fill — exemplar-based inpainting of the
// selection from the rest of the image.
//
// Method: multi-scale PatchMatch completion (Wexler, Shechtman, Irani,
// "Space-Time Completion of Video", PAMI 2007; Barnes et al., "PatchMatch",
// SIGGRAPH 2009) — the approach behind Photoshop's Content-Aware Fill:
//
//   * hole = selected pixels (any mask alpha > 0), optionally grown by a few
//     pixels so remnants of the removed object at the selection edge are not
//     used as source material;
//   * image + hole are downsampled into a pyramid (a coarse pixel is hole if
//     ANY of its children is; known coarse pixels average only known
//     children, so the removed content never leaks into the estimate);
//   * coarsest level: the hole is pre-filled from the border inwards (onion
//     peel), then a random nearest-neighbour field (NNF) is improved;
//   * every level runs EM iterations:
//       E: PatchMatch — for every patch overlapping the hole find the most
//          similar patch lying COMPLETELY outside the hole (propagation from
//          left/top or right/bottom neighbours + exponentially shrinking
//          random search), SSD over RGBA;
//       M: voting — each hole pixel becomes the similarity-weighted average
//          of the pixels all overlapping matched patches put there;
//   * the NNF is upsampled to the next level (offsets doubled), which gives
//     the finer level a structurally coherent start.
// Only hole pixels change; the app blends the result through the selection
// mask, so soft selection edges blend smoothly.

import { m } from '../../i18n';

export interface ContentAwareOptions {
	/** Patch size in pixels (odd; 7 is the classic choice). */
	patchSize: number;
	/** Grow the hole by this many pixels before filling. */
	expand: number;
	/** 0 = sample from the whole image; > 0 = only within this many pixels of
	 * the selection's bounding box. */
	sampleRadius: number;
	/** Random seed (same seed → same result). */
	seed: number;
}

export interface Level {
	w: number;
	h: number;
	img: Float32Array; // RGBA, 0..255
	hole: Uint8Array; // 1 = unknown
}

export function rng(seed: number) {
	let s = (seed | 0) || 0x9e3779b9;
	return () => {
		s ^= s << 13;
		s ^= s >>> 17;
		s ^= s << 5;
		return (s >>> 0) / 4294967296;
	};
}

/** Square (Chebyshev) dilation by r, separable. */
function dilate(src: Uint8Array, w: number, h: number, r: number): Uint8Array {
	if (r <= 0) return src.slice();
	const tmp = new Uint8Array(w * h);
	const out = new Uint8Array(w * h);
	for (let y = 0; y < h; y++) {
		const row = y * w;
		let last = -1e9; // last x with src set
		for (let x = 0; x < w; x++) {
			if (src[row + x]) last = x;
			if (x - last <= r) tmp[row + x] = 1;
		}
		last = 1e9;
		for (let x = w - 1; x >= 0; x--) {
			if (src[row + x]) last = x;
			if (last - x <= r) tmp[row + x] = 1;
		}
	}
	for (let x = 0; x < w; x++) {
		let last = -1e9;
		for (let y = 0; y < h; y++) {
			if (tmp[y * w + x]) last = y;
			if (y - last <= r) out[y * w + x] = 1;
		}
		last = 1e9;
		for (let y = h - 1; y >= 0; y--) {
			if (tmp[y * w + x]) last = y;
			if (last - y <= r) out[y * w + x] = 1;
		}
	}
	return out;
}

function downsample(l: Level): Level {
	const w = Math.max(1, l.w >> 1);
	const h = Math.max(1, l.h >> 1);
	const img = new Float32Array(w * h * 4);
	const hole = new Uint8Array(w * h);
	for (let y = 0; y < h; y++) {
		for (let x = 0; x < w; x++) {
			let any = 0;
			let cnt = 0;
			let r = 0,
				g = 0,
				b = 0,
				a = 0;
			for (let dy = 0; dy < 2; dy++) {
				for (let dx = 0; dx < 2; dx++) {
					const sx = Math.min(l.w - 1, 2 * x + dx);
					const sy = Math.min(l.h - 1, 2 * y + dy);
					const p = sy * l.w + sx;
					if (l.hole[p]) {
						any = 1;
						continue;
					}
					r += l.img[p * 4];
					g += l.img[p * 4 + 1];
					b += l.img[p * 4 + 2];
					a += l.img[p * 4 + 3];
					cnt++;
				}
			}
			const q = y * w + x;
			hole[q] = any;
			if (cnt) {
				img[q * 4] = r / cnt;
				img[q * 4 + 1] = g / cnt;
				img[q * 4 + 2] = b / cnt;
				img[q * 4 + 3] = a / cnt;
			}
		}
	}
	return { w, h, img, hole };
}

/** Fills the hole from its border inwards with neighbour averages. */
export function onionPeel(l: Level): void {
	const { w, h, img } = l;
	const known = new Uint8Array(w * h);
	let frontier: number[] = [];
	for (let p = 0; p < w * h; p++) known[p] = l.hole[p] ? 0 : 1;
	for (let p = 0; p < w * h; p++) if (!known[p]) frontier.push(p);
	let guard = w + h + 2;
	while (frontier.length && guard-- > 0) {
		const fill: number[] = [];
		const rest: number[] = [];
		for (const p of frontier) {
			const x = p % w;
			const y = (p / w) | 0;
			let cnt = 0;
			let r = 0,
				g = 0,
				b = 0,
				a = 0;
			for (let dy = -1; dy <= 1; dy++) {
				for (let dx = -1; dx <= 1; dx++) {
					const xx = x + dx;
					const yy = y + dy;
					if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
					const q = yy * w + xx;
					if (!known[q]) continue;
					r += img[q * 4];
					g += img[q * 4 + 1];
					b += img[q * 4 + 2];
					a += img[q * 4 + 3];
					cnt++;
				}
			}
			if (cnt) {
				img[p * 4] = r / cnt;
				img[p * 4 + 1] = g / cnt;
				img[p * 4 + 2] = b / cnt;
				img[p * 4 + 3] = a / cnt;
				fill.push(p);
			} else rest.push(p);
		}
		if (!fill.length) break;
		for (const p of fill) known[p] = 1;
		frontier = rest;
	}
}

export interface Field {
	targets: Int32Array; // target patch centres (pixel indices)
	nnx: Int32Array; // per pixel (only targets used)
	nny: Int32Array;
	nnd: Float32Array;
	valid: Uint8Array; // valid source centres
	validList: Int32Array;
}

export function buildField(l: Level, r: number, sampleBox: { x0: number; y0: number; x1: number; y1: number } | null): Field {
	const { w, h } = l;
	const grown = dilate(l.hole, w, h, r); // centres whose patch touches the hole
	const valid = new Uint8Array(w * h);
	const vl: number[] = [];
	const tg: number[] = [];
	for (let y = 0; y < h; y++) {
		for (let x = 0; x < w; x++) {
			const p = y * w + x;
			if (grown[p]) {
				tg.push(p);
				continue;
			}
			if (x < r || y < r || x >= w - r || y >= h - r) continue;
			if (sampleBox && (x < sampleBox.x0 || x > sampleBox.x1 || y < sampleBox.y0 || y > sampleBox.y1)) continue;
			valid[p] = 1;
			vl.push(p);
		}
	}
	return {
		targets: Int32Array.from(tg),
		nnx: new Int32Array(w * h),
		nny: new Int32Array(w * h),
		nnd: new Float32Array(w * h).fill(Infinity),
		valid,
		validList: Int32Array.from(vl)
	};
}

/** SSD between the patch at target (tx,ty) and source (sx,sy); stops early. */
function patchDist(l: Level, r: number, tx: number, ty: number, sx: number, sy: number, cut: number): number {
	const { w, h, img } = l;
	let d = 0;
	for (let dy = -r; dy <= r; dy++) {
		const yy = ty + dy;
		if (yy < 0 || yy >= h) continue;
		const trow = yy * w;
		const srow = (sy + dy) * w;
		for (let dx = -r; dx <= r; dx++) {
			const xx = tx + dx;
			if (xx < 0 || xx >= w) continue;
			const t = (trow + xx) * 4;
			const s = (srow + sx + dx) * 4;
			const a = img[t] - img[s];
			const b = img[t + 1] - img[s + 1];
			const c = img[t + 2] - img[s + 2];
			const e = img[t + 3] - img[s + 3];
			d += a * a + b * b + c * c + e * e;
		}
		if (d >= cut) return d;
	}
	return d;
}

function patchMatch(l: Level, f: Field, r: number, iterations: number, rand: () => number): void {
	const { w, h } = l;
	const T = f.targets;
	const isTarget = new Uint8Array(w * h);
	for (let i = 0; i < T.length; i++) isTarget[T[i]] = 1;
	// Refresh distances for the current image estimate.
	for (let i = 0; i < T.length; i++) {
		const p = T[i];
		f.nnd[p] = patchDist(l, r, p % w, (p / w) | 0, f.nnx[p], f.nny[p], Infinity);
	}
	const maxR = Math.max(w, h);
	for (let it = 0; it < iterations; it++) {
		const fwd = (it & 1) === 0;
		const step = fwd ? 1 : -1;
		for (let k = 0; k < T.length; k++) {
			const p = T[fwd ? k : T.length - 1 - k];
			const tx = p % w;
			const ty = (p / w) | 0;
			let bx = f.nnx[p];
			let by = f.nny[p];
			let bd = f.nnd[p];
			const tryCand = (sx: number, sy: number) => {
				if (sx < 0 || sy < 0 || sx >= w || sy >= h) return;
				if (!f.valid[sy * w + sx] || (sx === bx && sy === by)) return;
				const d = patchDist(l, r, tx, ty, sx, sy, bd);
				if (d < bd) {
					bd = d;
					bx = sx;
					by = sy;
				}
			};
			// Propagation from the already-visited neighbours.
			const nx = tx - step;
			if (nx >= 0 && nx < w && isTarget[ty * w + nx]) tryCand(f.nnx[ty * w + nx] + step, f.nny[ty * w + nx]);
			const ny = ty - step;
			if (ny >= 0 && ny < h && isTarget[ny * w + tx]) tryCand(f.nnx[ny * w + tx], f.nny[ny * w + tx] + step);
			// Random search around the current best.
			for (let rad = maxR; rad >= 1; rad >>= 1) {
				tryCand(bx + Math.round((rand() * 2 - 1) * rad), by + Math.round((rand() * 2 - 1) * rad));
			}
			f.nnx[p] = bx;
			f.nny[p] = by;
			f.nnd[p] = bd;
		}
	}
}

/** M-step: hole pixels = similarity-weighted average of the votes. */
function vote(l: Level, f: Field, r: number, weighted: boolean): void {
	const { w, h, img, hole } = l;
	const T = f.targets;
	const n = w * h;
	const num = new Float32Array(n * 4);
	const den = new Float32Array(n);
	// Scale for the similarity weights: a robust typical patch distance.
	let sigma2 = 1;
	if (weighted) {
		const ds: number[] = [];
		for (let i = 0; i < T.length; i += Math.max(1, (T.length / 2000) | 0)) {
			const d = f.nnd[T[i]];
			if (Number.isFinite(d)) ds.push(d);
		}
		ds.sort((a, b) => a - b);
		sigma2 = Math.max(1, ds[Math.floor(ds.length * 0.75)] ?? 1);
	}
	for (let i = 0; i < T.length; i++) {
		const p = T[i];
		const tx = p % w;
		const ty = (p / w) | 0;
		const sx = f.nnx[p];
		const sy = f.nny[p];
		const wt = weighted ? Math.exp(-f.nnd[p] / (2 * sigma2)) + 1e-6 : 1;
		for (let dy = -r; dy <= r; dy++) {
			const yy = ty + dy;
			if (yy < 0 || yy >= h) continue;
			for (let dx = -r; dx <= r; dx++) {
				const xx = tx + dx;
				if (xx < 0 || xx >= w) continue;
				const q = yy * w + xx;
				if (!hole[q]) continue;
				const s = ((sy + dy) * w + sx + dx) * 4;
				num[q * 4] += wt * img[s];
				num[q * 4 + 1] += wt * img[s + 1];
				num[q * 4 + 2] += wt * img[s + 2];
				num[q * 4 + 3] += wt * img[s + 3];
				den[q] += wt;
			}
		}
	}
	for (let q = 0; q < n; q++) {
		if (!hole[q] || den[q] === 0) continue;
		const k = 1 / den[q];
		img[q * 4] = num[q * 4] * k;
		img[q * 4 + 1] = num[q * 4 + 1] * k;
		img[q * 4 + 2] = num[q * 4 + 2] * k;
		img[q * 4 + 3] = num[q * 4 + 3] * k;
	}
}

export function randomInit(l: Level, f: Field, rand: () => number): void {
	const { w } = l;
	const V = f.validList;
	for (let i = 0; i < f.targets.length; i++) {
		const p = f.targets[i];
		const s = V[Math.floor(rand() * V.length)];
		f.nnx[p] = s % w;
		f.nny[p] = (s / w) | 0;
	}
}

export interface FillPlan {
	levels: Level[];
	/** Patch radius. */
	r: number;
	/** Hole bounding box at full resolution. */
	box: { x0: number; y0: number; x1: number; y1: number };
	rand: () => number;
}

/** Hole mask (+ expansion), bounds, image pyramid. Shared by CPU and GPU. */
export function prepareFill(
	src: Uint8ClampedArray,
	mask: Uint8Array | undefined,
	w: number,
	h: number,
	o: ContentAwareOptions
): FillPlan {
	if (!mask) throw new Error(m.select_the_area_to_fill_first());
	const n = w * h;
	const r = Math.max(1, Math.floor(Math.max(3, Math.round(o.patchSize)) / 2));
	const rand = rng(Math.round(o.seed) + 1);

	let hole: Uint8Array = new Uint8Array(n);
	let holeCount = 0;
	for (let i = 0; i < n; i++) if (mask[i] > 0) hole[i] = 1;
	hole = dilate(hole, w, h, Math.max(0, Math.round(o.expand)));
	let bx0 = w,
		by0 = h,
		bx1 = -1,
		by1 = -1;
	for (let y = 0; y < h; y++) {
		for (let x = 0; x < w; x++) {
			if (!hole[y * w + x]) continue;
			holeCount++;
			if (x < bx0) bx0 = x;
			if (x > bx1) bx1 = x;
			if (y < by0) by0 = y;
			if (y > by1) by1 = y;
		}
	}
	if (holeCount === 0) throw new Error(m.select_the_area_to_fill_first());
	if (holeCount === n) throw new Error(m.the_selection_covers_the_whole_image_nothing());

	const img0 = new Float32Array(n * 4);
	for (let i = 0; i < n * 4; i++) img0[i] = src[i];
	const levels: Level[] = [{ w, h, img: img0, hole }];
	// Pyramid: coarsen while the hole is still more than a couple of patches big.
	let holeExtent = Math.max(bx1 - bx0 + 1, by1 - by0 + 1);
	while (holeExtent > 4 * r && Math.min(levels[levels.length - 1].w, levels[levels.length - 1].h) >= 8 * r + 8) {
		levels.push(downsample(levels[levels.length - 1]));
		holeExtent = Math.ceil(holeExtent / 2);
	}
	return { levels, r, box: { x0: bx0, y0: by0, x1: bx1, y1: by1 }, rand };
}

/** Source field for level `li` (sampling area scaled to the level). */
export function fieldForLevel(plan: FillPlan, li: number, sampleRadius: number): Field {
	const l = plan.levels[li];
	const scale = 1 << li;
	const radius = sampleRadius > 0 ? Math.ceil(sampleRadius / scale) : 0;
	const b = plan.box;
	const box =
		radius > 0
			? {
					x0: Math.floor(b.x0 / scale) - radius,
					y0: Math.floor(b.y0 / scale) - radius,
					x1: Math.ceil(b.x1 / scale) + radius,
					y1: Math.ceil(b.y1 / scale) + radius
				}
			: null;
	let f = buildField(l, plan.r, box);
	if (f.validList.length === 0 && box) f = buildField(l, plan.r, null); // radius too small → whole image
	return f;
}

/** NNF of a finer level from the coarser one (offsets doubled). */
export function upsampleField(l: Level, f: Field, pl: Level, pf: Field, rand: () => number): void {
	for (let i = 0; i < f.targets.length; i++) {
		const p = f.targets[i];
		const x = p % l.w;
		const y = (p / l.w) | 0;
		const cx = Math.min(pl.w - 1, x >> 1);
		const cy = Math.min(pl.h - 1, y >> 1);
		const cp = cy * pl.w + cx;
		let sx = 2 * pf.nnx[cp] + (x & 1);
		let sy = 2 * pf.nny[cp] + (y & 1);
		if (!(sx >= 0 && sy >= 0 && sx < l.w && sy < l.h && f.valid[sy * l.w + sx])) {
			const s = f.validList[Math.floor(rand() * f.validList.length)];
			sx = s % l.w;
			sy = (s / l.w) | 0;
		}
		f.nnx[p] = sx;
		f.nny[p] = sy;
	}
}

/** EM iterations per level (coarsest gets the most). */
export function emIterations(li: number, levelCount: number): number {
	return li === levelCount - 1 ? 6 : li === 0 ? 2 : 3;
}

/** Original pixels outside the hole, filled pixels inside. */
export function composeResult(src: Uint8ClampedArray, l0: Level): Uint8ClampedArray {
	const out = new Uint8ClampedArray(src.length);
	out.set(src);
	const img = l0.img;
	const n = l0.w * l0.h;
	for (let i = 0; i < n; i++) {
		if (!l0.hole[i]) continue;
		out[i * 4] = img[i * 4];
		out[i * 4 + 1] = img[i * 4 + 1];
		out[i * 4 + 2] = img[i * 4 + 2];
		out[i * 4 + 3] = img[i * 4 + 3];
	}
	return out;
}

export function contentAwareFill(
	src: Uint8ClampedArray,
	mask: Uint8Array | undefined,
	w: number,
	h: number,
	o: ContentAwareOptions
): Uint8ClampedArray {
	const plan = prepareFill(src, mask, w, h, o);
	const { levels, r, rand } = plan;
	let prev: { l: Level; f: Field } | null = null;
	for (let li = levels.length - 1; li >= 0; li--) {
		const l = levels[li];
		const f = fieldForLevel(plan, li, o.sampleRadius);
		if (f.validList.length === 0) {
			// No complete patch outside the hole at this scale: smooth fill only.
			onionPeel(l);
			prev = null;
			continue;
		}
		if (!prev) {
			onionPeel(l);
			randomInit(l, f, rand);
		} else {
			upsampleField(l, f, prev.l, prev.f, rand);
			onionPeel(l); // fallback values for pixels no vote reaches
			vote(l, f, r, false);
		}
		const emIters = emIterations(li, levels.length);
		for (let em = 0; em < emIters; em++) {
			patchMatch(l, f, r, em === 0 ? 4 : 2, rand);
			vote(l, f, r, true);
		}
		prev = { l, f };
	}
	return composeResult(src, levels[0]);
}
