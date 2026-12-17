// Layer: services. Undo/redo for selection changes (Paint.NET: every
// selection change is a history step). `recordSelection` wraps an operation:
// it snapshots the selection before and after — geometry plus a COPY of the
// mask pixels — and pushes one entry whose undo/redo restore those snapshots.
//
// Restoring writes the pixels back under the mask's ORIGINAL surface id
// (SurfaceStore.restoreCopy), so other history entries that refer to a mask
// by id (Move Selection) keep working. Nested calls (an operation that calls
// another one, e.g. Invert → Deselect) record only the outermost.

import type { ImageDocument } from '../core/document/ImageDocument';
import type { HistoryEntry } from '../core/history/HistoryStack';
import type { SelectionModel } from '../core/selection/SelectionModel';
import type { SurfaceId } from '../core/layers/Layer';
import { documentRegistry } from '../core/document/registry';
import { getEditorRenderer, hasEditorRenderer } from '../render/EditorRenderer';
import { finishFloatingMove } from '../state/moveTransform';

interface SelectionSnapshot {
	model: SelectionModel;
	/** Copy of the mask pixels (only while the selection is active). */
	maskCopy: SurfaceId | null;
}

/** A pushed selection entry whose "after" state can still be refreshed
 * (the magic wand re-applies with a new tolerance in place). */
export interface SelectionRecord {
	readonly doc: ImageDocument;
	readonly entry: HistoryEntry;
	after: SelectionSnapshot;
}

let depth = 0;

function cloneModel(m: SelectionModel): SelectionModel {
	return {
		...m,
		rect: m.rect ? { ...m.rect } : null,
		points: m.points ? m.points.map((p) => ({ ...p })) : null,
		bounds: m.bounds ? { ...m.bounds } : null,
		outlineLoops: m.outlineLoops ? m.outlineLoops.map((loop) => loop.map((p) => ({ ...p }))) : null
	};
}

function snapshot(doc: ImageDocument): SelectionSnapshot {
	const surfaces = getEditorRenderer().surfaces;
	const sel = doc.selection;
	const maskCopy =
		sel.active && sel.maskId && surfaces.has(sel.maskId)
			? surfaces.copyRegion(sel.maskId, { x: 0, y: 0, width: doc.width, height: doc.height })
			: null;
	return { model: cloneModel(sel), maskCopy };
}

function disposeSnapshot(s: SelectionSnapshot): void {
	if (!s.maskCopy || !hasEditorRenderer()) return;
	const surfaces = getEditorRenderer().surfaces;
	if (surfaces.has(s.maskCopy)) surfaces.dispose(s.maskCopy);
	s.maskCopy = null;
}

function restore(doc: ImageDocument, s: SelectionSnapshot, leaving: SelectionSnapshot): void {
	const renderer = getEditorRenderer();
	const surfaces = renderer.surfaces;
	if (s.model.maskId && s.maskCopy && surfaces.has(s.maskCopy)) {
		surfaces.restoreCopy(s.model.maskId, s.maskCopy);
	}
	// The mask of the state being left is no longer shown; it is rebuilt
	// from its copy when that state comes back.
	const leavingId = leaving.model.maskId;
	if (leavingId && leavingId !== s.model.maskId && leaving.maskCopy && surfaces.has(leavingId)) {
		surfaces.dispose(leavingId);
	}
	Object.assign(doc.selection, cloneModel(s.model));
	renderer.refreshActiveSelection();
	documentRegistry.notifyChange(doc);
}

/**
 * Runs `run` (a selection change on the active document) and records it as
 * one undoable step labelled `label`. `changed(result)` says whether
 * anything happened (default: result !== false). Returns `run`'s result.
 */
export function recordSelection<T>(label: string, run: () => T, changed: (result: T) => boolean = (r) => r !== false): T {
	if (depth > 0 || !hasEditorRenderer()) return run();
	const doc = documentRegistry.active;
	if (!doc) return run();
	// A floating move is dropped first, so "before" is a settled state.
	finishFloatingMove();
	depth++;
	const before = snapshot(doc);
	let result: T;
	try {
		result = run();
	} catch (err) {
		disposeSnapshot(before);
		throw err;
	} finally {
		depth--;
	}
	if (!changed(result) || documentRegistry.active !== doc) {
		disposeSnapshot(before);
		return result;
	}
	pushEntry(doc, label, before);
	return result;
}

let lastRecord: SelectionRecord | null = null;

function pushEntry(doc: ImageDocument, label: string, before: SelectionSnapshot): SelectionRecord {
	const record: SelectionRecord = {
		doc,
		after: snapshot(doc),
		entry: {
			label,
			copies: () => [before.maskCopy, record.after.maskCopy].filter((id) => id !== null),
			undo: () => restore(doc, before, record.after),
			redo: () => restore(doc, record.after, before),
			dispose: () => {
				disposeSnapshot(before);
				disposeSnapshot(record.after);
				if (lastRecord === record) lastRecord = null;
			}
		}
	};
	doc.history.push(record.entry);
	lastRecord = record;
	return record;
}

/** The entry the last recorded selection change pushed (wand live update). */
export function lastSelectionRecord(): SelectionRecord | null {
	return lastRecord;
}

/** Re-snapshots a record's "after" state from the current selection, so a
 * change made in place (wand tolerance) is what redo brings back. */
export function refreshSelectionRecord(record: SelectionRecord): void {
	if (!hasEditorRenderer()) return;
	const fresh = snapshot(record.doc);
	disposeSnapshot(record.after);
	record.after = fresh;
	documentRegistry.notifyChange(record.doc);
}

// --- selection states held outside the history (paste) -------------------
// A paste changes the selection as part of its own single history entry
// (Pinta: "Paste" brings the previous selection back on undo), so it needs
// to keep and restore whole selection states itself.

/** An opaque copy of a document's selection (geometry + mask pixels). */
export type SelectionState = SelectionSnapshot;

/** Copies the current selection of `doc`. Release it with releaseSelectionState. */
export function captureSelectionState(doc: ImageDocument): SelectionState {
	return snapshot(doc);
}

/** Puts `state` back as the selection of `doc` (mask pixels written under
 * the state's own mask id, so entries referring to that id keep working). */
export function restoreSelectionState(doc: ImageDocument, state: SelectionState): void {
	const renderer = getEditorRenderer();
	const surfaces = renderer.surfaces;
	if (state.model.maskId && state.maskCopy && surfaces.has(state.maskCopy)) {
		surfaces.restoreCopy(state.model.maskId, state.maskCopy);
	}
	Object.assign(doc.selection, cloneModel(state.model));
	renderer.refreshActiveSelection();
}

export function releaseSelectionState(state: SelectionState): void {
	disposeSnapshot(state);
}
