// Layer: services. Session persistence (todo item 9): every open document is
// serialised to IndexedDB (metadata + one PNG blob per layer) and restored on
// the next launch, so closing/reloading the tab keeps your open tabs.
//
// A doc is stored only while it is open; closing a tab removes it from the
// snapshot.
//
// Reliability model
// ----------------
// - Serialisation (slow: GPU readbacks + PNG encode) starts IMMEDIATELY on
//   every change and is cached, so a snapshot with the latest pixels is
//   usually ready by the time the user closes/reloads the tab. Runs are
//   strictly serialised (one at a time, FIFO) and a completed snapshot is
//   NEVER discarded: it publishes under the current version even if newer
//   events arrived mid-run, so rapid event streams can't starve the write.
// - Documents that did not change since their last capture reuse it.
// - While a session is being restored the stored one stays in place; any
//   snapshot taken meanwhile includes the documents not yet restored.
// - The DB write itself is cheap and runs right after each completed
//   serialisation (plus a pagehide flush). It uses ONE readwrite transaction
//   (clear + puts), so a reload mid-write can never leave an empty store.
//
// IndexedDB transactions auto-commit when control returns to the event loop,
// so all transaction work is arranged synchronously after the async
// serialisation completes.

import { m } from '../i18n';
import { documentRegistry, RegistryEvents } from '../core/document/registry';
import { ImageDocument, type DocId } from '../core/document/ImageDocument';
import { createRasterLayer, createTextLayer, type LayerEffect, type SurfaceId, type TextContent } from '../core/layers/Layer';
import { hasEditorRenderer, getEditorRenderer, rendererReady } from '../render/EditorRenderer';
import { surfaceToPngBlob } from '../render/export';
import { fitView } from '../render/Viewport';
import { effectById, loadEffects } from '../effects';
import { writable } from 'svelte/store';
import type { EditorRenderer } from '../render/EditorRenderer';

const DB_NAME = 'paint.svelte';
const DB_VERSION = 3;
const STORE = 'documents';

const WRITE_DEBOUNCE_MS = 350;

interface SavedLayer {
	kind: 'raster' | 'text';
	name: string;
	visible: boolean;
	opacity: number;
	blendMode: string;
	png: Blob;
	text?: TextContent;
	/** Live (non-baked) layer effects, in chain order. Plain JSON data. */
	effects?: LayerEffect[];
}

interface SavedDoc {
	id: string;
	name: string;
	width: number;
	height: number;
	activeLayerIndex: number;
	layers: SavedLayer[];
	active: boolean;
	dirty: boolean;
	/** Desktop app: the file the image belongs to (see ImageDocument.filePath). */
	filePath?: string | null;
}

/**
 * Opens the database at the canonical version. The upgrade handler ALWAYS
 * (re)creates the store so its shape matches this code exactly; if an older
 * build created a differently-shaped store (e.g. no key generator), the
 * upgrade re-creates it. As a belt-and-braces check the store shape is also
 * verified after opening, and a mismatch triggers a one-store bump that
 * forces the recreation.
 */
async function openDb(): Promise<IDBDatabase> {
	const db = await openVersion(DB_VERSION);
	if (db.objectStoreNames.contains(STORE)) {
		const meta = db.transaction(STORE, 'readonly').objectStore(STORE);
		if (meta.autoIncrement === true && !meta.keyPath) return db;
	}
	db.close();
	await openVersion(DB_VERSION + 1);
	return openVersion(DB_VERSION);
}

function openVersion(version: number): Promise<IDBDatabase> {
	return new Promise((resolve, reject) => {
		const req = indexedDB.open(DB_NAME, version);
		req.onupgradeneeded = () => {
			// Records are keyed by an auto-increment number so getAll() (which
			// returns records in key order) preserves the original tab order.
			const result = req.result;
			if (result.objectStoreNames.contains(STORE)) result.deleteObjectStore(STORE);
			result.createObjectStore(STORE, { autoIncrement: true });
		};
		req.onsuccess = () => resolve(req.result);
		req.onerror = () => reject(req.error ?? new Error('Could not open the session database.'));
	});
}

