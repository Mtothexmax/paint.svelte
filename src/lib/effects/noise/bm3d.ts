import { m } from '../../i18n';
import type { EffectDefinition } from '../types';
import { runCpuParallel } from '../cpu/run';
import { bm3dOverlap } from '../cpu/bm3d';

// BM3D collaborative-filtering denoiser (Dabov et al. 2007, colour CBM3D).
// WebGPU compute shaders when available (../gpu/bm3dGpu.ts), otherwise — or
// if the GPU run fails — the CPU in parallel Web Workers (../cpu/bm3d.ts).
const definition: EffectDefinition = {
	label: m.bm3d_denoise(),
	icon: '🧽',
	params: [
		{ key: 'sigma', label: m.noise_level(), min: 1, max: 100, step: 1, default: 20 },
		{
			key: 'quality',
			label: m.quality(),
			kind: 'select',
			default: 0,
			options: [
				{ value: 0, label: m.fast_preview_friendly() },
				{ value: 1, label: m.normal() },
				{ value: 2, label: m.high_slow() }
			]
		},
		{ key: 'wiener', label: m.wiener_refinement_2nd_step(), kind: 'checkbox', default: 1 },
		{ key: 'gpu', label: m.use_webgpu_faster(), kind: 'checkbox', default: 1 }
	],
	filter: () => [],
	isNoop: () => false,
	compute: async (input, settings, signal) => {
		if (settings.gpu !== 0) {
			const gpu = await import('../gpu/bm3dGpu');
			if (gpu.webGpuAvailable()) {
				try {
					return await gpu.bm3dGpu(
						input.pixels,
						input.width,
						input.height,
						{ sigma: settings.sigma, quality: settings.quality, wiener: settings.wiener },
						signal
					);
				} catch (err) {
					if (signal.aborted) throw err;
					console.warn('[bm3d] WebGPU path failed, using the CPU:', err);
				}
			}
		}
		// Local algorithm → parallel strips over all CPU cores.
		return runCpuParallel('bm3d', input, settings, signal, bm3dOverlap(settings.quality));
	}
};

export default definition;
