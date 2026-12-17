import { m as msg } from '../../i18n';
import type { EffectDefinition } from '../types';
import { runCpuAlgorithm } from '../cpu/run';
import { edt2d } from '../../core/edt';
import { structure } from '../cpu/structure';

// Content-Aware Fill: fills the selection with structure and texture sampled
// from outside it (multi-scale PatchMatch completion). WebGPU compute shaders
// when available (../gpu/contentAwareFillGpu.ts), otherwise — or if the GPU
// run fails — the CPU worker (../cpu/contentAwareFill.ts). Needs a selection.
//
// Inner Feather: the fill fades in from the selection edge over N px (like
// Effects ▸ Object ▸ Feather, inward only), so the seam between the filled
// area and the untouched surroundings blends instead of showing a hard edge.
// The canvas border does not count as an edge.
//
// Match Color & Brightness: the fill is shifted so it meets the surroundings
// without a jump in colour or brightness. Along the selection edge the
// difference between the surrounding pixels and the fill is measured, and a
// smooth correction interpolated from those edge samples is added inside.
//
// Structure / Noise: the filled area often comes out a little smoother than
// real photos — Structure adds local contrast (like the Structure filter),
// Noise adds fine grain, both only inside the selection.
const definition: EffectDefinition = {
	label: msg.content_aware_fill(),
	icon: '🩹',
	params: [
		{ key: 'patchSize', label: msg.patch_size_px(), min: 3, max: 21, step: 2, default: 7 },
		{ key: 'expand', label: msg.expand_selection_px(), min: 0, max: 20, step: 1, default: 2 },
		{ key: 'feather', label: msg.inner_feather_px(), min: 0, max: 50, step: 1, default: 4 },
		{ key: 'match', label: msg.match_color_brightness_of_the_surroundings(), kind: 'checkbox', default: 1 },
		{ key: 'structure', label: msg.structure(), min: 0, max: 100, step: 1, default: 0 },
		{ key: 'noise', label: msg.noise(), min: 0, max: 100, step: 1, default: 0 },
		{ key: 'sampleRadius', label: msg.sample_area_px_around_0_whole_image(), min: 0, max: 2000, step: 10, default: 0 },
		{ key: 'seed', label: msg.variation_seed(), min: 0, max: 99, step: 1, default: 0 },
		{ key: 'gpu', label: msg.use_webgpu_faster(), kind: 'checkbox', default: 1 }
	],
	filter: () => [],
	isNoop: () => false,
	compute: async (input, settings, signal) => {
		const feather = Math.max(0, Math.round(settings.feather ?? 0));
		const match = settings.match !== 0;
		const structureAmount = Math.max(0, settings.structure ?? 0);
		const noiseAmount = Math.max(0, settings.noise ?? 0);
		// The CPU path hands the pixels to a worker: keep the original.
		const original = feather > 0 || match || structureAmount > 0 || noiseAmount > 0 ? input.pixels.slice() : null;
		const { mask, width: w, height: h } = input;
		let result = await fill(input, settings, signal);
		if (!original || !mask) return result;
		if (match) result = matchSurroundings(original, result, mask, w, h);
		if (structureAmount > 0) result = structure(result, w, h, { amount: structureAmount, radius: 4, protect: 40 }, mask);
		if (noiseAmount > 0) result = addNoise(result, mask, w, h, noiseAmount, Math.round(settings.seed ?? 0));
		if (feather > 0) result = innerFeather(original, result, mask, w, h, feather);
		return result;
	}
};

