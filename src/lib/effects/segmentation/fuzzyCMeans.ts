import type { EffectDefinition } from '../types';
import { runCpuAlgorithm } from '../cpu/run';

// Noise-robust Fuzzy C-Means with a Markov random-field prior (CPU, Web
// Worker) — after Ru Xu, "Fuzzy C-means Clustering Image Segmentation
// Algorithm Based on Hidden Markov Model" (2022). See ../cpu/fuzzyCMeans.ts.
const definition: EffectDefinition = {
	label: 'Fuzzy C-Means Segmentation',
	icon: '◑',
	params: [
		{ key: 'clusters', label: 'Clusters', min: 2, max: 8, step: 1, default: 2 },
		{ key: 'noise', label: 'Noise Suppression', min: 0, max: 100, step: 1, default: 50 },
		{ key: 'smoothing', label: 'Markov Smoothing', min: 0, max: 100, step: 1, default: 40 },
		{ key: 'fuzziness', label: 'Fuzziness (m)', min: 1.1, max: 4, step: 0.1, default: 2 },
		{
			key: 'output',
			label: 'Output',
			kind: 'select',
			default: 0,
			options: [
				{ value: 0, label: 'Even steps (black → white)' },
				{ value: 1, label: 'Cluster brightness' },
				{ value: 2, label: 'Mean colour' }
			]
		}
	],
	filter: () => [],
	isNoop: () => false,
	compute: (input, settings, signal) => runCpuAlgorithm('fuzzyCMeans', input, settings, signal)
};

export default definition;
