import { m as msg } from '../../i18n';
import type { EffectDefinition } from '../types';
import { runCpuAlgorithm } from '../cpu/run';
import { forMethod, methodSettings } from '../methodParams';

// Region segmentation: three CPU (Web Worker) segmenters behind one window,
// switched with the Method tabs. Each method's sliders carry a prefix in the
// shared settings (fz_ / em_ / hh_) so switching keeps every method's values;
// compute() strips it before handing the settings to the worker. Tab labels
// are short (the window is narrow); the full names are below.
//   Felzenszwalb–Huttenlocher graph segmentation      ../cpu/felzenszwalb.ts
//   Edge extension + adaptive region merging (Wang et al., JVCIR 2025)  ../cpu/edgeMerge.ts
//   Hierarchical histogram thresholds (HHTS, Chang et al., CVPR 2024)   ../cpu/hhts.ts

const METHODS = [
	{ value: 0, label: msg.felzenszwalb(), algorithm: 'felzenszwalb', prefix: 'fz_' },
	{ value: 1, label: msg.edge_merge(), algorithm: 'edgeMerge', prefix: 'em_' },
	{ value: 2, label: 'HHTS', algorithm: 'hhts', prefix: 'hh_' }
] as const;

const definition: EffectDefinition = {
	label: msg.region_segmentation(),
	icon: '🧩',
	params: [
		{
			key: 'method',
			label: msg.method(),
			kind: 'tabs',
			default: 0,
			options: METHODS.map(({ value, label }) => ({ value, label }))
		},
		...forMethod(METHODS[0], [
			{ key: 'k', label: msg.scale_k(), min: 10, max: 3000, step: 10, default: 300 },
			{ key: 'sigma', label: msg.smoothing(), min: 0, max: 3, step: 0.1, default: 0.8 },
			{ key: 'minSize', label: msg.min_segment_size_px(), min: 0, max: 5000, step: 10, default: 50 },
			{ key: 'mergeThin', label: msg.merge_thin_edge_slivers(), kind: 'checkbox', default: 1 }
		]),
		...forMethod(METHODS[1], [
			{ key: 'superpixels', label: msg.superpixels_slic(), min: 20, max: 5000, step: 10, default: 800 },
			{ key: 'compactness', label: msg.compactness(), min: 1, max: 40, step: 1, default: 10 },
			{ key: 'edgeSensitivity', label: msg.edge_sensitivity(), min: 0, max: 100, step: 1, default: 50 },
			{ key: 'extension', label: msg.contour_extension_px(), min: 0, max: 60, step: 1, default: 20 },
			{ key: 'mergeScale', label: msg.merge_scale_0_off(), min: 0, max: 2000, step: 10, default: 300 },
			{ key: 'texture', label: msg.texture_weight(), min: 0, max: 4, step: 0.1, default: 1 },
			{ key: 'minSize', label: msg.min_region_size_px(), min: 0, max: 5000, step: 10, default: 50 }
		]),
		...forMethod(METHODS[2], [
			{ key: 'superpixels', label: msg.segments_0_auto(), min: 0, max: 5000, step: 10, default: 500 },
			{ key: 'bins', label: msg.histogram_bins(), min: 4, max: 64, step: 1, default: 32 },
			{ key: 'minSize', label: msg.min_segment_size_px(), min: 4, max: 2000, step: 1, default: 64 },
			{ key: 'rgb', label: msg.use_rgb_channels(), kind: 'checkbox', default: 1 },
			{ key: 'hsv', label: msg.use_hsv_channels(), kind: 'checkbox', default: 1 },
			{ key: 'lab', label: msg.use_lab_channels(), kind: 'checkbox', default: 1 },
			{ key: 'blur', label: msg.pre_blur_3_x_3(), kind: 'checkbox', default: 0 }
		]),
		// Shared by all methods.
		{
			key: 'output',
			label: msg.output(),
			kind: 'select',
			default: 0,
			options: [
				{ value: 0, label: msg.mean_colour() },
				{ value: 1, label: msg.random_colours() },
				{ value: 2, label: msg.mean_colour_outlines() },
				{ value: 3, label: msg.outlines_on_image() }
			]
		},
		{ key: 'boundaryColor', label: msg.outline_colour(), kind: 'color', default: 0xff3b30 }
	],
	filter: () => [],
	isNoop: () => false,
	compute: (input, settings, signal) => {
		const method = METHODS.find((m) => m.value === settings.method) ?? METHODS[0];
		const own = methodSettings(settings, method, ['output', 'boundaryColor']);
		return runCpuAlgorithm(method.algorithm, input, own, signal);
	}
};

export default definition;
