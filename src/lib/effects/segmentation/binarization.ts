import type { EffectDefinition, EffectSettings } from '../types';
import { runCpuAlgorithm } from '../cpu/run';
import { forMethod, methodSettings, type MethodSpec } from '../methodParams';
import { globalThresholdFilter } from './binarize/globalThreshold';
import { adaptiveMeanFilters } from './binarize/adaptiveMean';

// Binarization / grey-level segmentation: five methods behind one window,
// switched with the Method tabs (each keeps its own values).
//   Global    — one cut-off for the whole image (shader)    binarize/globalThreshold.ts
//   Adaptive  — vs. the local Gaussian mean (shader)        binarize/adaptiveMean.ts
//   Sauvola   — local mean + std, T = m·(1 + k(s/R − 1))    ../cpu/localThreshold.ts
//   Niblack   — local mean + std, T = m + k·s               ../cpu/localThreshold.ts
//   Bradley   — local mean, T = m·(1 − t) (integral image)  ../cpu/localThreshold.ts
//   Fuzzy C-Means with a Markov prior (CPU)                 ../cpu/fuzzyCMeans.ts
// The shader methods preview instantly; the CPU ones run in the worker.

const GLOBAL: MethodSpec = { value: 0, label: 'Global', title: 'Global threshold', prefix: 'gt_' };
const ADAPTIVE: MethodSpec = { value: 1, label: 'Adaptive', title: 'Adaptive (local mean)', prefix: 'ad_' };
const SAUVOLA: MethodSpec = { value: 2, label: 'Sauvola', title: 'Sauvola (local mean + deviation)', prefix: 'sv_' };
const NIBLACK: MethodSpec = { value: 3, label: 'Niblack', title: 'Niblack (local mean + deviation)', prefix: 'nb_' };
const BRADLEY: MethodSpec = { value: 5, label: 'Bradley', title: 'Bradley–Roth (local mean)', prefix: 'br_' };
const FCM: MethodSpec = { value: 4, label: 'FCM', title: 'Fuzzy C-Means segmentation', prefix: 'fc_' };
// (values are stored settings: new methods get new values, the tab order is the array order)
const METHODS = [GLOBAL, ADAPTIVE, SAUVOLA, NIBLACK, BRADLEY, FCM];

const method = (s: EffectSettings) => METHODS.find((m) => m.value === s.method) ?? GLOBAL;

const definition: EffectDefinition = {
	label: 'Binarization',
	icon: '◐',
	params: [
		{
			key: 'method',
			label: 'Method',
			kind: 'tabs',
			default: 0,
			options: METHODS.map(({ value, label, title }) => ({ value, label, title }))
		},
		...forMethod(GLOBAL, [
			{
				key: 'threshold',
				label: 'Threshold',
				min: 0,
				max: 255,
				step: 1,
				default: 128,
				gradient: 'linear-gradient(90deg, #000 0%, #fff 100%)'
			}
		]),
		...forMethod(ADAPTIVE, [
			{ key: 'radius', label: 'Neighbourhood Radius', min: 2, max: 96, step: 1, default: 20 },
			{ key: 'offset', label: 'Threshold Offset (%)', min: -30, max: 50, step: 1, default: 8 },
			{ key: 'contrast', label: 'Contrast', min: 1, max: 100, step: 1, default: 25 },
			{ key: 'hardness', label: 'Hardness (%)', min: 0, max: 100, step: 1, default: 100 },
			{ key: 'invert', label: 'Invert (white on black)', kind: 'checkbox', default: 0 }
		]),
		...forMethod(SAUVOLA, [
			{ key: 'radius', label: 'Window Radius', min: 2, max: 100, step: 1, default: 15 },
			{ key: 'k', label: 'Sensitivity (k)', min: 0.05, max: 0.8, step: 0.01, default: 0.34 },
			{ key: 'invert', label: 'Invert (white on black)', kind: 'checkbox', default: 0 }
		]),
		...forMethod(NIBLACK, [
			{ key: 'radius', label: 'Window Radius', min: 2, max: 100, step: 1, default: 15 },
			{ key: 'k', label: 'Sensitivity (k)', min: -1, max: 0.5, step: 0.01, default: -0.2, centerTick: true },
			{ key: 'invert', label: 'Invert (white on black)', kind: 'checkbox', default: 0 }
		]),
		...forMethod(BRADLEY, [
			{ key: 'radius', label: 'Window Radius', min: 2, max: 200, step: 1, default: 40 },
			{ key: 'k', label: 'Threshold Below Mean (%)', min: 0, max: 50, step: 1, default: 15 },
			{ key: 'invert', label: 'Invert (white on black)', kind: 'checkbox', default: 0 }
		]),
		...forMethod(FCM, [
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
		])
	],
	// Shader methods.
	filter: (settings) => {
		const m = method(settings);
		const own = methodSettings(settings, m);
		if (m === ADAPTIVE) {
			return adaptiveMeanFilters({
				radius: own.radius,
				offset: own.offset,
				contrast: own.contrast,
				hardness: own.hardness,
				invert: own.invert
			});
		}
		return globalThresholdFilter(own.threshold);
	},
	// CPU methods.
	usesCompute: (settings) => method(settings).value >= SAUVOLA.value,
	compute: (input, settings, signal) => {
		const m = method(settings);
		const own = methodSettings(settings, m);
		if (m === FCM) return runCpuAlgorithm('fuzzyCMeans', input, own, signal);
		return runCpuAlgorithm(
			'localThreshold',
			input,
			{
				method: m === SAUVOLA ? 0 : m === NIBLACK ? 1 : 2,
				radius: own.radius,
				k: m === BRADLEY ? own.k / 100 : own.k,
				invert: own.invert
			},
			signal
		);
	},
	isNoop: () => false
};

export default definition;