async function fill(
	input: Parameters<NonNullable<EffectDefinition['compute']>>[0],
	settings: Parameters<NonNullable<EffectDefinition['compute']>>[1],
	signal: AbortSignal
): Promise<Uint8ClampedArray> {
	if (settings.gpu !== 0) {
		const gpu = await import('../gpu/contentAwareFillGpu');
		if (gpu.webGpuAvailable()) {
			try {
				return await gpu.contentAwareFillGpu(
					input.pixels,
					input.mask,
					input.width,
					input.height,
					{
						patchSize: settings.patchSize,
						expand: settings.expand,
						sampleRadius: settings.sampleRadius,
						seed: settings.seed
					},
					signal
				);
			} catch (err) {
				if (signal.aborted) throw err;
				// Selection errors are the user's to fix, not a GPU problem.
				if (err instanceof Error && /Select the area|whole image/.test(err.message)) throw err;
				console.warn('[content-aware fill] WebGPU path failed, using the CPU:', err);
			}
		}
	}
	return runCpuAlgorithm('contentAwareFill', input, settings, signal);
}

/**
 * Blends `filled` over `original` inside the selection with a weight that
 * rises smoothly from the selection edge to full strength `radius` px inside.
 */
function innerFeather(
	original: Uint8ClampedArray,
	filled: Uint8ClampedArray,
	mask: Uint8Array,
	w: number,
	h: number,
	radius: number
): Uint8ClampedArray {
	// Distance to the nearest unselected pixel (outside the canvas is not one).
	const dist2 = edt2d(w, h, (i) => mask[i] === 0);
	const out = new Uint8ClampedArray(filled.length);
	for (let i = 0; i < w * h; i++) {
		const o = i * 4;
		let t = mask[i] === 0 ? 0 : Math.min(1, Math.sqrt(dist2[i]) / (radius + 1));
		t = t * t * (3 - 2 * t); // smoothstep
		for (let c = 0; c < 4; c++) out[o + c] = original[o + c] + (filled[o + c] - original[o + c]) * t;
	}
	return out;
}

/**
 * Shifts the fill's colour/brightness so it continues the surroundings: at
 * selection-edge pixels the local mean of the untouched neighbours is
 * compared with the local mean of the fill; those per-channel offsets are
 * spread smoothly over the selection (inverse-distance weighting, computed
 * on a coarse grid and interpolated) and added to the fill.
 */
