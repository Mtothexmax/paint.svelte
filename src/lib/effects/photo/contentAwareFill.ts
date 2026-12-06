import type { EffectDefinition } from '../types';
import { runCpuAlgorithm } from '../cpu/run';
import { edt2d } from '../../core/edt';

// Content-Aware Fill: fills the selection with structure and texture sampled
// from outside it (multi-scale PatchMatch completion). WebGPU compute shaders
// when available (../gpu/contentAwareFillGpu.ts), otherwise — or if the GPU
// run fails — the CPU worker (../cpu/contentAwareFill.ts). Needs a selection.
//
// Inner Feather: the fill fades in from the selection edge over N px (like
// Effects ▸ Object ▸ Feather, inward only), so the seam between the filled
// area and the untouched surroundings blends instead of showing a hard edge.
// The canvas border does not count as an edge.
const definition: EffectDefinition = {
	label: 'Content-Aware Fill',
	icon: '🩹',
	params: [
		{ key: 'patchSize', label: 'Patch Size (px)', min: 3, max: 21, step: 2, default: 7 },
		{ key: 'expand', label: 'Expand Selection (px)', min: 0, max: 20, step: 1, default: 2 },
		{ key: 'feather', label: 'Inner Feather (px)', min: 0, max: 50, step: 1, default: 4 },
		{ key: 'sampleRadius', label: 'Sample Area (px around, 0 = whole image)', min: 0, max: 2000, step: 10, default: 0 },
		{ key: 'seed', label: 'Variation (seed)', min: 0, max: 99, step: 1, default: 0 },
		{ key: 'gpu', label: 'Use WebGPU (faster)', kind: 'checkbox', default: 1 }
	],
	filter: () => [],
	isNoop: () => false,
	compute: async (input, settings, signal) => {
		const feather = Math.max(0, Math.round(settings.feather ?? 0));
		// The CPU path hands the pixels to a worker: keep the original.
		const original = feather > 0 ? input.pixels.slice() : null;
		const filled = await fill(input, settings, signal);
		return original && input.mask
			? innerFeather(original, filled, input.mask, input.width, input.height, feather)
			: filled;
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

export default definition;
