import type { EffectDefinition } from '../types';
import { runCpuAlgorithm } from '../cpu/run';

// Classic (non-AI) document shadow removal: dilate → median background →
// 255 − |pixel − background| → optional min-max normalise, per channel.
// After https://stackoverflow.com/a/44752405 — see ../cpu/docShadow.ts.
// WebGPU compute shaders when available (../gpu/docShadowGpu.ts), otherwise
// — or if the GPU run fails — the CPU worker.
const definition: EffectDefinition = {
	label: 'Document Shadow Removal',
	icon: '📃',
	params: [
		{ key: 'dilateRadius', label: 'Text Erase Radius (dilate)', min: 0, max: 15, step: 1, default: 3 },
		{ key: 'medianRadius', label: 'Background Radius (median)', min: 1, max: 40, step: 1, default: 10 },
		{ key: 'normalize', label: 'Normalize contrast', kind: 'checkbox', default: 1 },
		{ key: 'gpu', label: 'Use WebGPU (faster)', kind: 'checkbox', default: 1 }
	],
	filter: () => [],
	isNoop: () => false,
	compute: async (input, settings, signal) => {
		if (settings.gpu !== 0) {
			const gpu = await import('../gpu/docShadowGpu');
			if (gpu.webGpuAvailable()) {
				try {
					return await gpu.removeDocShadowsGpu(
						input.pixels,
						input.width,
						input.height,
						{
							dilateRadius: settings.dilateRadius,
							medianRadius: settings.medianRadius,
							normalize: settings.normalize
						},
						signal
					);
				} catch (err) {
					if (signal.aborted) throw err;
					console.warn('[document shadow removal] WebGPU path failed, using the CPU:', err);
				}
			}
		}
		return runCpuAlgorithm('docShadow', input, settings, signal);
	}
};

export default definition;
