import type { EffectDefinition } from '../types';
import { runCpuAlgorithm } from '../cpu/run';

// Classic (non-AI) document shadow removal: dilate → median background →
// 255 − |pixel − background| → optional min-max normalise, per channel.
// After https://stackoverflow.com/a/44752405 — see ../cpu/docShadow.ts.
const definition: EffectDefinition = {
	label: 'Document Shadow Removal',
	icon: '📃',
	params: [
		{ key: 'dilateRadius', label: 'Text Erase Radius (dilate)', min: 0, max: 15, step: 1, default: 3 },
		{ key: 'medianRadius', label: 'Background Radius (median)', min: 1, max: 40, step: 1, default: 10 },
		{ key: 'normalize', label: 'Normalize contrast', kind: 'checkbox', default: 1 }
	],
	filter: () => [],
	isNoop: () => false,
	compute: (input, settings, signal) => runCpuAlgorithm('docShadow', input, settings, signal)
};

export default definition;
