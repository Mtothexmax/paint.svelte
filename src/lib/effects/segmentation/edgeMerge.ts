import type { EffectDefinition } from '../types';
import { runCpuAlgorithm } from '../cpu/run';

// Superpixels via edge extension and adaptive region merging (Wang et al.,
// JVCIR 2025) — reconstruction of the published pipeline, see ../cpu/edgeMerge.ts.
const definition: EffectDefinition = {
	label: 'Edge Extension & Region Merging',
	icon: '🧱',
	params: [
		{ key: 'superpixels', label: 'Superpixels (SLIC)', min: 20, max: 5000, step: 10, default: 800 },
		{ key: 'compactness', label: 'Compactness', min: 1, max: 40, step: 1, default: 10 },
		{ key: 'edgeSensitivity', label: 'Edge Sensitivity', min: 0, max: 100, step: 1, default: 50 },
		{ key: 'extension', label: 'Contour Extension (px)', min: 0, max: 60, step: 1, default: 20 },
		{ key: 'mergeScale', label: 'Merge Scale (0 = off)', min: 0, max: 2000, step: 10, default: 300 },
		{ key: 'texture', label: 'Texture Weight', min: 0, max: 4, step: 0.1, default: 1 },
		{ key: 'minSize', label: 'Min Region Size (px)', min: 0, max: 5000, step: 10, default: 50 },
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
	compute: (input, settings, signal) => runCpuAlgorithm('edgeMerge', input, settings, signal)
};

export default definition;
