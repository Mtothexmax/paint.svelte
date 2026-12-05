// Layer: ai. Downloads (with progress), verifies, caches, and instantiates
// BiRefNet Lite ONNX sessions via ONNX Runtime Web. UI-free: progress flows
// out through callbacks; all errors surface as BackgroundRemovalError.
//
// Static-deployment notes:
// - The ORT WASM runtime ships inside the `onnxruntime-web` npm package (NOT
//   in git) and is bundled via `?url` imports, so it lands in the build output
//   with correct base paths and `ort.env.wasm.wasmPaths` points at the exact
//   bundled URLs — otherwise ORT would fetch them from a CDN at runtime.
// - WASM multi-threading needs SharedArrayBuffer (COOP/COEP headers), which a
//   static host cannot guarantee. Without `crossOriginIsolated` we pin
//   `numThreads = 1` and skip the proxy worker.

import * as ort from 'onnxruntime-web';
import type { InferenceSession } from 'onnxruntime-web';
import { MODELS, modelUrl, type PinnedModel } from './models';
import { getCachedModel, putCachedModel, pruneStaleRevisions } from './cache';
import { rewriteGatherNdForWebGpu } from './graph-rewrite';
import { BackgroundRemovalError, type BackgroundRemovalQuality, type InferenceBackend } from './types';

// WASM runtimes bundled from the npm package (emitted into the build output,
// never committed to git, never fetched from a CDN at runtime).
//
// ORT resolves TWO runtime URLs SEPARATELY: the ESM glue module
// (`ort-wasm-simd-threaded.jsep.mjs`, dynamically imported by ORT) and the
// `.wasm` payload it fetches through `locateFile`. A directory PREFIX is not
// enough here — Vite emits content-hashed asset names, so ORT's hardcoded
// `…jsep.mjs` sitting next to `…jsep.<hash>.wasm` never existed and every
// backend died with "Failed to fetch dynamically imported module" (404 on
// GitHub Pages, which serves the committed `docs/` folder verbatim).
// The object form pins BOTH URLs to exactly what Vite bundled.
//
// Only the `jsep` pair is needed: the default `onnxruntime-web` entry point
// IS the JSEP build (WebGPU + WASM EP) and hardcodes that glue filename —
// shipping the jspi/asyncify/plain variants only added ~58 MB to the static
// export without ever being requested.
import wasmJsepMjsUrl from 'onnxruntime-web/ort-wasm-simd-threaded.jsep.mjs?url';
import wasmJsepWasmUrl from 'onnxruntime-web/ort-wasm-simd-threaded.jsep.wasm?url';
import { matchesPinnedSha256, sha256Hex } from '../sha256';

let wasmConfigured = false;
/** Points ORT at the bundled WASM runtime (idempotent; shared by all AI features). */
export function configureWasm(): void {
	if (wasmConfigured) return;
	wasmConfigured = true;
	// Pinned in every debug transcript: exact runtime build matters for
	// WebGPU shader-compat archaeology (e.g. 1.30.0 vs 1.31.0-dev).
	const ortVersion: string =
		typeof (ort.env as { versions?: { web?: unknown } }).versions?.web === 'string'
			? (ort.env as { versions: { web: string } }).versions.web
			: 'unknown';
	console.debug(`[bg-removal] onnxruntime-web ${ortVersion}`);
	console.debug(`[bg-removal] wasm glue ${wasmJsepMjsUrl} · payload ${wasmJsepWasmUrl}`);
	ort.env.wasm.wasmPaths = { mjs: wasmJsepMjsUrl, wasm: wasmJsepWasmUrl };
	if (typeof crossOriginIsolated !== 'undefined' && !crossOriginIsolated) {
		// No SharedArrayBuffer without COOP/COEP (static hosting): run the
		// WASM backend single-threaded instead of failing or hanging.
		ort.env.wasm.numThreads = 1;
		ort.env.wasm.proxy = false;
	}
}

export interface BackendInfo {
	backend: InferenceBackend;
	webgpuAvailable: boolean;
	/** Adapter's maxStorageBuffersPerShaderStage (null when unknown). */
	maxStorageBuffers: number | null;
	/** True when the 1024 graph is expected to compile on this adapter. */
	highQualitySupported: boolean;
	note: string | null;
}

let backendCache: BackendInfo | null = null;

/** Detects the usable backend without creating a session. Cheap and cached.
 * Hidden override for support/testing: localStorage `paint.ai.backendForce`
 * = 'wasm' forces the CPU path even when WebGPU exists. */