function getAll(db: IDBDatabase): Promise<SavedDoc[]> {
	return new Promise((resolve, reject) => {
		const tx = db.transaction(STORE, 'readonly');
		const req = tx.objectStore(STORE).getAll();
		req.onsuccess = () => resolve((req.result as SavedDoc[]) ?? []);
		req.onerror = () => reject(req.error ?? new Error('Could not read saved sessions.'));
	});
}

function txCompleted(tx: IDBTransaction): Promise<void> {
	return new Promise((resolve, reject) => {
		tx.oncomplete = () => resolve();
		tx.onerror = () => reject(tx.error ?? new Error('Could not persist the session.'));
		tx.onabort = () => reject(tx.error ?? new Error('The session write was aborted.'));
	});
}

/** Writes the whole snapshot atomically (clear + puts in ONE transaction). */
async function writeRecords(records: SavedDoc[]): Promise<void> {
	const db = await openDb();
	try {
		const tx = db.transaction(STORE, 'readwrite');
		const store = tx.objectStore(STORE);
		store.clear();
		for (const record of records) {
			const req = store.put(record);
			req.onerror = () => {
				if (typeof console !== 'undefined') {
					console.error(`[session] store.put failed for "${record.name}":`, req.error);
				}
			};
		}
		await txCompleted(tx);
	} finally {
		db.close();
	}
}

async function serializeDoc(renderer: EditorRenderer, doc: ImageDocument): Promise<SavedDoc> {
	const layers: SavedLayer[] = [];
	for (let i = 0; i < doc.layers.length; i++) {
		const layer = doc.layers[i];
		const png = await surfaceToPngBlob(renderer, layer.surfaceId, doc.width, doc.height);
		const saved: SavedLayer = {
			kind: layer.kind,
			name: layer.name,
			visible: layer.visible,
			opacity: layer.opacity,
			blendMode: layer.blendMode,
			png
		};
		if (layer.kind === 'text' && layer.text) saved.text = { ...layer.text, color: { ...layer.text.color } };
		if (layer.effects?.length) {
			saved.effects = layer.effects.map((e) => ({ id: e.id, settings: { ...e.settings }, enabled: e.enabled }));
		}
		layers.push(saved);
	}
	return { width: doc.width, height: doc.height, layers, ...docState(doc) };
}

/** The cheap part of a record: always read fresh. */
function docState(doc: ImageDocument): Pick<SavedDoc, 'id' | 'name' | 'activeLayerIndex' | 'active' | 'dirty' | 'filePath'> {
	return {
		id: doc.id,
		name: doc.name,
		activeLayerIndex: Math.max(0, doc.indexOfLayer(doc.activeLayerId)),
		active: documentRegistry.activeId === doc.id,
		dirty: doc.dirty,
		filePath: doc.filePath
	};
}

/** Last capture per open document, valid until the document changes. */
const captured = new Map<DocId, SavedDoc>();
/** Bumped with every change, so a capture that raced an edit is not kept. */
const revisions = new Map<DocId, number>();

function markStale(id: DocId | null): void {
	if (!id) return;
	captured.delete(id);
	revisions.set(id, (revisions.get(id) ?? 0) + 1);
}

/** Saved documents still waiting to be restored, with their tab position. */
let pendingRestore: { record: SavedDoc; index: number }[] = [];

async function serializeAll(renderer: EditorRenderer): Promise<SavedDoc[]> {
	const records: SavedDoc[] = [];
	for (const doc of documentRegistry.all) {
		let record = captured.get(doc.id);
		if (!record) {
			const revision = revisions.get(doc.id);
			record = await serializeDoc(renderer, doc);
			// Closed meanwhile: drop it, like any other closed tab.
			if (!documentRegistry.getById(doc.id)) continue;
			if (revisions.get(doc.id) === revision) captured.set(doc.id, record);
		}
		records.push({ ...record, ...docState(doc) });
	}
	for (const { record, index } of pendingRestore) {
		records.splice(Math.min(index, records.length), 0, records.length ? { ...record, active: false } : record);
	}
	return records;
}

