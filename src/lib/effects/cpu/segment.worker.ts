// Layer: effects/cpu (Web Worker). Runs the CPU segmentation algorithms off
// the main thread. Pure computation — no Pixi, no DOM.

import { felzenszwalb } from './felzenszwalb';
import { fuzzyCMeans } from './fuzzyCMeans';
import { removeDocShadows } from './docShadow';
import type { WorkerRequest, WorkerResponse } from './protocol';

self.onmessage = (e: MessageEvent<WorkerRequest>) => {
	const { id, algorithm, width, height, settings } = e.data;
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
