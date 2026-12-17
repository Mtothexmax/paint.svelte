// Layer: render (pixi). History steps that exchange surfaces.
//
// Every pixel edit builds a NEW surface and swaps the layer over to it; the
// step keeps the surface of the state that is not shown. `surfaceEntry` makes
// such a step from its undo / redo actions and the surfaces it exchanges:
// - it frees the right ones when the step leaves the history,
// - it keeps packed surfaces packed while travelling (see SurfaceStore.pack),
//   so going back 50 steps never needs 50 full-size surfaces at once.

import type { HistoryEntry, SurfaceSwap } from '../core/history/HistoryStack';
import type { ImageDocument } from '../core/document/ImageDocument';
import type { Layer, SurfaceId } from '../core/layers/Layer';
import type { EditorRenderer } from './EditorRenderer';
import type { SurfaceStore } from './SurfaceStore';

/** Whether the document shows this surface right now. */
export function isLiveSurface(doc: ImageDocument, id: SurfaceId): boolean {
	return doc.selection.maskId === id || doc.layers.some((l) => l.surfaceId === id);
}

export interface SurfaceEntryOptions {
	label: string;
	/** Surfaces before / after the step (null: there was / is none). */
	swaps: SurfaceSwap[] | (() => SurfaceSwap[]);
	/** Further surfaces only this step uses (freed by `onDispose`). */
	copies?: () => SurfaceId[];
	undo: () => void;
	redo: () => void;
	onDispose?: (applied: boolean) => void;
}

export function surfaceEntry(surfaces: SurfaceStore, doc: ImageDocument, o: SurfaceEntryOptions): HistoryEntry {
	const list = o.swaps;
	const swaps = typeof list === 'function' ? list : () => list;
	const travel = (to: 'before' | 'after', run: () => void) => {
		const from = to === 'before' ? 'after' : 'before';
		// The state being entered is needed in full, the one being left is
		// stored as the same small patch the other way round.
		const patches = swaps().map((s) => {
			const target = s[to];
			const source = s[from];
			return target && source ? { source, target, rect: surfaces.unpackFrom(target, source) } : null;
		});
		run();
		for (const p of patches) {
			if (p?.rect && !isLiveSurface(doc, p.source)) surfaces.pack(p.source, p.target, p.rect);
		}
	};
	return {
		label: o.label,
		swaps,
		copies: o.copies,
		undo: () => travel('before', o.undo),
		redo: () => travel('after', o.redo),
		dispose: (applied) => {
			// Nothing in the history can reach the state before an applied step
			// that is dropped, nor the one after an undone step.
			for (const s of swaps()) {
				const id = applied ? s.before : s.after;
				if (id && !isLiveSurface(doc, id)) surfaces.dispose(id);
			}
			o.onDispose?.(applied);
		}
	};
}

/** The usual step: one layer moves from surface `before` to `after`. */
export function layerSwapEntry(
	renderer: EditorRenderer,
	doc: ImageDocument,
	layer: Layer,
	label: string,
	before: SurfaceId,
	after: SurfaceId
): HistoryEntry {
	const swap = (from: SurfaceId, to: SurfaceId) => {
		if (layer.surfaceId !== from) return;
		layer.surfaceId = to;
		renderer.rebuildActiveLayers();
	};
	return surfaceEntry(renderer.surfaces, doc, {
		label,
		swaps: [{ before, after }],
		undo: () => swap(after, before),
		redo: () => swap(before, after)
	});
}
