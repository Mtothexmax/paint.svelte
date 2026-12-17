import type { EffectDefinition } from '../types';
import { runCpuAlgorithm } from '../cpu/run';

// The one dithering that needs the processor; the GPU sibling with a regular
// pattern is plugins/builtin/ordered-dithering.glsl. See ../cpu/floydSteinberg.ts.
const definition: EffectDefinition = {
	label: 'Dithering (Floyd-Steinberg)',
	icon: '🎲',
	params: [
		{
			key: 'mode',
			label: 'Colors',
			kind: 'select',
			default: 2,
			options: ['Black and white', 'Grey levels', 'Color levels', 'Two own colors'].map((label, value) => ({ value, label }))
		},
		{ key: 'levels', label: 'Levels per channel', min: 2, max: 16, step: 1, default: 2, showWhen: { key: 'mode', values: [1, 2] } },
		{ key: 'dark', label: 'Dark color', kind: 'color', default: 0x1b2a4a, showWhen: { key: 'mode', values: [3] } },
		{ key: 'light', label: 'Light color', kind: 'color', default: 0xf4e8c8, showWhen: { key: 'mode', values: [3] } },
		{ key: 'amount', label: 'Dithering (%)', min: 0, max: 100, step: 1, default: 100 }
	],
	filter: () => [],
	compute: (input, settings, signal) => runCpuAlgorithm('floydSteinberg', input, settings, signal)
};

export default definition;
