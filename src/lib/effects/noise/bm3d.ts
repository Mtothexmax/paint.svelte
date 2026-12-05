import type { EffectDefinition } from '../types';
import { runCpuParallel } from '../cpu/run';
import { bm3dOverlap } from '../cpu/bm3d';

// BM3D collaborative-filtering denoiser (Dabov et al. 2007, colour CBM3D),
// CPU in parallel Web Workers — see ../cpu/bm3d.ts.
const definition: EffectDefinition = {
	label: 'BM3D Denoise',
	icon: '🧽',
	params: [
		{ key: 'sigma', label: 'Noise Level (σ)', min: 1, max: 100, step: 1, default: 20 },
		{
			key: 'quality',
			label: 'Quality',
			kind: 'select',
			default: 0,
			options: [
				{ value: 0, label: 'Fast (preview-friendly)' },
				{ value: 1, label: 'Normal' },
				{ value: 2, label: 'High (slow)' }
			]
		},
		{ key: 'wiener', label: 'Wiener refinement (2nd step)', kind: 'checkbox', default: 1 }
	],
	filter: () => [],
	isNoop: () => false,
	// Local algorithm → parallel strips over all CPU cores.
	compute: (input, settings, signal) =>
		runCpuParallel('bm3d', input, settings, signal, bm3dOverlap(settings.quality))
};

export default definition;
