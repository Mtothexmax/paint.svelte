// Layer: services. Layer metadata operations on the active document, each
// recorded in the doc history so they undo/redo cleanly. Pixel changes stay in
// their own raster commands (region snapshots).

import { m } from '../i18n';
import { newId } from '../core/id';
import { documentRegistry } from '../core/document/registry';
import { createRasterLayer, isLayerBlendMode, LAYER_BLEND_MODES, type Layer } from '../core/layers/Layer';
import { getEditorRenderer } from '../render/EditorRenderer';
import { documentToPngBlob } from '../render/export';
import { finishFloatingMove } from '../state/moveTransform';
import { showNotice } from '../state/ui';
import { surfaceEntry } from '../render/surfaceHistory';

function touch(doc: import('../core/document/ImageDocument').ImageDocument) {
	doc.setDirty(true);
	documentRegistry.notifyChange(doc);
}

function rebuild() {
	getEditorRenderer().rebuildActiveLayers();
}

function activeDoc() {
	return documentRegistry.active;
}

function ensureActive(doc: import('../core/document/ImageDocument').ImageDocument, removedId: string) {
	if (doc.activeLayerId === removedId || !doc.layers.some((l) => l.id === doc.activeLayerId)) {
		const last = doc.layers[doc.layers.length - 1];
		if (last) doc.activeLayerId = last.id;
	}
}

/** Adds a new empty raster layer on top. */
export function addLayer(): void {
	const doc = activeDoc();
	if (!doc) return;
	finishFloatingMove();
	const renderer = getEditorRenderer();
	const surfaceId = renderer.surfaces.create(doc.width, doc.height);
	const name = m.layer_2({ layers: doc.layers.length + 1 });
	const layer = createRasterLayer(surfaceId, name);
	const index = doc.layers.length;

	doc.insertLayer(layer, index);
	doc.setActiveLayer(layer.id);
	rebuild();
	touch(doc);

	doc.history.push(surfaceEntry(renderer.surfaces, doc, {
		label: m.add_layer_2(),
		swaps: [{ before: null, after: surfaceId }],
		undo: () => {
			doc.removeLayer(layer.id);
			ensureActive(doc, layer.id);
			rebuild();
			documentRegistry.notifyChange(doc);
		},
		redo: () => {
			doc.insertLayer(layer, index);
			doc.setActiveLayer(layer.id);
			rebuild();
			documentRegistry.notifyChange(doc);
		}
	}));
}

/**
 * Adds a doc-sized bitmap as a new raster layer on top (File > Import as
 * Layers). One undo step per layer. The caller keeps the bitmap.
 */
export function addLayerFromBitmap(bitmap: ImageBitmap, name: string): void {
	const doc = activeDoc();
	if (!doc) return;
	finishFloatingMove();
	const renderer = getEditorRenderer();
	const surfaceId = renderer.surfaces.createFromBitmap(bitmap);
	const layer = createRasterLayer(surfaceId, name);
	const index = doc.layers.length;

	doc.insertLayer(layer, index);
	doc.setActiveLayer(layer.id);
	rebuild();
	touch(doc);

	doc.history.push(surfaceEntry(renderer.surfaces, doc, {
		label: m.import_layer(),
		swaps: [{ before: null, after: surfaceId }],
		undo: () => {
			doc.removeLayer(layer.id);
			ensureActive(doc, layer.id);
			rebuild();
			documentRegistry.notifyChange(doc);
		},
		redo: () => {
			doc.insertLayer(layer, index);
			doc.setActiveLayer(layer.id);
			rebuild();
			documentRegistry.notifyChange(doc);
		}
	}));
}

/** Deletes a layer (never the last one). */
export function deleteLayer(id?: string): void {
	const doc = activeDoc();
	if (!doc || doc.layers.length <= 1) return;
	const target = id ?? doc.activeLayerId ?? '';
	const index = doc.indexOfLayer(target);
	if (index < 0) return;
	finishFloatingMove();
	const layer = doc.layers[index];
	const renderer = getEditorRenderer();
	const surfaceId = layer.surfaceId;
	const wasActive = doc.activeLayerId === layer.id;

	doc.removeLayer(target);
	ensureActive(doc, target);
	rebuild();
	touch(doc);

	doc.history.push(surfaceEntry(renderer.surfaces, doc, {
		label: m.delete_layer_2(),
		swaps: [{ before: surfaceId, after: null }],
		undo: () => {
			doc.insertLayer(layer, index);
			if (wasActive) doc.setActiveLayer(layer.id);
			rebuild();
			documentRegistry.notifyChange(doc);
		},
		redo: () => {
			doc.removeLayer(layer.id);
			ensureActive(doc, layer.id);
			rebuild();
			documentRegistry.notifyChange(doc);
		}
	}));
}

