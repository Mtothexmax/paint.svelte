import type { EffectDefinition } from '../types';
import { runCpuAlgorithm } from '../cpu/run';

// Hierarchical Histogram Threshold Segmentation (Chang et al., CVPR 2024),
// port of the authors' Apache-2.0 reference code — see ../cpu/hhts.ts.
const definition: EffectDefinition = {
	label: 'Histogram Threshold Segmentation (HHTS)',
	icon: '🪓',
	params: [
		{ key: 'superpixels', label: 'Segments (0 = auto)', min: 0, max: 5000, step: 10, default: 500 },
		{ key: 'bins', label: 'Histogram Bins', min: 4, max: 64, step: 1, default: 32 },
		{ key: 'minSize', label: 'Min Segment Size (px)', min: 4, max: 2000, step: 1, default: 64 },
		{ key: 'rgb', label: 'Use RGB channels', kind: 'checkbox', default: 1 },
		{ key: 'hsv', label: 'Use HSV channels', kind: 'checkbox', default: 1 },
		{ key: 'lab', label: 'Use Lab channels', kind: 'checkbox', default: 1 },
		{ key: 'blur', label: 'Pre-blur (3×3)', kind: 'checkbox', default: 0 },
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
	compute: (input, settings, signal) => runCpuAlgorithm('hhts', input, settings, signal)
};

export default definition;
