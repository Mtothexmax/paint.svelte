import { m } from '../../i18n';
import type { EffectDefinition } from '../types';
import { runCpuAlgorithm } from '../cpu/run';

// The one dithering that needs the processor; the GPU sibling with a regular
// pattern is plugins/builtin/ordered-dithering.glsl. See ../cpu/floydSteinberg.ts.
const definition: EffectDefinition = {
	label: m.dithering_floyd_steinberg(),
	icon: '🎲',
	params: [
		{
			key: 'mode',
			label: m.colors(),
			kind: 'select',
			default: 2,
			options: [m.black_and_white_2(), m.grey_levels(), m.color_levels(), m.two_own_colors()].map((label, value) => ({ value, label }))
		},
		{ key: 'levels', label: m.levels_per_channel(), min: 2, max: 16, step: 1, default: 2, showWhen: { key: 'mode', values: [1, 2] } },
		{ key: 'dark', label: m.dark_color(), kind: 'color', default: 0x1b2a4a, showWhen: { key: 'mode', values: [3] } },
		{ key: 'light', label: m.light_color(), kind: 'color', default: 0xf4e8c8, showWhen: { key: 'mode', values: [3] } },
		{ key: 'amount', label: m.dithering(), min: 0, max: 100, step: 1, default: 100 }
	],
	filter: () => [],
	compute: (input, settings, signal) => runCpuAlgorithm('floydSteinberg', input, settings, signal)
};

export default definition;
