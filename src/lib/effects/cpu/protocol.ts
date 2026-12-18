// Layer: effects/cpu. Messages between run.ts and segment.worker.ts.

import type { Locale } from '../../i18n';

export type CpuAlgorithm = 'felzenszwalb' | 'fuzzyCMeans' | 'docShadow' | 'hhts' | 'edgeMerge' | 'bm3d' | 'contentAwareFill' | 'localThreshold' | 'claheHistograms' | 'floydSteinberg' | 'median' | 'reduceNoise';

export interface WorkerRequest {
	id: number;
	algorithm: CpuAlgorithm;
	/** Straight RGBA8, transferred. */
	pixels: ArrayBuffer;
	width: number;
	height: number;
	/** Optional selection coverage (1 byte per pixel), transferred. */
	mask?: ArrayBuffer;
	settings: Record<string, number>;
	/** The app's language: a worker cannot look it up itself. */
	locale: Locale;
}

export interface WorkerResponse {
	id: number;
	/** Straight RGBA8 result (claheHistograms: its counts), transferred. */
	pixels?: ArrayBuffer;
	error?: string;
}
