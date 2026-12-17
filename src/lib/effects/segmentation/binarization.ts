import { m as msg } from '../../i18n';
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

const GLOBAL: MethodSpec = { value: 0, label: msg.global(), title: msg.global_threshold(), prefix: 'gt_' };
const ADAPTIVE: MethodSpec = { value: 1, label: msg.adaptive(), title: msg.adaptive_local_mean(), prefix: 'ad_' };
const SAUVOLA: MethodSpec = { value: 2, label: msg.sauvola(), title: msg.sauvola_local_mean_deviation(), prefix: 'sv_' };
const NIBLACK: MethodSpec = { value: 3, label: msg.niblack(), title: msg.niblack_local_mean_deviation(), prefix: 'nb_' };
const BRADLEY: MethodSpec = { value: 5, label: msg.bradley(), title: msg.bradley_roth_local_mean(), prefix: 'br_' };
const FCM: MethodSpec = { value: 4, label: 'FCM', title: msg.fuzzy_c_means_segmentation(), prefix: 'fc_' };
// (values are stored settings: new methods get new values, the tab order is the array order)
const METHODS = [GLOBAL, ADAPTIVE, SAUVOLA, NIBLACK, BRADLEY, FCM];

const method = (s: EffectSettings) => METHODS.find((m) => m.value === s.method) ?? GLOBAL;

const definition: EffectDefinition = {
	label: msg.binarization(),
	icon: '◐',
	params: [
		{
			key: 'method',
			label: msg.method(),
			kind: 'tabs',
			default: 0,
			options: METHODS.map(({ value, label, title }) => ({ value, label, title }))
		},
		...forMethod(GLOBAL, [
			{
				key: 'threshold',
				label: msg.threshold(),
				min: 0,
				max: 255,
				step: 1,
				default: 128,
				gradient: 'linear-gradient(90deg, #000 0%, #fff 100%)'
			}
		]),
		...forMethod(ADAPTIVE, [
			{ key: 'radius', label: msg.neighbourhood_radius(), min: 2, max: 96, step: 1, default: 20 },
			{ key: 'offset', label: msg.threshold_offset(), min: -30, max: 50, step: 1, default: 8 },
			{ key: 'contrast', label: msg.contrast(), min: 1, max: 100, step: 1, default: 25 },
			{ key: 'hardness', label: msg.hardness_2(), min: 0, max: 100, step: 1, default: 100 },
			{ key: 'invert', label: msg.invert_white_on_black(), kind: 'checkbox', default: 0 }
		]),
		...forMethod(SAUVOLA, [
			{ key: 'radius', label: msg.window_radius(), min: 2, max: 100, step: 1, default: 15 },
			{ key: 'k', label: msg.sensitivity_k(), min: 0.05, max: 0.8, step: 0.01, default: 0.34 },
			{ key: 'invert', label: msg.invert_white_on_black(), kind: 'checkbox', default: 0 }
		]),
		...forMethod(NIBLACK, [
			{ key: 'radius', label: msg.window_radius(), min: 2, max: 100, step: 1, default: 15 },
			{ key: 'k', label: msg.sensitivity_k(), min: -1, max: 0.5, step: 0.01, default: -0.2, centerTick: true },
			{ key: 'invert', label: msg.invert_white_on_black(), kind: 'checkbox', default: 0 }
		]),
		...forMethod(BRADLEY, [
			{ key: 'radius', label: msg.window_radius(), min: 2, max: 200, step: 1, default: 40 },
			{ key: 'k', label: msg.threshold_below_mean(), min: 0, max: 50, step: 1, default: 15 },
			{ key: 'invert', label: msg.invert_white_on_black(), kind: 'checkbox', default: 0 }
		]),
		...forMethod(FCM, [
			{ key: 'clusters', label: msg.clusters(), min: 2, max: 8, step: 1, default: 2 },
			{ key: 'noise', label: msg.noise_suppression(), min: 0, max: 100, step: 1, default: 50 },
			{ key: 'smoothing', label: msg.markov_smoothing(), min: 0, max: 100, step: 1, default: 40 },
			{ key: 'fuzziness', label: msg.fuzziness_m(), min: 1.1, max: 4, step: 0.1, default: 2 },
			{
				key: 'output',
				label: msg.output(),
				kind: 'select',
				default: 0,
				options: [
					{ value: 0, label: msg.even_steps_black_white() },
					{ value: 1, label: msg.cluster_brightness() },
					{ value: 2, label: msg.mean_colour() }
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