export function matchSurroundings(
	original: Uint8ClampedArray,
	filled: Uint8ClampedArray,
	mask: Uint8Array,
	w: number,
	h: number
): Uint8ClampedArray {
	const sel = (x: number, y: number) => x >= 0 && y >= 0 && x < w && y < h && mask[y * w + x] > 0;
	// Edge samples: selected pixels touching an unselected one (in the canvas).
	const edge: number[] = [];
	let x0 = w,
		y0 = h,
		x1 = -1,
		y1 = -1;
	for (let y = 0; y < h; y++) {
		for (let x = 0; x < w; x++) {
			if (!sel(x, y)) continue;
			if (x < x0) x0 = x;
			if (x > x1) x1 = x;
			if (y < y0) y0 = y;
			if (y > y1) y1 = y;
			const touches =
				(x > 0 && !sel(x - 1, y)) || (x < w - 1 && !sel(x + 1, y)) || (y > 0 && !sel(x, y - 1)) || (y < h - 1 && !sel(x, y + 1));
			if (touches) edge.push(y * w + x);
		}
	}
	if (!edge.length) return filled;
	const MAX_SAMPLES = 400;
	const step = Math.max(1, Math.ceil(edge.length / MAX_SAMPLES));
	const R = 3; // neighbourhood radius for the local means
	const sx: number[] = [];
	const sy: number[] = [];
	const sd: number[] = []; // 3 offsets per sample
	for (let k = 0; k < edge.length; k += step) {
		const i = edge[k];
		const ex = i % w;
		const ey = (i - ex) / w;
		const outside = [0, 0, 0, 0];
		const inside = [0, 0, 0, 0];
		for (let dy = -R; dy <= R; dy++) {
			for (let dx = -R; dx <= R; dx++) {
				const x = ex + dx;
				const y = ey + dy;
				if (x < 0 || y < 0 || x >= w || y >= h) continue;
				const o = (y * w + x) * 4;
				const acc = mask[y * w + x] > 0 ? inside : outside;
				if (acc === inside) {
					acc[0] += filled[o];
					acc[1] += filled[o + 1];
					acc[2] += filled[o + 2];
				} else {
					acc[0] += original[o];
					acc[1] += original[o + 1];
					acc[2] += original[o + 2];
				}
				acc[3]++;
			}
		}
		if (!outside[3] || !inside[3]) continue;
		sx.push(ex);
		sy.push(ey);
		for (let c = 0; c < 3; c++) sd.push(outside[c] / outside[3] - inside[c] / inside[3]);
	}
	const n = sx.length;
	if (!n) return filled;

	// Offset field on a coarse grid over the selection's bounding box.
	const G = 4;
	const gw = Math.floor((x1 - x0) / G) + 2;
	const gh = Math.floor((y1 - y0) / G) + 2;
	const grid = new Float32Array(gw * gh * 3);
	for (let gy = 0; gy < gh; gy++) {
		for (let gx = 0; gx < gw; gx++) {
			const px = x0 + gx * G;
			const py = y0 + gy * G;
			let wsum = 0;
			let r = 0,
				g = 0,
				b = 0;
			for (let s = 0; s < n; s++) {
				const dx = px - sx[s];
				const dy = py - sy[s];
				const wgt = 1 / (dx * dx + dy * dy + 1);
				wsum += wgt;
				r += wgt * sd[s * 3];
				g += wgt * sd[s * 3 + 1];
				b += wgt * sd[s * 3 + 2];
			}
			const o = (gy * gw + gx) * 3;
			grid[o] = r / wsum;
			grid[o + 1] = g / wsum;
			grid[o + 2] = b / wsum;
		}
	}
	const out = new Uint8ClampedArray(filled);
	for (let y = y0; y <= y1; y++) {
		const fy = (y - y0) / G;
		const gy = Math.min(gh - 2, Math.floor(fy));
		const ty = fy - gy;
		for (let x = x0; x <= x1; x++) {
			if (mask[y * w + x] === 0) continue;
			const fx = (x - x0) / G;
			const gx = Math.min(gw - 2, Math.floor(fx));
			const tx = fx - gx;
			const o = (y * w + x) * 4;
			for (let c = 0; c < 3; c++) {
				const a = grid[(gy * gw + gx) * 3 + c];
				const b = grid[(gy * gw + gx + 1) * 3 + c];
				const cc = grid[((gy + 1) * gw + gx) * 3 + c];
				const d = grid[((gy + 1) * gw + gx + 1) * 3 + c];
				const v = (a * (1 - tx) + b * tx) * (1 - ty) + (cc * (1 - tx) + d * tx) * ty;
				out[o + c] = filled[o + c] + v;
			}
		}
	}
	return out;
}

/** Adds fine, monochrome grain inside `mask` (amount 0..100 ≈ σ 0..20 levels).
 * Seeded, so the preview does not flicker while other sliders move. */
function addNoise(px: Uint8ClampedArray, mask: Uint8Array, w: number, h: number, amount: number, seed: number): Uint8ClampedArray {
	const out = new Uint8ClampedArray(px);
	const sigma = (Math.min(100, amount) / 100) * 20;
	let state = (seed * 2654435761 + 12345) >>> 0 || 1;
	const rand = () => {
		state ^= state << 13;
		state ^= state >>> 17;
		state ^= state << 5;
		return (state >>> 0) / 4294967296;
	};
	for (let i = 0; i < w * h; i++) {
		const m = mask[i] / 255;
		if (m <= 0) continue;
		// Box–Muller → normal distributed grain.
		const g = Math.sqrt(-2 * Math.log(rand() + 1e-12)) * Math.cos(2 * Math.PI * rand());
		const d = g * sigma * m;
		const k = i * 4;
		out[k] = px[k] + d;
		out[k + 1] = px[k + 1] + d;
		out[k + 2] = px[k + 2] + d;
	}
	return out;
}

export default definition;
