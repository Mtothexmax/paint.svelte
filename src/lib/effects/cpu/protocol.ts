// Layer: effects/cpu. Messages between run.ts and segment.worker.ts.

export type CpuAlgorithm = 'felzenszwalb' | 'fuzzyCMeans' | 'docShadow';

export interface WorkerRequest {
	id: number;
	algorithm: CpuAlgorithm;
	/** Straight RGBA8, transferred. */
	pixels: ArrayBuffer;
	width: number;
	height: number;
	settings: Record<string, number>;
}

export interface WorkerResponse {
	id: number;
	/** Straight RGBA8 result, transferred. */
	pixels?: ArrayBuffer;
	error?: string;
}