// --- snapshot pipeline -----------------------------------------------------
//
// dirtyVersion: bumps on every session-affecting event.
// preparedVersion: the version whose serialisation is currently cached.
// writtenVersion: the version currently in the DB.
// latestSerialized: the freshest completed snapshot.

let dirtyVersion = 0;
let preparedVersion = 0;
let writtenVersion = 0;
let latestSerialized: SavedDoc[] | null = null;
let prepareChain: Promise<void> = Promise.resolve();
let writeTimer: ReturnType<typeof setTimeout> | null = null;
let restoring = false;

/**
 * Startup restore status for the UI. 'pending' until restoreSession() has
 * checked IndexedDB (it waits for the renderer first), 'restoring' while saved
 * documents are rebuilt, 'done' afterwards — the start screen shows a loading
 * indicator instead of its New / Open buttons until then.
 */
export interface SessionRestoreState {
	phase: 'pending' | 'restoring' | 'done';
	total: number;
	done: number;
}
export const sessionRestore = writable<SessionRestoreState>({
	phase: typeof indexedDB === 'undefined' ? 'done' : 'pending',
	total: 0,
	done: 0
});
// Never leave the start screen stuck behind a spinner (e.g. renderer init failed).
if (typeof window !== 'undefined') {
	setTimeout(() => sessionRestore.update((s) => (s.phase === 'pending' ? { ...s, phase: 'done' } : s)), 20000);
}
let lastRunError: string | null = null;

function schedulePrepare(): void {
	prepareChain = prepareChain.then(async () => {
		// Runs are strictly serialised by the chain, so at most one snapshot
		// is read back from the GPU at a time. Each run captures the registry
		// as it exists when it starts.
		try {
			const renderer = hasEditorRenderer() ? getEditorRenderer() : await rendererReady;
			// An earlier run already covers every change so far.
			if (preparedVersion >= dirtyVersion) return;
			const version = dirtyVersion;
			const snapshot = await serializeAll(renderer);
			latestSerialized = snapshot;
			// Completed work is NEVER thrown away, even if more events arrived
			// during capture (their own run follows): otherwise a rapid event
			// stream would keep a freshly opened doc from ever being written.
			preparedVersion = version;
			scheduleWrite();
		} catch (err) {
			// Serialisation can fail transiently (context loss); a later event
			// re-triggers it. Logged so real-browser failures are visible.
			lastRunError = `${err instanceof Error ? err.message : String(err)}`;
			if (typeof console !== 'undefined') console.error('[session] serialisation failed:', err);
		}
	});
}

/** Debounces DB writes so rapid edits don't hammer IndexedDB. */
function scheduleWrite(): void {
	if (writeTimer) clearTimeout(writeTimer);
	writeTimer = setTimeout(() => void writePrepared(), WRITE_DEBOUNCE_MS);
}

let writeChain: Promise<void> = Promise.resolve();

function writePrepared(): Promise<void> {
	if (writeTimer) {
		clearTimeout(writeTimer);
		writeTimer = null;
	}
	const v = preparedVersion;
	if (v <= writtenVersion) return Promise.resolve();
	const snapshot = latestSerialized;
	if (!snapshot) return Promise.resolve();
	writeChain = writeChain
		.then(() => writeRecords(snapshot))
		.then(() => {
			if (v > writtenVersion) writtenVersion = v;
		})
		.catch((err) => {
			// A write can fail transiently (quota, context); it is retried by
			// the next scheduleWrite/persistSession. Logged + exposed so
			// real-browser failures (e.g. Blob clone errors) are visible.
			lastRunError = `write failed: ${err instanceof Error ? err.message : String(err)}`;
			if (typeof console !== 'undefined') console.error('[session] write failed:', err);
		});
	return writeChain;
}

