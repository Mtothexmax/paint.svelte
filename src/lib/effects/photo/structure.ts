import type { EffectDefinition } from '../types';
import { runCpuAlgorithm } from '../cpu/run';

// Structure — local contrast / detail enhancement like Snapseed's Structure
// and Nik's Detail Extractor (CPU, Web Worker). See ../cpu/structure.ts.
const definition: EffectDefinition = {
	label: 'Structure',
	icon: '🏔️',
	params: [
		{ key: 'amount', label: 'Structure', min: -100, max: 100, step: 1, default: 40, centerTick: true },
		{ key: 'radius', label: 'Detail Size (px)', min: 1, max: 60, step: 1, default: 6 },
		{ key: 'protect', label: 'Protect Shadows & Highlights (%)', min: 0, max: 100, step: 1, default: 50 }
	],
	filter: () => [],
	isNoop: (s) => s.amount === 0,
	compute: (input, settings, signal) => runCpuAlgorithm('structure', input, settings, signal)
};

export default definition;