/** Moves the given layer by `delta` (reorder). */
export function moveLayer(id: string, delta: number): void {
	const doc = activeDoc();
	if (!doc) return;
	const from = doc.indexOfLayer(id);
	if (from < 0) return;
	reorderLayer(id, from + delta);
}

/** Moves the given layer to the absolute stack index `to` (0 = bottom). */
export function reorderLayer(id: string, to: number): void {
	const doc = activeDoc();
	if (!doc) return;
	const from = doc.indexOfLayer(id);
	if (from < 0) return;
	to = Math.max(0, Math.min(doc.layers.length - 1, to));
	if (to === from) return;
	finishFloatingMove();

	doc.moveLayer(id, to);
	rebuild();
	touch(doc);

	doc.history.push({
		label: m.reorder_layer(),
		undo: () => {
			doc.moveLayer(id, from);
			rebuild();
			documentRegistry.notifyChange(doc);
		},
		redo: () => {
			doc.moveLayer(id, to);
			rebuild();
			documentRegistry.notifyChange(doc);
		},
		dispose: () => {}
	});
}

/**
 * Renames a layer (undoable). Text layers are skipped — their name is
 * auto-derived from the text content by the text service and is not
 * user-editable.
 */
export function setLayerName(id: string, name: string): void {
	const doc = activeDoc();
	if (!doc) return;
	const layer = doc.layers.find((l) => l.id === id);
	if (!layer) return;
	if (layer.kind === 'text') return;
	const trimmed = name.trim();
	if (!trimmed || trimmed === layer.name) return;
	const old = layer.name;

	layer.name = trimmed;
	rebuild();
	touch(doc);
	documentRegistry.notifyChange(doc);

	doc.history.push({
		label: m.rename_layer(),
		undo: () => {
			layer.name = old;
			rebuild();
			documentRegistry.notifyChange(doc);
		},
		redo: () => {
			layer.name = trimmed;
			rebuild();
			documentRegistry.notifyChange(doc);
		},
		dispose: () => {}
	});
}

/** Sets a layer's visibility (undoable). */
export function setLayerVisibility(id: string, visible: boolean): void {
	const doc = activeDoc();
	if (!doc) return;
	const layer = doc.layers.find((l) => l.id === id);
	if (!layer || layer.visible === visible) return;
	const old = layer.visible;

	doc.setLayerVisible(id, visible);
	rebuild();
	touch(doc);

	doc.history.push({
		label: visible ? m.show_layer_2() : m.hide_layer_2(),
		undo: () => {
			doc.setLayerVisible(id, old);
			rebuild();
			documentRegistry.notifyChange(doc);
		},
		redo: () => {
			doc.setLayerVisible(id, visible);
			rebuild();
			documentRegistry.notifyChange(doc);
		},
		dispose: () => {}
	});
}

/**
 * Live-opacity preview (no history/dirty entry — used while dragging the
 * slider; only the final value is committed via commitLayerOpacity).
 */
export function setLayerOpacityLive(id: string, opacity: number): void {
	const doc = activeDoc();
	if (!doc) return;
	doc.setLayerOpacity(id, opacity);
	rebuild();
	documentRegistry.notifyChange(doc);
}

/**
 * Commits one opacity change as a SINGLE history entry (called on slider
 * release). `from` is the opacity at the start of the drag gesture.
 */
export function commitLayerOpacity(id: string, from: number, to: number): void {
	const doc = activeDoc();
	if (!doc) return;
	const layer = doc.layers.find((l) => l.id === id);
	if (!layer) return;
	const value = Math.max(0, Math.min(1, to));
	const old = Math.max(0, Math.min(1, from));
	if (Math.abs(old - value) < 1e-6) return;

	doc.setLayerOpacity(id, value);
	rebuild();
	touch(doc);

	doc.history.push({
		label: m.layer_opacity_2(),
		undo: () => {
			doc.setLayerOpacity(id, old);
			rebuild();
			documentRegistry.notifyChange(doc);
		},
		redo: () => {
			doc.setLayerOpacity(id, value);
			rebuild();
			documentRegistry.notifyChange(doc);
		},
		dispose: () => {}
	});
}

/** Selects the active layer (not part of history). */
export function selectLayer(id: string): void {
	const doc = activeDoc();
	if (!doc) return;
	finishFloatingMove();
	doc.setActiveLayer(id);
	documentRegistry.notifyChange(doc);
}

/** Merges the active layer down into the layer below it (opacity + blend
 * mode applied, undoable). No-op when the active layer is the bottom one. */