export async function detectBackend(): Promise<BackendInfo> {
	if (backendCache) return backendCache;
	let forcedWasm = false;
	try {
		forcedWasm = localStorage.getItem('paint.ai.backendForce') === 'wasm';
	} catch {
		/* storage unavailable — ignore */
	}
	const gpu = !forcedWasm && typeof navigator !== 'undefined' ? navigator.gpu : undefined;
	if (!gpu) {
		backendCache = {
			backend: 'wasm',
			webgpuAvailable: false,
			maxStorageBuffers: null,
			highQualitySupported: false,
			note: 'WebGPU is unavailable in this browser — the CPU fallback is much slower.'
		};
		return backendCache;
	}
	try {
		const adapter = await gpu.requestAdapter();
		if (!adapter) throw new Error('no adapter');
	 const maxStorageBuffers = adapter.limits.maxStorageBuffersPerShaderStage ?? null;
		// The 1024 graph needs >= 8 storage buffers per shader stage.
		const highQualitySupported = maxStorageBuffers === null || maxStorageBuffers >= 8;
		backendCache = {
			backend: 'webgpu',
			webgpuAvailable: true,
			maxStorageBuffers,
			highQualitySupported,
			note: null
		};
		return backendCache;
	} catch {
		backendCache = {
			backend: 'wasm',
			webgpuAvailable: false,
			maxStorageBuffers: null,
			highQualitySupported: false,
			note: 'WebGPU initialisation failed — the CPU fallback is much slower.'
		};
		return backendCache;
	}
}

export interface DownloadProgress {
	loadedBytes: number;
	totalBytes: number | null;
}

/** SHA-256 hex; works on insecure origins too (LAN http dev server). */
export { sha256Hex };

/** Fetches model bytes with byte progress. Throws on abort/HTTP errors.
 * Generic over any pinned Hugging Face file (also used by doc-shadow). */
export async function downloadModelBytes(
	model: Pick<PinnedModel, 'repo' | 'revision' | 'file' | 'byteSize' | 'sha256'>,
	onProgress: (p: DownloadProgress) => void,
	signal: AbortSignal
): Promise<ArrayBuffer> {
	let res: Response;
	try {
		res = await fetch(modelUrl(model), { signal });
	} catch (err) {
		if (signal.aborted) throw new BackgroundRemovalError('aborted', 'Model download was cancelled.');
		throw new BackgroundRemovalError(
			'download-failed',
			`Could not reach Hugging Face (${err instanceof Error ? err.message : 'network error'}). Check the connection and retry.`
		);
	}
	if (!res.ok || !res.body) {
		throw new BackgroundRemovalError(
			'download-failed',
			`Model download failed (HTTP ${res.status}). Retry, or check the Hugging Face status page.`
		);
	}
	const headerTotal = Number(res.headers.get('content-length'));
	const total = Number.isFinite(headerTotal) && headerTotal > 0 ? headerTotal : model.byteSize;
	const reader = res.body.getReader();
	const chunks: Uint8Array[] = [];
	let loaded = 0;
	for (;;) {
		const { done, value } = await reader.read();
		if (signal.aborted) {
			try {
				await reader.cancel();
			} catch {
				/* ignore */
			}
			throw new BackgroundRemovalError('aborted', 'Model download was cancelled.');
		}
		if (done) break;
		if (value) {
			chunks.push(value);
			loaded += value.byteLength;
			onProgress({ loadedBytes: loaded, totalBytes: total });
		}
	}
	const bytes = new Uint8Array(loaded);
	let off = 0;
	for (const c of chunks) {
		bytes.set(c, off);
		off += c.byteLength;
	}
	if (bytes.byteLength !== model.byteSize) {
		throw new BackgroundRemovalError(
			'download-failed',
			`Downloaded ${bytes.byteLength} bytes but expected ${model.byteSize} — the file changed upstream. Aborted safely; retry to fetch the pinned revision.`
		);
	}
	// Integrity: the file must be byte-identical to the pinned one before
	// anything parses or runs it. Checked here, so no caller can skip it.
	if (!(await matchesPinnedSha256(bytes.buffer as ArrayBuffer, model.sha256))) {
		throw new BackgroundRemovalError(
			'integrity-mismatch',
			'The downloaded model does not match its pinned SHA-256 checksum. It was discarded and not used.'
		);
	}
	return bytes.buffer as ArrayBuffer;
}

/** Returns model bytes, preferring the exact-revision IndexedDB entry. The
 * `fromCache` flag lets the UI say "loading cached model" vs "downloading".
 * The cache holds the ORIGINAL pinned file (hash-checked on every read); the
 * WebGPU graph rewrite (graph-rewrite.ts) is applied afterwards, each load,
 * so whatever runs is always derived from verified bytes. */