/** Marks the session dirty and starts the background snapshot pipeline. */
function markSessionDirty(): void {
	dirtyVersion++;
	schedulePrepare();
}

/**
 * Forces a write of the freshest possible snapshot: bumps the version, waits
 * until it is serialised, then writes immediately. Used on open (so a fresh
 * tab survives a quick reload) and on pagehide (best-effort flush).
 */
let persistChain: Promise<void> = Promise.resolve();

export function persistSession(): Promise<void> {
	const run = async () => {
		dirtyVersion++;
		// Schedule a serialisation for THIS version explicitly: the bump above
		// happens before scheduling, so the queued run is the freshest one (it
		// runs after any already-queued work and captures the latest state).
		schedulePrepare();
		const v = dirtyVersion;
		let guard = 0;
		while (preparedVersion < v && guard++ < 64) {
			await prepareChain;
		}
		await writePrepared();
		console.log(`[session] persist() done (version ${writtenVersion})`);
	};
	persistChain = persistChain.then(run);
	return persistChain;
}

// --- dev diagnostics hook --------------------------------------------------
//
// Poke these from the browser console without needing console.log spam:
//   window.__SESSION__.records()     -> what IndexedDB currently holds
//   window.__SESSION__.state()       -> pipeline counters + last error
//   window.__SESSION__.persistNow()  -> force a snapshot write now
//   window.__SESSION__.createNew()   -> open a fresh doc (like File>New)
export interface SessionDebug {
	records: () => Promise<SavedDoc[]>;
	state: () => {
		dirty: number;
		prepared: number;
		written: number;
		restoring: boolean;
		docs: number;
		writePending: boolean;
		lastError: string | null;
	};
	persistNow: () => Promise<void>;
	createNew: (req?: { width?: number; height?: number }) => Promise<boolean>;
}

function installDebugHook(): void {
	if (typeof window === 'undefined') return;
	const w = window as unknown as { __SESSION__?: SessionDebug };
	if (w.__SESSION__) return;
	w.__SESSION__ = {
		records: async () => {
			const db = await openDb();
			const recs = await getAll(db);
			db.close();
			return recs;
		},
		state: () => ({
			dirty: dirtyVersion,
			prepared: preparedVersion,
			written: writtenVersion,
			restoring,
			docs: documentRegistry.count,
			writePending: writeTimer !== null,
			lastError: lastRunError
		}),
		persistNow: () => persistSession(),
		createNew: async (req) => {
			const { createNewDocument } = await import('../services/fileService');
			return createNewDocument({
				width: req?.width ?? 800,
				height: req?.height ?? 600,
				background: 'transparent'
			});
		}
	};
}

/** Re-opens the documents stored by the previous session (if any). */
export async function restoreSession(): Promise<void> {
	try {
		await restoreSessionInner();
	} finally {
		sessionRestore.update((s) => ({ ...s, phase: 'done' }));
	}
}

