// Layer: ai. Generic IndexedDB cache for pinned model weights. Same database
// and object store as background removal / doc shadow (`paint-ai-cache` /
// `ai-models`); every feature uses its own key namespace, and keys are bound
// to the exact pinned revision so a new pin never reads stale bytes.

import { matchesPinnedSha256 } from './sha256';

export interface CachedModelPin {
	repo: string;
	revision: string;
	file: string;
	byteSize: number;
	sha256: string;
}

const DB_NAME = 'paint-ai-cache';
const DB_VERSION = 1;
const STORE = 'ai-models';

interface CacheRecord {
	key: string;
	bytes: ArrayBuffer;
	byteSize: number;
	sha256: string | null;
	savedAt: number;
}

const keyFor = (ns: string, m: CachedModelPin) => `${ns}/${m.repo}@${m.revision}/${m.file}`;

function openDb(): Promise<IDBDatabase> {
	return new Promise((resolve, reject) => {
		if (typeof indexedDB === 'undefined') {
			reject(new Error('IndexedDB is unavailable.'));
			return;
		}
		const req = indexedDB.open(DB_NAME, DB_VERSION);
		req.onupgradeneeded = () => {
			if (!req.result.objectStoreNames.contains(STORE)) req.result.createObjectStore(STORE, { keyPath: 'key' });
		};
		req.onsuccess = () => resolve(req.result);
		req.onerror = () => reject(req.error ?? new Error('Failed to open model cache.'));
	});
}

function tx<T>(db: IDBDatabase, mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
	return new Promise((resolve, reject) => {
		const req = fn(db.transaction(STORE, mode).objectStore(STORE));
		req.onsuccess = () => resolve(req.result);
		req.onerror = () => reject(req.error ?? new Error('Model cache transaction failed.'));
	});
}

/** Existence check without materialising the value. */
export async function hasCachedModel(ns: string, m: CachedModelPin): Promise<boolean> {
	let db: IDBDatabase;
	try {
		db = await openDb();
	} catch {
		return false;
	}
	try {
		return (await tx<number>(db, 'readonly', (s) => s.count(keyFor(ns, m)))) > 0;
	} catch {
		return false;
	} finally {
		db.close();
	}
}

export async function getCachedModel(ns: string, m: CachedModelPin): Promise<ArrayBuffer | null> {
	let db: IDBDatabase;
	try {
		db = await openDb();
	} catch {
		return null;
	}
	try {
		const key = keyFor(ns, m);
		const rec = await tx<CacheRecord | undefined>(db, 'readonly', (s) => s.get(key));
		if (!rec || !(rec.bytes instanceof ArrayBuffer) || rec.bytes.byteLength !== m.byteSize) return null;
		// Verified on every read: a tampered or corrupted entry is dropped
		// (and downloaded + verified again), never executed.
		if (!(await matchesPinnedSha256(rec.bytes, m.sha256))) {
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

export async function putCachedModel(ns: string, m: CachedModelPin, bytes: ArrayBuffer): Promise<void> {
	const db = await openDb();
	try {
		const rec: CacheRecord = { key: keyFor(ns, m), bytes, byteSize: bytes.byteLength, sha256: m.sha256, savedAt: Date.now() };
		await tx(db, 'readwrite', (s) => s.put(rec));
	} finally {
		db.close();
	}
}

/** Drops cached entries of other revisions in the namespace (best-effort). */
export async function pruneOtherRevisions(ns: string, m: CachedModelPin): Promise<void> {
	const keep = keyFor(ns, m);
	let db: IDBDatabase;
	try {
		db = await openDb();
	} catch {
		return;
	}
	try {
		const keys = (await tx<IDBValidKey[]>(db, 'readonly', (s) => s.getAllKeys())) as string[];
		const stale = keys.filter((k) => typeof k === 'string' && k.startsWith(ns + '/') && k !== keep);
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
