// Layer: effects/cpu (Web Worker). Runs the CPU algorithms (segmentation, BM3D) off
// the main thread. Pure computation — no Pixi, no DOM.

import { useLocale } from '../../i18n';
import { felzenszwalb } from './felzenszwalb';
import { fuzzyCMeans } from './fuzzyCMeans';
import { removeDocShadows } from './docShadow';
import { hhts, type HhtsOptions } from './hhts';
import { edgeMerge, type EdgeMergeOptions } from './edgeMerge';
import { bm3d, type Bm3dOptions } from './bm3d';
import { contentAwareFill, type ContentAwareOptions } from './contentAwareFill';
import { localThreshold, type LocalThresholdOptions } from './localThreshold';
import { claheHistograms, type ClaheGrid } from './clahe';
import { floydSteinberg, type FloydSteinbergOptions } from './floydSteinberg';
import { median, type MedianOptions } from './median';
import { reduceNoise, type ReduceNoiseOptions } from './reduceNoise';
import type { WorkerRequest, WorkerResponse } from './protocol';

self.onmessage = (e: MessageEvent<WorkerRequest>) => {
	const { id, algorithm, width, height, settings, locale } = e.data;
	useLocale(locale);
	const src = new Uint8ClampedArray(e.data.pixels);
	try {
		let out: Uint8ClampedArray;
		if (algorithm === 'felzenszwalb') {
			out = felzenszwalb(src, width, height, {
				sigma: settings.sigma,
				k: settings.k,
				minSize: settings.minSize,
				output: settings.output,
				boundaryColor: settings.boundaryColor,
				mergeThin: settings.mergeThin ?? 1
			});
		} else if (algorithm === 'hhts') {
			// Settings keys match the option names (see segmentation/hhts.ts).
			out = hhts(src, width, height, settings as unknown as HhtsOptions);
		} else if (algorithm === 'edgeMerge') {
			out = edgeMerge(src, width, height, settings as unknown as EdgeMergeOptions);
		} else if (algorithm === 'contentAwareFill') {
			const mask = e.data.mask ? new Uint8Array(e.data.mask) : undefined;
			out = contentAwareFill(src, mask, width, height, settings as unknown as ContentAwareOptions);
		} else if (algorithm === 'bm3d') {
			out = bm3d(src, width, height, settings as unknown as Bm3dOptions);
		} else if (algorithm === 'floydSteinberg') {
			out = floydSteinberg(src, width, height, settings as unknown as FloydSteinbergOptions);
		} else if (algorithm === 'median') {
			out = median(src, width, height, settings as unknown as MedianOptions);
		} else if (algorithm === 'reduceNoise') {
			out = reduceNoise(src, width, height, settings as unknown as ReduceNoiseOptions);
		} else if (algorithm === 'claheHistograms') {
			out = new Uint8ClampedArray(claheHistograms(src, width, height, settings as unknown as ClaheGrid).buffer);
		} else if (algorithm === 'localThreshold') {
			out = localThreshold(src, width, height, settings as unknown as LocalThresholdOptions);
		} else if (algorithm === 'docShadow') {
			out = removeDocShadows(src, width, height, {
				dilateRadius: settings.dilateRadius,
				medianRadius: settings.medianRadius,
				normalize: settings.normalize
			});
		} else {
			out = fuzzyCMeans(src, width, height, {
				clusters: settings.clusters,
				fuzziness: settings.fuzziness,
				noise: settings.noise,
				smoothing: settings.smoothing,
				output: settings.output
			});
		}
		const res: WorkerResponse = { id, pixels: out.buffer as ArrayBuffer };
		(self as unknown as Worker).postMessage(res, [out.buffer as ArrayBuffer]);
	} catch (err) {
		const res: WorkerResponse = { id, error: err instanceof Error ? err.message : String(err) };
		(self as unknown as Worker).postMessage(res);
	}
};