async function restoreSessionInner(): Promise<void> {
	if (typeof indexedDB === 'undefined') return;
	// Documents already in the registry means a prior restore (or an HMR
	// remount of the canvas component) already populated them; re-running
	// would duplicate them and can hit a renderer/surface-store mismatch.
	if (documentRegistry.count > 0) {
		restoring = false;
		return;
	}
	restoring = true;
	try {
		const db = await openDb();
		const saved = await getAll(db);
		db.close();
		console.log(`[session] restore: ${saved.length} saved document(s) found`);
		if (!saved.length) return;
		if (tooManyCrashes()) {
			// Restoring took the page down several times in a row.
			console.error('[session] restore keeps failing; starting without the saved documents');
			await writeRecords([]);
			return;
		}
		sessionRestore.set({ phase: 'restoring', total: saved.length, done: 0 });

		const renderer = await rendererReady;
		pendingRestore = saved.map((record, index) => ({ record, index }));
		// The tab that was active comes first; with it on screen startup is
		// complete, the others follow in the background.
		const queue = [...pendingRestore].sort((x, y) => Number(y.record.active) - Number(x.record.active));
		const opened: number[] = [];
		for (const item of queue) {
			const { record, index } = item;
			// Saved layer effects are validated against the effect catalog —
			// without it every effect would be dropped as "unknown".
			if (record.layers.some((l) => l.effects?.length)) await loadEffects();
			const doc = await buildDoc(renderer, record);
			pendingRestore = pendingRestore.filter((p) => p !== item);
			sessionRestore.update((s) => ({ ...s, done: s.done + 1 }));
			if (!doc) continue;
			// Same pixels as stored: no need to read them back.
			captured.set(doc.id, record);
			if (documentRegistry.active) {
				documentRegistry.openInBackground(doc, opened.filter((i) => i < index).length);
			} else {
				documentRegistry.open(doc);
			}
			opened.push(index);
			console.log(`[session] restored "${doc.name}" (${doc.width}×${doc.height}, ${doc.layers.length} layer(s))`);
			// The boot splash fades now; let the page paint before going on.
			sessionRestore.update((s) => ({ ...s, phase: 'done' }));
			await new Promise((resolve) => setTimeout(resolve, 50));
		}
		// The restored documents have new ids: save the live set.
		await persistSession();
		console.log('[session] restore finished');
	} finally {
		restoring = false;
		pendingRestore = [];
		clearAttempts();
	}
}

// Counts restores that never finished. Leaving the page resets it (pagehide),
// so only crashes add up — e.g. documents too large for this device's memory.
const ATTEMPTS_KEY = 'paint.restoreAttempts';

function tooManyCrashes(): boolean {
	try {
		const n = Number(localStorage.getItem(ATTEMPTS_KEY)) || 0;
		localStorage.setItem(ATTEMPTS_KEY, String(n + 1));
		return n >= 3;
	} catch {
		return false;
	}
}

function clearAttempts(): void {
	try {
		localStorage.removeItem(ATTEMPTS_KEY);
	} catch {
		/* storage blocked */
	}
}

/**
 * Validates saved layer effects (untrusted IndexedDB data): unknown effect
 * ids (e.g. removed in a newer build) are skipped, non-numeric settings are
 * dropped, and missing keys are filled from the effect defaults (filter
 * shaders read settings keys directly — a missing key would be NaN).
 */
function sanitizeEffects(raw: unknown): LayerEffect[] | undefined {
	if (!Array.isArray(raw)) return undefined;
	const out: LayerEffect[] = [];
	for (const e of raw) {
		if (!e || typeof e !== 'object') continue;
		const { id, settings, enabled } = e as { id: unknown; settings: unknown; enabled: unknown };
		if (typeof id !== 'string') continue;
		const def = effectById(id);
		// A switched-off plugin's effect stays: it works again with the plugin.
		if (!def && !id.startsWith('plugin.')) continue;
		if (!settings || typeof settings !== 'object' || Array.isArray(settings)) continue;
		const clean: Record<string, number> = { ...def?.defaults };
		for (const [k, v] of Object.entries(settings)) {
			if (typeof v === 'number' && Number.isFinite(v)) clean[k] = v;
		}
		out.push({ id, settings: clean, enabled: enabled !== false });
	}
	return out.length ? out : undefined;
}

