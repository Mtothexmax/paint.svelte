// Layer: ai (app bridge). AI upscaling of the whole document: every raster
// layer runs through the chosen model (tiled), text layers are scaled
// normally, and the document grows in ONE undoable step (like Image > Resize).
//
// Reuses the background-removal plumbing: backend detection, the bundled ORT
// WASM runtime, the byte-progress downloader and its error type.

import * as ort from 'onnxruntime-web';
import { documentRegistry } from '../../core/document/registry';
import type { SurfaceId } from '../../core/layers/Layer';
import { getEditorRenderer } from '../../render/EditorRenderer';
import { extractStraightCanvas } from '../../render/readback';
import { resizeImageWithSurfaces } from '../../render/resize';
import { cancelFloatingMove } from '../../state/moveTransform';
import { showNotice } from '../../state/ui';
import { configureWasm, detectBackend, downloadModelBytes, sha256Hex } from '../background-removal/model-loader';
import { BackgroundRemovalError, type InferenceBackend } from '../background-removal/types';
import { getCachedModel, hasCachedModel, putCachedModel, pruneOtherRevisions } from '../modelCache';
import { MAX_OUTPUT_SIDE, UPSCALE_MODELS, type UpscaleModel, type UpscaleModelId } from './models';
import { runUpscale } from './inference';

const CACHE_NS = 'upscale';

export type UpscalePhase = 'downloading' | 'loading' | 'inferring' | 'compositing' | 'done';

export interface UpscaleProgress {
	phase: UpscalePhase;
	ratio: number | null;
	loadedBytes: number;
	totalBytes: number | null;
	backend: InferenceBackend | null;
	fromCache: boolean;
	/** While inferring: "layer i of n, tile j of m". */
	detail?: string;
	/** Set when WebGPU failed and the run continued on the CPU: why. */
	fallbackReason?: string;
	/** performance.now() when inference started (for an elapsed timer). */
	startedAt?: number;
	/** CPU backend: worker threads available to ONNX Runtime (1 unless the
	 * page is cross-origin isolated). */
	cpuThreads?: number;
}

/** Threads the WASM (CPU) backend can actually use on this page. */
function cpuThreadCount(): number {
	if (typeof crossOriginIsolated === 'undefined' || !crossOriginIsolated) return 1;
	const n = ort.env.wasm.numThreads;
	return typeof n === 'number' && n > 0 ? n : Math.min(4, navigator.hardwareConcurrency || 1);
}

const backendName = (b: InferenceBackend | null) => (b === 'webgpu' ? 'GPU (WebGPU)' : `CPU (${cpuThreadCount()} thread${cpuThreadCount() === 1 ? '' : 's'})`);

export interface UpscaleOptions {
	model: UpscaleModelId;
	/** Output scale; must be one of the model's `factors`. */
	factor: number;
	onProgress: (p: UpscaleProgress) => void;
	signal?: AbortSignal;
	isStale?: () => boolean;
}

export function hasCachedUpscaleModel(id: UpscaleModelId): Promise<boolean> {
	return hasCachedModel(CACHE_NS, UPSCALE_MODELS[id]);
}

function throwIfStale(isStale?: () => boolean): void {
	if (isStale?.()) throw new BackgroundRemovalError('aborted', 'Cancelled.');
}

async function ensureBytes(
	model: UpscaleModel,
	onProgress: (loaded: number, total: number | null) => void,
	signal: AbortSignal
): Promise<{ bytes: ArrayBuffer; fromCache: boolean }> {
	const cached = await getCachedModel(CACHE_NS, model);
	if (cached) return { bytes: cached, fromCache: true };
	const bytes = await downloadModelBytes(model, (p) => onProgress(p.loadedBytes, p.totalBytes), signal);
	if ((await sha256Hex(bytes)) !== model.sha256) {
		throw new BackgroundRemovalError(
			'integrity-mismatch',
			'Downloaded model failed its checksum — not stored, not used. Retry the download.'
		);
	}
	try {
		await putCachedModel(CACHE_NS, model, bytes);
	} catch {
		/* best-effort: the bytes still work for this session */
	}
	void pruneOtherRevisions(CACHE_NS, model);
	return { bytes, fromCache: false };
}

let resident: { session: ort.InferenceSession; backend: InferenceBackend; model: UpscaleModelId } | null = null;

export function releaseUpscaleSession(): void {
	try {
		resident?.session.release();
	} catch {
		/* ignore */
	}
	resident = null;
}

async function ensureSession(
	model: UpscaleModelId,
	bytes: ArrayBuffer,
	backend: InferenceBackend
): Promise<ort.InferenceSession> {
	if (resident && resident.backend === backend && resident.model === model) return resident.session;
	releaseUpscaleSession();
	configureWasm();
	try {
		const session = await ort.InferenceSession.create(bytes, {
			executionProviders: [backend],
			graphOptimizationLevel: 'all'
		});
		resident = { session, backend, model };
		return session;
	} catch (err) {
		throw new BackgroundRemovalError(
			'session-failed',
			`Could not start the model on ${backend === 'webgpu' ? 'WebGPU' : 'the CPU'} (${err instanceof Error ? err.message : 'unknown error'}).`
		);
	}
}

