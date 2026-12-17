// Layer: ai (app bridge). Removes shadows / uneven lighting from a document
// photo on the given layer and commits the result as a NEW layer above it —
// the source layer is never modified (non-destructive, undoable).
//
// Reuses the background-removal plumbing: backend detection, the bundled ORT
// WASM runtime, the byte-progress downloader and its error type.

import { m } from '../../i18n';
import * as ort from 'onnxruntime-web';
import { documentRegistry } from '../../core/document/registry';
import { createRasterLayer } from '../../core/layers/Layer';
import { getEditorRenderer } from '../../render/EditorRenderer';
import { extractStraightCanvas } from '../../render/readback';
import { finishFloatingMove } from '../../state/moveTransform';
import { showNotice } from '../../state/ui';
import { configureWasm, detectBackend, downloadModelBytes } from '../background-removal/model-loader';
import { BackgroundRemovalError, type InferenceBackend } from '../background-removal/types';
import { DOC_SHADOW_MODEL, QUALITY_LONG_SIDE, type DocShadowQuality } from './models';
import { getCachedDocShadowModel, putCachedDocShadowModel, pruneStaleDocShadowRevisions } from './cache';
import { runDocShadow } from './inference';
import { surfaceEntry } from '../../render/surfaceHistory';

export type DocShadowPhase = 'downloading' | 'loading' | 'inferring' | 'compositing' | 'done';

export interface DocShadowProgress {
	phase: DocShadowPhase;
	ratio: number | null;
	loadedBytes: number;
	totalBytes: number | null;
	backend: InferenceBackend | null;
	fromCache: boolean;
}

export interface RemoveDocShadowOptions {
	quality: DocShadowQuality;
	/** Lift the (evenly lit) paper tone to white for a scanned look. */
	whitenPaper?: boolean;
	onProgress: (p: DocShadowProgress) => void;
	signal?: AbortSignal;
	isStale?: () => boolean;
}

function throwIfStale(isStale?: () => boolean): void {
	if (isStale?.()) throw new BackgroundRemovalError('aborted', m.cancelled());
}

// --- model bytes + session ------------------------------------------------

async function ensureBytes(
	onProgress: (loaded: number, total: number | null) => void,
	signal: AbortSignal,
	onCacheHit: () => void
): Promise<{ bytes: ArrayBuffer; fromCache: boolean }> {
	const model = DOC_SHADOW_MODEL;
	const cached = await getCachedDocShadowModel(model);
	if (cached) {
		onCacheHit();
		return { bytes: cached, fromCache: true };
	}
	// Size + SHA-256 are checked inside downloadModelBytes.
	const bytes = await downloadModelBytes(model, (p) => onProgress(p.loadedBytes, p.totalBytes), signal);
	try {
		await putCachedDocShadowModel(model, bytes);
	} catch {
		/* best-effort: the bytes still work for this session */
	}
	void pruneStaleDocShadowRevisions(model);
	return { bytes, fromCache: false };
}

function isMobileDevice(): boolean {
	return typeof navigator !== 'undefined' && /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent);
}

let resident: { session: ort.InferenceSession; backend: InferenceBackend } | null = null;

/** Frees the resident session (dialog teardown / memory). */
export function releaseDocShadowSession(): void {
	try {
		resident?.session.release();
	} catch {
		/* ignore */
	}
	resident = null;
}

async function ensureSession(bytes: ArrayBuffer, backend: InferenceBackend): Promise<{ session: ort.InferenceSession; backend: InferenceBackend }> {
	if (resident && resident.backend === backend) return resident;
	releaseDocShadowSession();
	configureWasm();
	try {
		const session = await ort.InferenceSession.create(bytes, {
			executionProviders: [backend],
			graphOptimizationLevel: 'all'
		});
		resident = { session, backend };
		return resident;
	} catch (err) {
		throw new BackgroundRemovalError(
			'session-failed',
			m.could_not_start_the_model_on({ backend: backend === 'webgpu' ? 'WebGPU' : m.the_cpu(), message: err instanceof Error ? err.message : m.unknown_error() })
		);
	}
}

// --- layer in / layer out ---------------------------------------------------

function readSourceCanvas(layerId: string): { canvas: HTMLCanvasElement; layerName: string } {
	const doc = documentRegistry.active;
	if (!doc) throw new BackgroundRemovalError('empty-source', m.no_document_is_open());
	const layer = doc.layers.find((l) => l.id === layerId) ?? doc.activeLayer;
	if (!layer) throw new BackgroundRemovalError('empty-source', m.no_layer_is_selected());
	const renderer = getEditorRenderer();
	if (!renderer.surfaces.has(layer.surfaceId)) {
		throw new BackgroundRemovalError('empty-source', m.the_source_layer_has_no_pixels());
	}
	// Live effects included: the result matches what the canvas shows.
	const tex = renderer.exportTextureFor(layer) ?? renderer.surfaces.getTexture(layer.surfaceId);
	return { canvas: extractStraightCanvas(renderer, tex), layerName: layer.name };
}

