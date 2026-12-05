import type { EffectDefinition } from '../types';
import { runCpuAlgorithm } from '../cpu/run';

// Content-Aware Fill: fills the selection with structure and texture sampled
// from outside it (multi-scale PatchMatch completion). WebGPU compute shaders
// when available (../gpu/contentAwareFillGpu.ts), otherwise — or if the GPU
// run fails — the CPU worker (../cpu/contentAwareFill.ts). Needs a selection.
const definition: EffectDefinition = {
	label: 'Content-Aware Fill',
	icon: '🩹',
	params: [
		{ key: 'patchSize', label: 'Patch Size (px)', min: 3, max: 21, step: 2, default: 7 },
		{ key: 'expand', label: 'Expand Selection (px)', min: 0, max: 20, step: 1, default: 2 },
		{ key: 'sampleRadius', label: 'Sample Area (px around, 0 = whole image)', min: 0, max: 2000, step: 10, default: 0 },
		{ key: 'seed', label: 'Variation (seed)', min: 0, max: 99, step: 1, default: 0 },
		{ key: 'gpu', label: 'Use WebGPU (faster)', kind: 'checkbox', default: 1 }
	],
	filter: () => [],
	isNoop: () => false,
	compute: async (input, settings, signal) => {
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
};

export default definition;
