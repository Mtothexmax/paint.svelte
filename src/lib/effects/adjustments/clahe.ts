import type { EffectDefinition } from '../types';
import { runCpuAlgorithm } from '../cpu/run';

// CLAHE — Contrast Limited Adaptive Histogram Equalization (CPU, Web Worker):
// local histogram equalisation per tile with a contrast cap, tiles blended
// bilinearly. See ../cpu/clahe.ts.
const definition: EffectDefinition = {
	label: 'CLAHE Equalization',
	icon: '📊',
	params: [
		{ key: 'clipLimit', label: 'Contrast Limit', min: 1, max: 10, step: 0.1, default: 2 },
		{ key: 'tiles', label: 'Tiles (per side)', min: 1, max: 32, step: 1, default: 8 },
		{ key: 'amount', label: 'Amount (%)', min: 0, max: 100, step: 1, default: 100 },
		{
			key: 'mode',
			label: 'Channels',
			kind: 'select',
			default: 0,
			options: [
				{ value: 0, label: 'Luminance (keeps colours)' },
				{ value: 1, label: 'RGB channels separately' }
			]
		}
	],
	filter: () => [],
	isNoop: (s) => s.amount <= 0,
	compute: (input, settings, signal) => runCpuAlgorithm('clahe', input, settings, signal)
};

export default definition;
