import type { EffectDefinition, EffectParam, EffectSettings } from '../types';
import { runCpuAlgorithm } from '../cpu/run';

// Region segmentation: three CPU (Web Worker) segmenters behind one window,
// switched with the Method tabs. Each method's sliders carry a prefix in the
// shared settings (fz_ / em_ / hh_) so switching keeps every method's values;
// compute() strips it before handing the settings to the worker. Tab labels
// are short (the window is narrow); the full names are below.
//   Felzenszwalb–Huttenlocher graph segmentation      ../cpu/felzenszwalb.ts
//   Edge extension + adaptive region merging (Wang et al., JVCIR 2025)  ../cpu/edgeMerge.ts
//   Hierarchical histogram thresholds (HHTS, Chang et al., CVPR 2024)   ../cpu/hhts.ts

const METHODS = [
	{ value: 0, label: 'Felzenszwalb', algorithm: 'felzenszwalb', prefix: 'fz_' },
	{ value: 1, label: 'Edge Merge', algorithm: 'edgeMerge', prefix: 'em_' },
	{ value: 2, label: 'HHTS', algorithm: 'hhts', prefix: 'hh_' }
] as const;

/** Prefixes each param's key and shows it only for its method. */
function forMethod(method: (typeof METHODS)[number], params: EffectParam[]): EffectParam[] {
	return params.map((p) => ({ ...p, key: method.prefix + p.key, showWhen: { key: 'method', values: [method.value] } }));
}

const definition: EffectDefinition = {
	label: 'Region Segmentation',
	icon: '🧩',
	params: [
		{
			key: 'method',
			label: 'Method',
			kind: 'tabs',
			default: 0,
			options: METHODS.map(({ value, label }) => ({ value, label }))
		},
		...forMethod(METHODS[0], [
			{ key: 'k', label: 'Scale (k)', min: 10, max: 3000, step: 10, default: 300 },
			{ key: 'sigma', label: 'Smoothing (σ)', min: 0, max: 3, step: 0.1, default: 0.8 },
			{ key: 'minSize', label: 'Min Segment Size (px)', min: 0, max: 5000, step: 10, default: 50 },
			{ key: 'mergeThin', label: 'Merge thin edge slivers', kind: 'checkbox', default: 1 }
		]),
		...forMethod(METHODS[1], [
			{ key: 'superpixels', label: 'Superpixels (SLIC)', min: 20, max: 5000, step: 10, default: 800 },
			{ key: 'compactness', label: 'Compactness', min: 1, max: 40, step: 1, default: 10 },
			{ key: 'edgeSensitivity', label: 'Edge Sensitivity', min: 0, max: 100, step: 1, default: 50 },
			{ key: 'extension', label: 'Contour Extension (px)', min: 0, max: 60, step: 1, default: 20 },
			{ key: 'mergeScale', label: 'Merge Scale (0 = off)', min: 0, max: 2000, step: 10, default: 300 },
			{ key: 'texture', label: 'Texture Weight', min: 0, max: 4, step: 0.1, default: 1 },
			{ key: 'minSize', label: 'Min Region Size (px)', min: 0, max: 5000, step: 10, default: 50 }
		]),
		...forMethod(METHODS[2], [
			{ key: 'superpixels', label: 'Segments (0 = auto)', min: 0, max: 5000, step: 10, default: 500 },
			{ key: 'bins', label: 'Histogram Bins', min: 4, max: 64, step: 1, default: 32 },
			{ key: 'minSize', label: 'Min Segment Size (px)', min: 4, max: 2000, step: 1, default: 64 },
			{ key: 'rgb', label: 'Use RGB channels', kind: 'checkbox', default: 1 },
			{ key: 'hsv', label: 'Use HSV channels', kind: 'checkbox', default: 1 },
			{ key: 'lab', label: 'Use Lab channels', kind: 'checkbox', default: 1 },
			{ key: 'blur', label: 'Pre-blur (3×3)', kind: 'checkbox', default: 0 }
		]),
		// Shared by all methods.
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
	compute: (input, settings, signal) => {
		const method = METHODS.find((m) => m.value === settings.method) ?? METHODS[0];
		const own: EffectSettings = { output: settings.output, boundaryColor: settings.boundaryColor };
		for (const [key, value] of Object.entries(settings)) {
			if (key.startsWith(method.prefix)) own[key.slice(method.prefix.length)] = value;
		}
		return runCpuAlgorithm(method.algorithm, input, own, signal);
	}
};

export default definition;