async function buildDoc(renderer: EditorRenderer, record: SavedDoc): Promise<ImageDocument | null> {
	if (record.width <= 0 || record.height <= 0 || record.layers.length === 0) return null;
	const v = { width: record.width, height: record.height };
	const max = 2 ** 26;
	if (v.width * v.height > max) return null;
	try {
		const restoredLayers = [];
		for (const layer of record.layers) {
			let surfaceId: SurfaceId;
			try {
				const bitmap = await createImageBitmap(layer.png);
				surfaceId = renderer.surfaces.createFromBitmap(bitmap);
				bitmap.close();
			} catch (err) {
				// A corrupt/unsupported layer blob should not sink the whole
				// document — fall back to a transparent surface so the doc
				// still opens.
				if (typeof console !== 'undefined')
					console.error('[session] failed to restore a layer bitmap; using empty surface:', err);
				surfaceId = renderer.surfaces.create(record.width, record.height);
			}
			if (layer.kind === 'text' && layer.text) {
				restoredLayers.push(createTextLayer(surfaceId, layer.name, layer.text));
			} else {
				restoredLayers.push(createRasterLayer(surfaceId, layer.name));
			}
			// Restored layers keep their visibility/opacity/blend/effects.
			const last = restoredLayers[restoredLayers.length - 1];
			last.visible = layer.visible;
			last.opacity = layer.opacity;
			last.blendMode = layer.blendMode;
			const effects = sanitizeEffects(layer.effects);
			if (effects) last.effects = effects;
		}

		const doc = new ImageDocument({
			name: record.name || m.restored_document(),
			width: record.width,
			height: record.height,
			surfaceId: restoredLayers[0].surfaceId,
			view: fitView(record.width, record.height, renderer.viewWidth, renderer.viewHeight)
		});
		doc.layers = restoredLayers;
		doc.activeLayerId = restoredLayers[Math.min(record.activeLayerIndex, restoredLayers.length - 1)].id;
		doc.setDirty(record.dirty);
		doc.filePath = typeof record.filePath === 'string' ? record.filePath : null;
		return doc;
	} catch {
		return null;
	}
}

export interface SessionPersistence {
	stop: () => void;
}

/** Wires document events to the snapshot pipeline. Returns a cleanup function. */
export function startSessionPersistence(): SessionPersistence {
	installDebugHook();
	const mark = () => markSessionDirty();
	// Undo/redo change a document without a registry event.
	const historyUnsubs = new Map<DocId, () => void>();
	const onChanged = (d: unknown) => {
		const doc = d as ImageDocument | undefined;
		if (doc) markStale(doc.id);
		else for (const open of documentRegistry.all) markStale(open.id);
		markStale(documentRegistry.activeId);
		markSessionDirty();
	};
	const onOpen = (d: unknown) => {
		const doc = d as ImageDocument;
		historyUnsubs.set(doc.id, doc.history.subscribe(() => onChanged(doc)));
		// A freshly opened tab should survive an immediate reload: start the
		// snapshot right away and force a write once it is ready. Restored
		// ones are in the store already.
		if (restoring && captured.has(doc.id)) return;
		markSessionDirty();
		void persistSession();
	};
	const onClosed = (p: unknown) => {
		const { id } = p as { id: DocId };
		historyUnsubs.get(id)?.();
		historyUnsubs.delete(id);
		captured.delete(id);
		revisions.delete(id);
		markSessionDirty();
	};
	documentRegistry.events.on(RegistryEvents.opened, onOpen);
	documentRegistry.events.on(RegistryEvents.closed, onClosed);
	documentRegistry.events.on(RegistryEvents.changed, onChanged);
	documentRegistry.events.on(RegistryEvents.active, mark);

	const onPageHide = () => {
		clearAttempts();
		// Best-effort flush. First write whatever snapshot is ALREADY freshly
		// serialised (no new GPU readbacks — those may not survive teardown),
		// then also try to serialise + write the very latest state.
		writePrepared();
		void persistSession();
	};
	window.addEventListener('pagehide', onPageHide);

	return {
		stop: () => {
			documentRegistry.events.off(RegistryEvents.opened, onOpen);
			documentRegistry.events.off(RegistryEvents.closed, onClosed);
			documentRegistry.events.off(RegistryEvents.changed, onChanged);
			for (const unsub of historyUnsubs.values()) unsub();
			documentRegistry.events.off(RegistryEvents.active, mark);
			window.removeEventListener('pagehide', onPageHide);
			if (writeTimer) {
				clearTimeout(writeTimer);
				writeTimer = null;
			}
		}
	};
}