function commitResultLayer(bitmap: ImageBitmap, sourceLayerId: string, backend: InferenceBackend): void {
	const doc = documentRegistry.active;
	if (!doc) {
		bitmap.close();
		return;
	}
	finishFloatingMove();
	const renderer = getEditorRenderer();
	const surfaceId = renderer.surfaces.createFromBitmap(bitmap);
	bitmap.close();
	const layer = createRasterLayer(surfaceId, m.shadows_removed());
	const srcIndex = doc.indexOfLayer(sourceLayerId);
	const index = srcIndex >= 0 ? srcIndex + 1 : doc.layers.length;
	const prevActive = doc.activeLayerId;

	doc.insertLayer(layer, index);
	doc.setActiveLayer(layer.id);
	renderer.rebuildActiveLayers();
	doc.setDirty(true);
	documentRegistry.notifyChange(doc);

	doc.history.push(surfaceEntry(renderer.surfaces, doc, {
		label: m.remove_document_shadows({ backend: backend === 'webgpu' ? 'WebGPU' : 'CPU' }),
		swaps: [{ before: null, after: surfaceId }],
		undo: () => {
			doc.removeLayer(layer.id);
			if (doc.layers.some((l) => l.id === prevActive)) doc.setActiveLayer(prevActive);
			renderer.rebuildActiveLayers();
			documentRegistry.notifyChange(doc);
		},
		redo: () => {
			doc.insertLayer(layer, Math.min(index, doc.layers.length));
			doc.setActiveLayer(layer.id);
			renderer.rebuildActiveLayers();
			documentRegistry.notifyChange(doc);
		}
	}));
}

/**
 * Full pipeline: source layer → model bytes (cache / download) → session
 * (WebGPU, CPU fallback) → shadow-free pixels → new layer above the source.
 */
export async function removeDocumentShadows(layerId: string, opts: RemoveDocShadowOptions): Promise<void> {
	const { quality, onProgress, signal, isStale } = opts;
	const total = DOC_SHADOW_MODEL.byteSize;
	const detected = (await detectBackend()).backend;
	throwIfStale(isStale);

	const src = readSourceCanvas(layerId);
	throwIfStale(isStale);

	const report = (phase: DocShadowPhase, backend: InferenceBackend | null, fromCache: boolean, ratio: number | null = null, loaded = total) =>
		onProgress({ phase, ratio, loadedBytes: loaded, totalBytes: total, backend, fromCache });

	const { bytes, fromCache } = await ensureBytes(
		(loaded, t) => report('downloading', null, false, t ? Math.min(1, loaded / t) : null, loaded),
		signal ?? new AbortController().signal,
		() => report('loading', detected, true)
	);
	throwIfStale(isStale);
	if (!fromCache) report('loading', detected, false);

	const runOn = async (be: InferenceBackend) => {
		const { session } = await ensureSession(bytes, be);
		throwIfStale(isStale);
		return runDocShadow(
			session,
			src.canvas,
			QUALITY_LONG_SIDE[quality],
			(phase) => report(phase, be, fromCache),
			!!opts.whitenPaper
		);
	};

	let backend = detected;
	let canvas: HTMLCanvasElement;
	try {
		canvas = await runOn(backend);
	} catch (err) {
		// A GPU that cannot build or run the graph gets one transparent CPU retry.
		const retry =
			backend === 'webgpu' &&
			err instanceof BackgroundRemovalError &&
			(err.code === 'session-failed' || err.code === 'inference-failed');
		if (!retry) throw err;
		throwIfStale(isStale);
		backend = 'wasm';
		canvas = await runOn('wasm');
	}
	throwIfStale(isStale);

	// Phones: the WebGPU session holds a lot of GPU memory; uploading the
	// full-size result as a layer next to it could fail and leave an empty
	// (transparent) layer. Free it first — the next run builds it again.
	if (backend === 'webgpu' && isMobileDevice()) releaseDocShadowSession();
	commitResultLayer(await createImageBitmap(canvas), layerId, backend);
	report('done', backend, fromCache, 1);
	showNotice(m.document_shadows_removed_original_layer_kept({ backend: backend === 'webgpu' ? 'WebGPU' : 'CPU' }), 'info');
}
