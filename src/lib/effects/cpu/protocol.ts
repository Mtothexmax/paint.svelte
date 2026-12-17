// Layer: effects/cpu. Messages between run.ts and segment.worker.ts.

export type CpuAlgorithm = 'felzenszwalb' | 'fuzzyCMeans' | 'docShadow' | 'hhts' | 'edgeMerge' | 'bm3d' | 'contentAwareFill' | 'localThreshold' | 'claheHistograms' | 'floydSteinberg';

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
}

export interface WorkerResponse {
	id: number;
	/** Straight RGBA8 result (claheHistograms: its counts), transferred. */
	pixels?: ArrayBuffer;
	error?: string;
}