/** Full pipeline: weights (cache / download) → session (WebGPU, CPU
 * fallback) → every raster layer ×2 → document resized in one history step. */
export async function upscaleDocument(opts: UpscaleOptions): Promise<void> {
	const { onProgress, signal, isStale } = opts;
	const model = UPSCALE_MODELS[opts.model];
	const scale = model.factors.includes(opts.factor) ? opts.factor : model.factors[0];
	const doc = documentRegistry.active;
	if (!doc) throw new BackgroundRemovalError('empty-source', 'No document is open.');
	if (doc.width * scale > MAX_OUTPUT_SIDE || doc.height * scale > MAX_OUTPUT_SIDE) {
		throw new BackgroundRemovalError(
			'empty-source',
			`The result would exceed ${MAX_OUTPUT_SIDE} px per side. Reduce the image size first.`
		);
	}
	const total = model.byteSize;
	const detected = (await detectBackend()).backend;
	throwIfStale(isStale);

	let fallbackReason: string | undefined;
	let startedAt: number | undefined;
	const report = (
		phase: UpscalePhase,
		backend: InferenceBackend | null,
		fromCache: boolean,
		ratio: number | null = null,
		loaded = total,
		detail?: string
	) =>
		onProgress({
			phase,
			ratio,
			loadedBytes: loaded,
			totalBytes: total,
			backend,
			fromCache,
			detail,
			fallbackReason,
			startedAt,
			cpuThreads: cpuThreadCount()
		});

	const { bytes, fromCache } = await ensureBytes(
		model,
		(loaded, t) => report('downloading', null, false, t ? Math.min(1, loaded / t) : null, loaded),
		signal ?? new AbortController().signal
	);
	throwIfStale(isStale);
	report('loading', detected, fromCache);

	const renderer = getEditorRenderer();
	cancelFloatingMove();
	const docId = doc.id;
	const layers = doc.layers.filter((l) => l.kind === 'raster' && renderer.surfaces.has(l.surfaceId));
	const created = new Map<string, SurfaceId>();
	const stale = () => !!isStale?.() || documentRegistry.active?.id !== docId;

	let backend = detected;
	startedAt = performance.now();
	try {
		for (let li = 0; li < layers.length; li++) {
			const layer = layers[li];
			const source = extractStraightCanvas(renderer, renderer.surfaces.getTexture(layer.surfaceId));
			const onTile = (done: number, n: number) =>
				report(
					'inferring',
					backend,
					fromCache,
					(li + done / n) / layers.length,
					total,
					layers.length > 1 ? `layer ${li + 1}/${layers.length}, tile ${done}/${n}` : `tile ${done}/${n}`
				);
			let canvas: HTMLCanvasElement;
			try {
				canvas = await runUpscale(await ensureSession(model.id, bytes, backend), model, source, scale, onTile, stale);
			} catch (err) {
				// A GPU that cannot build or run the graph gets one transparent CPU retry.
				const retry =
					backend === 'webgpu' &&
					err instanceof BackgroundRemovalError &&
					(err.code === 'session-failed' || err.code === 'inference-failed');
				if (!retry) throw err;
				fallbackReason = err instanceof Error ? err.message : String(err);
				console.warn('[upscale] WebGPU failed, continuing on the CPU:', fallbackReason);
				backend = 'wasm';
				canvas = await runUpscale(await ensureSession(model.id, bytes, backend), model, source, scale, onTile, stale);
			}
			throwIfStale(stale);
			report('compositing', backend, fromCache, (li + 1) / layers.length);
			const bitmap = await createImageBitmap(canvas);
			created.set(layer.id, renderer.surfaces.createFromBitmap(bitmap));
			bitmap.close();
		}
		throwIfStale(stale);
	} catch (err) {
		for (const id of created.values()) renderer.surfaces.dispose(id);
		throw err;
	}

	resizeImageWithSurfaces(renderer, doc.width * scale, doc.height * scale, `AI Upscale ×${scale}`, (id) => created.get(id) ?? null);
	report('done', backend, fromCache, 1);
	const seconds = ((performance.now() - startedAt) / 1000).toFixed(1);
	console.info(
		`[upscale] ${model.id} ×${scale} → ${doc.width}×${doc.height} in ${seconds} s on ${backendName(backend)}` +
			(fallbackReason ? ` (WebGPU failed: ${fallbackReason})` : '')
	);
	showNotice(
		`Upscaled ×${scale} to ${doc.width} × ${doc.height} in ${seconds} s on the ${backendName(backend)}` +
			(fallbackReason ? ' — WebGPU failed, so the CPU was used.' : '.'),
		fallbackReason ? 'error' : 'info'
	);
}