export function mergeDown(): void {
	const doc = activeDoc();
	if (!doc) return;
	const index = doc.indexOfLayer(doc.activeLayerId ?? '');
	if (index <= 0) return;
	finishFloatingMove();
	const renderer = getEditorRenderer();
	const surfaces = renderer.surfaces;
	const active = doc.layers[index];
	const below = doc.layers[index - 1];
	const belowBefore = below.surfaceId;

	const merged = surfaces.copyRegion(belowBefore, { x: 0, y: 0, width: doc.width, height: doc.height });
	surfaces.compositeLayer(active.surfaceId, merged, active.opacity, active.blendMode);

	const activeId = active.id;
	const belowId = below.id;
	doc.removeLayer(activeId);
	below.surfaceId = merged;
	doc.setActiveLayer(belowId);
	rebuild();
	touch(doc);

	doc.history.push(surfaceEntry(surfaces, doc, {
		label: m.merge_down(),
		swaps: [
			{ before: belowBefore, after: merged },
			{ before: active.surfaceId, after: null }
		],
		undo: () => {
			below.surfaceId = belowBefore;
			doc.insertLayer(active, index);
			doc.setActiveLayer(activeId);
			rebuild();
			documentRegistry.notifyChange(doc);
		},
		redo: () => {
			below.surfaceId = merged;
			doc.removeLayer(activeId);
			ensureActive(doc, activeId);
			rebuild();
			documentRegistry.notifyChange(doc);
		}
	}));
}

/** Flattens the image: composites all visible layers (opacity + blend modes
 * + live effects — pixel-identical to Save As PNG) into a single layer,
 * replacing the whole stack. Hidden layers are dropped. Undoable. No-op
 * when there is only one layer. */
export async function flattenImage(): Promise<void> {
	const doc = activeDoc();
	if (!doc || doc.layers.length <= 1) return;
	finishFloatingMove();
	const renderer = getEditorRenderer();
	const surfaces = renderer.surfaces;
	let blob: Blob;
	try {
		blob = await documentToPngBlob(renderer, doc);
	} catch (err) {
		console.error(err);
		showNotice(m.could_not_flatten_the_image(), 'error');
		return;
	}
	let bitmap: ImageBitmap;
	try {
		bitmap = await createImageBitmap(blob);
	} catch (err) {
		console.error(err);
		showNotice(m.could_not_flatten_the_image(), 'error');
		return;
	}
	const surfaceId = surfaces.createFromBitmap(bitmap);
	bitmap.close();

	const before = [...doc.layers];
	const beforeActive = doc.activeLayerId;
	const flat = createRasterLayer(surfaceId, m.background_2());

	doc.layers.splice(0, doc.layers.length, flat);
	doc.setActiveLayer(flat.id);
	rebuild();
	touch(doc);

	doc.history.push(surfaceEntry(surfaces, doc, {
		label: m.flatten_image(),
		swaps: [{ before: null, after: surfaceId }, ...before.map((l) => ({ before: l.surfaceId, after: null }))],
		undo: () => {
			doc.layers.splice(0, doc.layers.length, ...before);
			doc.setActiveLayer(beforeActive);
			rebuild();
			documentRegistry.notifyChange(doc);
		},
		redo: () => {
			doc.layers.splice(0, doc.layers.length, flat);
			doc.setActiveLayer(flat.id);
			rebuild();
			documentRegistry.notifyChange(doc);
		}
	}));
}

/** Duplicates the given layer (pixels copied via GPU region copy). */
export function duplicateLayer(id: string): void {
	const doc = activeDoc();
	if (!doc) return;
	const src = doc.layers.find((l) => l.id === id);
	if (!src) return;
	finishFloatingMove();
	const renderer = getEditorRenderer();
	const copyId = renderer.surfaces.copyRegion(src.surfaceId, {
		x: 0,
		y: 0,
		width: doc.width,
		height: doc.height
	});
	const layer: Layer = {
		...src,
		id: newId('layer'),
		surfaceId: copyId,
		name: `${src.name} copy`,
		...(src.text ? { text: { ...src.text, color: { ...src.text.color } } } : null)
	};
	const index = doc.indexOfLayer(id) + 1;
	doc.insertLayer(layer, index);
	doc.setActiveLayer(layer.id);
	rebuild();
	touch(doc);

	doc.history.push(surfaceEntry(renderer.surfaces, doc, {
		label: m.duplicate_layer_2(),
		swaps: [{ before: null, after: copyId }],
		undo: () => {
			doc.removeLayer(layer.id);
			ensureActive(doc, layer.id);
			rebuild();
			documentRegistry.notifyChange(doc);
		},
		redo: () => {
			doc.insertLayer(layer, index);
			doc.setActiveLayer(layer.id);
			rebuild();
			documentRegistry.notifyChange(doc);
		}
	}));
}

