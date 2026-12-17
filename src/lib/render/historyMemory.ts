// Layer: render. Keeps the undo history small.
//
// A step keeps a full copy of its layer (8 bytes per pixel: 96 MB for a 12 MP
// photo). Shortly after each change this service
// 1. packs the kept copies down to the area the step really changed, and
// 2. drops the oldest steps once all histories together exceed a budget.

import { documentRegistry, RegistryEvents } from '../core/document/registry';
import type { ImageDocument } from '../core/document/ImageDocument';
import type { SurfaceId } from '../core/layers/Layer';
import type { SurfaceStore } from './SurfaceStore';
import { isLiveSurface } from './surfaceHistory';
import { historyBudget } from './historyBudget';

/** Steps that stay undoable however large they are. */
const KEEP_STEPS = 3;
/** Wait after the last change, and the longest stretch of work at a time. */
const DELAY_MS = 300;
const SLICE_MS = 8;

/** The surfaces a document's history keeps besides the ones on screen, with
 * the surface each is compared against when it gets packed. */
export function keptSurfaces(doc: ImageDocument): { id: SurfaceId; base: SurfaceId | null }[] {
	const out: { id: SurfaceId; base: SurfaceId | null }[] = [];
	const h = doc.history;
	// Outermost states first: each is packed against its neighbour on the way
	// to the current state while that one is still there in full.
	const order = [
		...Array.from({ length: h.cursor + 1 }, (_, i) => i),
		...Array.from({ length: h.length - h.cursor - 1 }, (_, i) => h.length - 1 - i)
	];
	for (const i of order) {
		const entry = h.entryAt(i)!;
		const applied = i <= h.cursor;
		for (const s of entry.swaps?.() ?? []) {
			const id = applied ? s.before : s.after;
			if (id && !isLiveSurface(doc, id)) out.push({ id, base: applied ? s.after : s.before });
		}
		for (const id of entry.copies?.() ?? []) out.push({ id, base: null });
	}
	return out;
}

export function historyBytes(surfaces: SurfaceStore, doc: ImageDocument): number {
	return keptSurfaces(doc).reduce((sum, s) => sum + surfaces.bytesOf(s.id), 0);
}

/** Packs what can be packed, for at most `maxMs`. Returns false when there is
 * more to do. */
export function packHistories(surfaces: SurfaceStore, docs: ImageDocument[], maxMs = Infinity): boolean {
	const end = performance.now() + maxMs;
	for (const doc of docs) {
		for (const { id, base } of keptSurfaces(doc)) {
			if (!surfaces.has(id) || surfaces.isPacked(id)) continue;
			if (performance.now() > end) return false;
			surfaces.pack(id, base);
		}
	}
	return true;
}

/** Drops the oldest steps of the largest history until all fit the budget. */
export function trimHistories(surfaces: SurfaceStore, docs: ImageDocument[], budget: number): void {
	const sizes = new Map(docs.map((d) => [d, historyBytes(surfaces, d)]));
	const open = new Set(docs);
	for (;;) {
		let total = 0;
		for (const n of sizes.values()) total += n;
		if (total <= budget) return;
		let largest: ImageDocument | null = null;
		for (const d of open) if (!largest || sizes.get(d)! > sizes.get(largest)!) largest = d;
		if (!largest) return;
		if (largest.history.dropOldest(KEEP_STEPS)) sizes.set(largest, historyBytes(surfaces, largest));
		else open.delete(largest);
	}
}

/** Starts the service; returns its stop function. */
export function startHistoryMemory(surfaces: SurfaceStore): () => void {
	const touch = matchMedia('(pointer: coarse)').matches;
	const budget = historyBudget((navigator as { deviceMemory?: number }).deviceMemory, touch);
	let timer: ReturnType<typeof setTimeout> | null = null;
	let pointerDown = false;

	const run = () => {
		timer = null;
		if (pointerDown) return schedule();
		const docs = documentRegistry.all;
		if (!packHistories(surfaces, docs, SLICE_MS)) return schedule(16);
		trimHistories(surfaces, docs, budget);
	};
	const schedule = (ms = DELAY_MS) => {
		if (timer) clearTimeout(timer);
		timer = setTimeout(run, ms);
	};
	const onDown = () => (pointerDown = true);
	const onUp = () => (pointerDown = false);
	addEventListener('pointerdown', onDown, true);
	addEventListener('pointerup', onUp, true);
	addEventListener('pointercancel', onUp, true);
	addEventListener('blur', onUp);

	const histories = new Map<ImageDocument, () => void>();
	const watch = (doc: ImageDocument) => {
		if (!histories.has(doc)) histories.set(doc, doc.history.subscribe(() => schedule()));
	};
	documentRegistry.all.forEach(watch);
	const unsubs = [
		documentRegistry.events.on(RegistryEvents.opened, (d) => watch(d as ImageDocument)),
		documentRegistry.events.on(RegistryEvents.changed, () => schedule()),
		documentRegistry.events.on(RegistryEvents.closed, (p) => {
			const { doc } = p as { doc: ImageDocument };
			histories.get(doc)?.();
			histories.delete(doc);
		})
	];
	return () => {
		if (timer) clearTimeout(timer);
		removeEventListener('pointerdown', onDown, true);
		removeEventListener('pointerup', onUp, true);
		removeEventListener('pointercancel', onUp, true);
		removeEventListener('blur', onUp);
		unsubs.forEach((u) => u());
		for (const off of histories.values()) off();
	};
}