export async function ensureModelBytes(
	quality: BackgroundRemovalQuality,
	onProgress: (p: DownloadProgress) => void,
	signal: AbortSignal,
	onCacheHit?: () => void
): Promise<{ bytes: ArrayBuffer; fromCache: boolean }> {
	const model = MODELS[quality];
	const cached = await getCachedModel(model);
	if (cached) onCacheHit?.();
	const bytes = cached ?? (await downloadModelBytes(model, onProgress, signal));
	let rewritten: ArrayBuffer;
	try {
		const t0 = performance.now();
		const { bytes: fixed, replacedCount } = rewriteGatherNdForWebGpu(bytes);
		rewritten = fixed;
		console.debug(
			`[bg-removal] graph rewrite: ${replacedCount} GatherND replaced ` +
				`(${bytes.byteLength} -> ${fixed.byteLength} bytes, ${Math.round(performance.now() - t0)} ms)`
		);
	} catch (err) {
		throw new BackgroundRemovalError(
			'session-failed',
			`Downloaded model failed the WebGPU compatibility rewrite (${err instanceof Error ? err.message : 'unknown error'}). Not stored, not used.`
		);
	}
	if (!cached) {
		try {
			await putCachedModel(model, bytes);
		} catch {
			/* caching is best-effort; the bytes still work for this session */
		}
		void pruneStaleRevisions(model);
	}
	return { bytes: rewritten, fromCache: !!cached };
}

export interface LoadedSession {
	session: InferenceSession;
	backend: InferenceBackend;
	inputName: string;
	inputSize: number;
	quality: BackgroundRemovalQuality;
}

// Only one graph resident at a time (the 1024 card explicitly warns against
// two). Keyed so switching quality disposes the previous session.
let resident: LoadedSession | null = null;

function disposeResident(): void {
	if (!resident) return;
	try {
		resident.session.release();
	} catch {
		/* ignore */
	}
	resident = null;
}

/**
 * Creates (or reuses) an inference session for the requested quality.
 * Prefers WebGPU; falls back to WASM where the model allows it (the 1024
 * graph cannot run on WASM — its intermediates exceed the WASM heap — so a
 * missing WebGPU there is a clean error, not a silent hang).
 */
export async function ensureSession(
	quality: BackgroundRemovalQuality,
	bytes: ArrayBuffer,
	backend: InferenceBackend
): Promise<LoadedSession> {
	if (resident && resident.quality === quality && resident.backend === backend) return resident;
	// Fresh-session discipline: the previous session (possibly a WebGPU one
	// that emitted hundreds of validation errors) is fully released BEFORE
	// the new session is created. There is no broader ORT reset API — but
	// session.release() is the complete cleanup, and CPU results after a
	// failed WebGPU run are bit-identical to pure-CPU runs (verified live).
	disposeResident();
	configureWasm();

	const tryCreate = async (ep: InferenceBackend): Promise<InferenceSession> => {
		try {
			return await ort.InferenceSession.create(bytes, {
				executionProviders: [ep],
				graphOptimizationLevel: 'all'
			});
		} catch (err) {
			const detail = err instanceof Error ? err.message : 'unknown error';
			// ORT latches a failed `initWasm()` for the lifetime of the tab: every
			// later attempt — including a manual CPU retry — rethrows this message
			// instead of initialising again. Say so, otherwise "Retry" looks dead.
			const latched = /previous call to ['"]?initWasm\(\)['"]? failed/i.test(detail);
			const hint = latched
				? ' The WebAssembly runtime already failed to initialise in this tab; reload the page, then try again.'
				: '';
			throw new BackgroundRemovalError(
				'session-failed',
				ep === 'webgpu'
					? `Could not start the model on WebGPU (${detail}).${hint}`
					: `Could not start the model on the CPU fallback (${detail}).${hint}`
			);
		}
	};

	const model = MODELS[quality];
	if (backend === 'webgpu') {
		const session = await tryCreate('webgpu');
		const inputName = session.inputNames[0] ?? 'input_image';
		resident = { session, backend: 'webgpu', inputName, inputSize: model.inputSize, quality };
		return resident;
	}
	// WASM path: only the 512 graph is even attempted.
	if (model.requiresWebGpu) {
		throw new BackgroundRemovalError(
			'no-webgpu',
			'High quality needs WebGPU, which this browser does not provide — the 1024 graph cannot fit the CPU memory budget. Use Balanced instead.'
		);
	}
	const session = await tryCreate('wasm');
	const inputName = session.inputNames[0] ?? 'input_image';
	resident = { session, backend: 'wasm', inputName, inputSize: model.inputSize, quality };
	return resident;
}

/** Releases the resident session (quality switch, dialog teardown). */
export function releaseSession(): void {
	disposeResident();
}