/** Sets a layer's blend mode (undoable). Unknown ids are ignored. */
export function setLayerBlendMode(id: string, mode: string): void {
	if (!isLayerBlendMode(mode)) return;
	const doc = activeDoc();
	if (!doc) return;
	const layer = doc.layers.find((l) => l.id === id);
	if (!layer || layer.blendMode === mode) return;
	const old = layer.blendMode;

	layer.blendMode = mode;
	rebuild();
	touch(doc);

	doc.history.push({
		label: m.layer_blend_mode(),
		undo: () => {
			layer.blendMode = old;
			rebuild();
			documentRegistry.notifyChange(doc);
		},
		redo: () => {
			layer.blendMode = mode;
			rebuild();
			documentRegistry.notifyChange(doc);
		},
		dispose: () => {}
	});
}

/** Blend-mode dropdown options (id + display label). */
export const BLEND_MODE_OPTIONS: Array<{ id: (typeof LAYER_BLEND_MODES)[number]; label: string }> = [
	{ id: 'normal', label: m.normal() },
	{ id: 'multiply', label: m.multiply() },
	{ id: 'screen', label: m.screen() },
	{ id: 'overlay', label: m.overlay() },
	{ id: 'darken', label: m.darken() },
	{ id: 'lighten', label: m.lighten() },
	{ id: 'color-dodge', label: m.color_dodge() },
	{ id: 'color-burn', label: m.color_burn() },
	{ id: 'hard-light', label: m.hard_light() },
	{ id: 'soft-light', label: m.soft_light() },
	{ id: 'difference', label: m.difference() },
	{ id: 'exclusion', label: m.exclusion() },
	{ id: 'add', label: m.additive() }
];

/** Current layer snapshot for a document (used by the Layers panel). */
export interface LayerRow {
	id: string;
	name: string;
	visible: boolean;
	opacity: number;
	blendMode: string;
	active: boolean;
	index: number;
	isText: boolean;
	/** Active layer effect count (for the fx badge). */
	effectCount: number;
}

export function layerRows(doc: import('../core/document/ImageDocument').ImageDocument): LayerRow[] {
	// top-most first in the panel
	return [...doc.layers]
		.reverse()
		.map((l, i, arr) => ({
			id: l.id,
			name: l.name,
			visible: l.visible,
			opacity: l.opacity,
			blendMode: isLayerBlendMode(l.blendMode) ? l.blendMode : 'normal',
			active: l.id === doc.activeLayerId,
			index: arr.length - 1 - i,
			isText: l.kind === 'text',
			effectCount: l.effects?.filter((e) => e.enabled).length ?? 0
		}));
}

/**
 * Mirrors the whole active layer (Layers ▸ Flip Horizontal / Vertical, as in
 * Pinta / Paint.NET): left↔right or top↔bottom around the canvas centre.
 * One undoable step. Text layers are left alone (their pixels come from the
 * editable text and would be redrawn unmirrored).
 */
export function flipLayer(direction: 'horizontal' | 'vertical'): void {
	const doc = activeDoc();
	const layer = doc?.activeLayer;
	if (!doc || !layer) return;
	if (layer.kind !== 'raster' || layer.text) {
		showNotice(m.text_layers_cannot_be_flipped(), 'error');
		return;
	}
	finishFloatingMove();
	const renderer = getEditorRenderer();
	const surfaces = renderer.surfaces;
	const w = doc.width;
	const h = doc.height;
	const beforeId = layer.surfaceId;
	const afterId = surfaces.create(w, h);
	surfaces.clear(afterId);
	// Mirroring exactly around the centre maps pixel centres onto pixel
	// centres, so nothing is resampled.
	surfaces.blitTransformed(
		beforeId,
		afterId,
		w / 2,
		h / 2,
		w / 2,
		h / 2,
		0,
		0,
		direction === 'horizontal' ? -1 : 1,
		direction === 'vertical' ? -1 : 1,
		0,
		'normal'
	);
	layer.surfaceId = afterId;
	rebuild();
	touch(doc);
	doc.history.push(surfaceEntry(surfaces, doc, {
		label: direction === 'horizontal' ? m.flip_layer_horizontal() : m.flip_layer_vertical(),
		swaps: [{ before: beforeId, after: afterId }],
		undo: () => {
			layer.surfaceId = beforeId;
			rebuild();
			documentRegistry.notifyChange(doc);
		},
		redo: () => {
			layer.surfaceId = afterId;
			rebuild();
			documentRegistry.notifyChange(doc);
		}
	}));
}
