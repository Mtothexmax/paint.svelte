// Layer: ai (app bridge). AI upscaling of the whole document: every raster
// layer runs through the chosen model (tiled), text layers are scaled
// normally, and the document grows in ONE undoable step (like Image > Resize).
//
// Reuses the background-removal plumbing: backend detection, the bundled ORT
// WASM runtime, the byte-progress downloader and its error type.

import { m } from '../../i18n';
import * as ort from 'onnxruntime-web';
import { documentRegistry } from '../../core/document/registry';
import type { SurfaceId } from '../../core/layers/Layer';
import { getEditorRenderer } from '../../render/EditorRenderer';
import { extractStraightCanvas } from '../../render/readback';
import { resizeImageWithSurfaces } from '../../render/resize';
import { finishFloatingMove } from '../../state/moveTransform';
import { showNotice } from '../../state/ui';
import { configureWasm, detectBackend, downloadModelBytes } from '../background-removal/model-loader';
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

const backendName = (b: InferenceBackend | null) => {
	if (b === 'webgpu') return m.gpu_webgpu();
	const threads = cpuThreadCount();
	return threads === 1 ? m.cpu_1_thread() : m.cpu_threads({ threads });
};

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
	if (isStale?.()) throw new BackgroundRemovalError('aborted', m.cancelled());
}

async function ensureBytes(
	model: UpscaleModel,
	onProgress: (loaded: number, total: number | null) => void,
	signal: AbortSignal
): Promise<{ bytes: ArrayBuffer; fromCache: boolean }> {
	const cached = await getCachedModel(CACHE_NS, model);
	if (cached) return { bytes: cached, fromCache: true };
	// Size + SHA-256 are checked inside downloadModelBytes.
	const bytes = await downloadModelBytes(model, (p) => onProgress(p.loadedBytes, p.totalBytes), signal);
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
			m.could_not_start_the_model_on({ backend: backend === 'webgpu' ? 'WebGPU' : m.the_cpu(), message: err instanceof Error ? err.message : m.unknown_error() })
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
	if (!doc) throw new BackgroundRemovalError('empty-source', m.no_document_is_open());
	if (doc.width * scale > MAX_OUTPUT_SIDE || doc.height * scale > MAX_OUTPUT_SIDE) {
		throw new BackgroundRemovalError(
			'empty-source',
			m.the_result_would_exceed_px_per_side_reduce({ max: MAX_OUTPUT_SIDE })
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
	finishFloatingMove();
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
					layers.length > 1 ? m.layer_tile({ li: li + 1, layers: layers.length, done, value: n }) : m.tile({ done, value: n })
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

	resizeImageWithSurfaces(renderer, doc.width * scale, doc.height * scale, m.ai_upscale_x({ scale }), (id) => created.get(id) ?? null);
	report('done', backend, fromCache, 1);
	const seconds = ((performance.now() - startedAt) / 1000).toFixed(1);
	console.info(
		`[upscale] ${model.id} ×${scale} → ${doc.width}×${doc.height} in ${seconds} s on ${backendName(backend)}` +
			(fallbackReason ? ` (WebGPU failed: ${fallbackReason})` : '')
	);
	showNotice(
		m.upscaled_x_to_x_in_s_on_the({ scale, width: doc.width, height: doc.height, seconds, backend: backendName(backend) }) +
			(fallbackReason ? m.webgpu_failed_so_the_cpu_was_used() : '.'),
		fallbackReason ? 'error' : 'info'
	);
}
