// Layer: effects/cpu. Main-thread client of the segmentation worker.
//
// One worker is kept warm between runs. Aborting a run TERMINATES the worker
// (the algorithms are tight loops that never yield, so that is the only way
// to actually stop them) and the next run starts a fresh one.

import type { CpuImage, EffectSettings } from '../types';
import type { CpuAlgorithm, WorkerRequest, WorkerResponse } from './protocol';

let worker: Worker | null = null;
let nextId = 1;
const pending = new Map<number, { resolve: (p: Uint8ClampedArray) => void; reject: (e: Error) => void }>();

function getWorker(): Worker {
	if (worker) return worker;
	const w = new Worker(new URL('./segment.worker.ts', import.meta.url), { type: 'module' });
	w.onmessage = (e: MessageEvent<WorkerResponse>) => {
		const job = pending.get(e.data.id);
		if (!job) return;
		pending.delete(e.data.id);
		if (e.data.error !== undefined) job.reject(new Error(e.data.error));
		else job.resolve(new Uint8ClampedArray(e.data.pixels!));
	};
	w.onerror = (e) => {
		const err = new Error(e.message || 'Worker failed');
		for (const job of pending.values()) job.reject(err);
		pending.clear();
		w.terminate();
		if (worker === w) worker = null;
	};
	worker = w;
	return w;
}

function abortError(): Error {
	return new DOMException('Aborted', 'AbortError');
}

/** Runs `algorithm` on a COPY of the input pixels in the worker. */
export function runCpuAlgorithm(
	algorithm: CpuAlgorithm,
	input: CpuImage,
	settings: EffectSettings,
	signal: AbortSignal
): Promise<Uint8ClampedArray> {
	if (signal.aborted) return Promise.reject(abortError());
	return new Promise((resolve, reject) => {
		const id = nextId++;
		const w = getWorker();
		const onAbort = () => {
			if (!pending.has(id)) return;
			pending.delete(id);
			// Stop the computation; other queued jobs (none in practice) fail.
			for (const job of pending.values()) job.reject(abortError());
			pending.clear();
			w.terminate();
			if (worker === w) worker = null;
			reject(abortError());
		};
		signal.addEventListener('abort', onAbort, { once: true });
		pending.set(id, {
			resolve: (p) => {
				signal.removeEventListener('abort', onAbort);
				resolve(p);
			},
			reject: (e) => {
				signal.removeEventListener('abort', onAbort);
				reject(e);
			}
		});
		const buffer = input.pixels.slice().buffer;
		const msg: WorkerRequest = {
			id,
			algorithm,
			pixels: buffer,
			width: input.width,
			height: input.height,
			settings: { ...settings }
		};
		w.postMessage(msg, [buffer]);
	});
}
