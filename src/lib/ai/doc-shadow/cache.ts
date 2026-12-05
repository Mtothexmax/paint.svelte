// Layer: ai. IndexedDB cache for the DocShadow weights. Shares the database
// and object store with background removal (`paint-ai-cache` / `ai-models`);
// keys are namespaced `doc-shadow/…` and bound to the exact pinned revision.

import type { DocShadowModel } from './models';
import { matchesPinnedSha256 } from '../sha256';

const DB_NAME = 'paint-ai-cache';
const DB_VERSION = 1;
const STORE = 'ai-models';
const PREFIX = 'doc-shadow/';

interface CacheRecord {
	key: string;
	bytes: ArrayBuffer;
	byteSize: number;
	sha256: string | null;
	savedAt: number;
}

export function cacheKeyFor(model: DocShadowModel): string {
	return `${PREFIX}${model.repo}@${model.revision}/${model.file}`;
}

function openDb(): Promise<IDBDatabase> {
	return new Promise((resolve, reject) => {
		if (typeof indexedDB === 'undefined') {
			reject(new Error('IndexedDB is unavailable.'));
			return;
		}
		const req = indexedDB.open(DB_NAME, DB_VERSION);
		req.onupgradeneeded = () => {
			if (!req.result.objectStoreNames.contains(STORE)) {
				req.result.createObjectStore(STORE, { keyPath: 'key' });
			}
		};
		req.onsuccess = () => resolve(req.result);
		req.onerror = () => reject(req.error ?? new Error('Failed to open model cache.'));
	});
}

function tx<T>(db: IDBDatabase, mode: IDBTransactionMode, fn: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
	return new Promise((resolve, reject) => {
		const t = db.transaction(STORE, mode);
		const req = fn(t.objectStore(STORE));
		req.onsuccess = () => resolve(req.result);
		req.onerror = () => reject(req.error ?? new Error('Model cache transaction failed.'));
	});
}

/** Existence check without materialising the 115 MB value. */
export async function hasCachedDocShadowModel(model: DocShadowModel): Promise<boolean> {
	let db: IDBDatabase;
	try {
		db = await openDb();
	} catch {
		return false;
	}
	try {
		return (await tx<number>(db, 'readonly', (s) => s.count(cacheKeyFor(model)))) > 0;
	} catch {
		return false;
	} finally {
		db.close();
	}
}

export async function getCachedDocShadowModel(model: DocShadowModel): Promise<ArrayBuffer | null> {
	let db: IDBDatabase;
	try {
		db = await openDb();
	} catch {
		return null;
	}
	try {
		const key = cacheKeyFor(model);
		const rec = await tx<CacheRecord | undefined>(db, 'readonly', (s) => s.get(key));
		if (!rec || !(rec.bytes instanceof ArrayBuffer) || rec.bytes.byteLength !== model.byteSize) return null;
		// Verified on every read: a tampered or corrupted entry is dropped
		// (and downloaded + verified again), never executed.
		if (!(await matchesPinnedSha256(rec.bytes, model.sha256))) {
			try {
				await tx(db, 'readwrite', (s) => s.delete(key));
			} catch {
				/* best-effort */
			}
			return null;
		}
		return rec.bytes;
	} catch {
		return null;
	} finally {
		db.close();
	}
}

export async function putCachedDocShadowModel(model: DocShadowModel, bytes: ArrayBuffer): Promise<void> {
	const db = await openDb();
	try {
		const rec: CacheRecord = {
			key: cacheKeyFor(model),
			bytes,
			byteSize: bytes.byteLength,
			sha256: model.sha256,
			savedAt: Date.now()
		};
		await tx(db, 'readwrite', (s) => s.put(rec));
	} finally {
		db.close();
	}
}

/** Drops cached entries of older revisions (best-effort). */
export async function pruneStaleDocShadowRevisions(model: DocShadowModel): Promise<void> {
	const keep = cacheKeyFor(model);
	let db: IDBDatabase;
	try {
		db = await openDb();
	} catch {
		return;
	}
	try {
		const keys = (await tx<IDBValidKey[]>(db, 'readonly', (s) => s.getAllKeys())) as string[];
		const stale = keys.filter((k) => typeof k === 'string' && k.startsWith(PREFIX) && k !== keep);
		if (!stale.length) return;
		await new Promise<void>((resolve, reject) => {
			const t = db.transaction(STORE, 'readwrite');
			for (const k of stale) t.objectStore(STORE).delete(k);
			t.oncomplete = () => resolve();
			t.onerror = () => reject(t.error ?? new Error('Failed to prune model cache.'));
		});
	} catch {
		/* best-effort */
	} finally {
		db.close();
	}
}
