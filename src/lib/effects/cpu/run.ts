// Layer: effects/cpu. Main-thread client of the segmentation worker.
//
// One worker is kept warm between runs. Aborting a run TERMINATES the worker
// (the algorithms are tight loops that never yield, so that is the only way
// to actually stop them) and the next run starts a fresh one.

import { getLocale } from '../../i18n';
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

/**
 * Runs a LOCAL algorithm (output pixel depends only on input within
 * `overlap` rows) in parallel: the image is cut into horizontal strips with
 * `overlap` extra rows on each side, every strip goes to its own fresh worker,
 * and the strip centres are stitched back together. Aborting terminates all.
 */
export function runCpuParallel(
	algorithm: CpuAlgorithm,
	input: CpuImage,
	settings: EffectSettings,
	signal: AbortSignal,
	overlap: number
): Promise<Uint8ClampedArray> {
	if (signal.aborted) return Promise.reject(abortError());
	const { width: w, height: h } = input;
	const cores = typeof navigator !== 'undefined' ? navigator.hardwareConcurrency || 4 : 4;
	// Strips no thinner than ~2× the overlap, so the duplicated work stays small.
	const strips = Math.max(1, Math.min(cores - 1 || 1, 12, Math.floor(h / Math.max(64, overlap * 2))));
	const rowsPer = Math.ceil(h / strips);
	const workers: Worker[] = [];
	return new Promise((resolve, reject) => {
		let done = false;
		const finish = (err: Error | null, out?: Uint8ClampedArray) => {
			if (done) return;
			done = true;
			signal.removeEventListener('abort', onAbort);
			for (const wk of workers) wk.terminate();
			if (err) reject(err);
			else resolve(out!);
		};
		const onAbort = () => finish(abortError());
		signal.addEventListener('abort', onAbort, { once: true });
		const out = new Uint8ClampedArray(w * h * 4);
		let remaining = strips;
		for (let s = 0; s < strips; s++) {
			const y0 = s * rowsPer;
			const y1 = Math.min(h, y0 + rowsPer);
			if (y0 >= y1) {
				remaining--;
				continue;
			}
			const a = Math.max(0, y0 - overlap);
			const b = Math.min(h, y1 + overlap);
			const wk = new Worker(new URL('./segment.worker.ts', import.meta.url), { type: 'module' });
			workers.push(wk);
			wk.onmessage = (e: MessageEvent<WorkerResponse>) => {
				if (e.data.error !== undefined) return finish(new Error(e.data.error));
				const part = new Uint8ClampedArray(e.data.pixels!);
				out.set(part.subarray((y0 - a) * w * 4, (y1 - a) * w * 4), y0 * w * 4);
				wk.terminate();
				if (--remaining === 0) finish(null, out);
			};
			wk.onerror = (e) => finish(new Error(e.message || 'Worker failed'));
			const buffer = input.pixels.slice(a * w * 4, b * w * 4).buffer;
			const mask = input.mask ? input.mask.slice(a * w, b * w).buffer : undefined;
			const msg: WorkerRequest = { id: s, algorithm, pixels: buffer, width: w, height: b - a, mask, settings: { ...settings }, locale: getLocale() };
			wk.postMessage(msg, mask ? [buffer, mask] : [buffer]);
		}
		if (remaining === 0) finish(null, out);
	});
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
		const mask = input.mask ? input.mask.slice().buffer : undefined;
		const msg: WorkerRequest = {
			id,
			algorithm,
			pixels: buffer,
			width: input.width,
			height: input.height,
			mask,
			settings: { ...settings },
			locale: getLocale()
		};
		w.postMessage(msg, mask ? [buffer, mask] : [buffer]);
	});
}
