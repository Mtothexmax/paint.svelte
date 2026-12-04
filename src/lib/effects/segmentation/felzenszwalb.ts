import type { EffectDefinition } from '../types';
import { runCpuAlgorithm } from '../cpu/run';

// Felzenszwalb–Huttenlocher graph-based segmentation (CPU, Web Worker).
// Algorithm and notes: ../cpu/felzenszwalb.ts
const definition: EffectDefinition = {
	label: 'Graph Segmentation (Felzenszwalb)',
	icon: '🧩',
	params: [
		{ key: 'k', label: 'Scale (k)', min: 10, max: 3000, step: 10, default: 300 },
		{ key: 'sigma', label: 'Smoothing (σ)', min: 0, max: 3, step: 0.1, default: 0.8 },
		{ key: 'minSize', label: 'Min Segment Size (px)', min: 0, max: 5000, step: 10, default: 50 },
		{ key: 'mergeThin', label: 'Merge thin edge slivers', kind: 'checkbox', default: 1 },
		{
			key: 'output',
			label: 'Output',
			kind: 'select',
			default: 0,
			options: [
				{ value: 0, label: 'Mean colour' },
				{ value: 1, label: 'Random colours' },
				{ value: 2, label: 'Mean colour + outlines' },
				{ value: 3, label: 'Outlines on image' }
			]
		},
		{ key: 'boundaryColor', label: 'Outline Colour', kind: 'color', default: 0xff3b30 }
	],
	filter: () => [],
	isNoop: () => false,
	compute: (input, settings, signal) => runCpuAlgorithm('felzenszwalb', input, settings, signal)
};

export default definition;
