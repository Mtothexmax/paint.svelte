// Layer: services. Magic-wand selection: grows the SAME flood-fill region as
// the paint bucket (render/fill — tolerance + contiguous/global scope) but
// commits it as a SELECTION instead of paint. The result is a composite
// (mask-authoritative) selection like add/subtract shapes produce, so ants,
// move, delete and effects all work unchanged. Selections are not undoable
// in this app (same as the shape tools).
//
// Live re-apply (Paint.NET): while the last wand selection is still the
// current selection (same document and layer pixels, nothing selected since),
// changing tolerance or flood mode rebuilds it from its original click —
// combined with the selection as it was BEFORE that click for add/subtract.

import { m } from '../i18n';
import { get } from 'svelte/store';
import { documentRegistry } from '../core/document/registry';
import { getEditorRenderer, hasEditorRenderer } from '../render/EditorRenderer';
import { buildFillMaskSurface, maskHasContent, readLayerStraight, uploadMaskSurface } from '../render/fill';
import { smartWandMask } from '../render/smartWand';
import {
	prepareSuperSmart,
	prepareSuperSmartClick,
	superSmartMask,
	type SuperSmartClick,
	type SuperSmartLayer
} from '../render/superSmartWand';
import { boundsOfLoops, subtractMasks, unionMasks } from '../render/selection';
import type { SelectionMode } from '../state/ui';
import { fillTolerance, fillFloodMode, wandAlgorithm, type FloodMode, type WandAlgorithm } from '../state/fill';
import type { SurfaceId } from '../core/layers/Layer';
import type { SelectionModel } from '../core/selection/SelectionModel';
import { lastSelectionRecord, recordSelection, refreshSelectionRecord, type SelectionRecord } from './selectionHistory';

interface WandRecord {
	docId: string;
	layerId: string;
	/** Layer pixels the wand sampled (a stroke/fill since makes it stale). */
	layerSurfaceId: SurfaceId;
	seedX: number;
	seedY: number;
	selMode: SelectionMode;
	/** Add/subtract: the selection mask before the click (owned here). */
	baseMaskId: SurfaceId | null;
	/** The selection mask this wand click produced. */
	resultMaskId: SurfaceId;
	/** Its outline array: every other selection change replaces it (the mask
	 * surface itself is pooled and can be rewritten in place). */
	resultLoops: SelectionModel['outlineLoops'];
	/** Its history entry: a tolerance change updates it in place. */
	history: SelectionRecord | null;
	tolerance: number;
	floodMode: FloodMode;
	algorithm: WandAlgorithm;
}

let lastWand: WandRecord | null = null;

/** Forgets the live wand selection, releasing its kept base mask. */
function dropLastWand(): void {
	const rec = lastWand;
	lastWand = null;
	if (!rec?.baseMaskId || !hasEditorRenderer()) return;
	const doc = documentRegistry.getById(rec.docId);
	const surfaces = getEditorRenderer().surfaces;
	if (doc?.selection.maskId === rec.baseMaskId) return;
	if (surfaces.has(rec.baseMaskId)) surfaces.dispose(rec.baseMaskId);
}

/**
 * Wand outcome (drives the canvas notice):
 * - 'ok': selection committed;
 * - 'out-of-bounds': seed outside the canvas;
 * - 'empty': no matching pixels (e.g. tolerance 0 on a dithered edge);
 * - 'no-selection': subtract mode with nothing selected;
 * - 'failed': no doc/layer or the mask build failed.
 */
export type WandResult = 'ok' | 'out-of-bounds' | 'empty' | 'no-selection' | 'failed';

/**
 * Selects the flood region at `seed` (image px, may be fractional — snapped
 * here) under `mode` (replace/add/subtract — Ctrl/Shift/Alt and right-button
 * behave like the other selection tools). Tolerance + contiguous/global come
 * from the shared fill settings.
 */
export function applyWandSelection(seedX: number, seedY: number, mode: SelectionMode): WandResult {
	const result = recordSelection(m.magic_wand(), () => applyWandSelectionImpl(seedX, seedY, mode), (r) => r === 'ok');
	if (result === 'ok' && lastWand) lastWand.history = lastSelectionRecord();
	return result;
}

function applyWandSelectionImpl(seedX: number, seedY: number, mode: SelectionMode): WandResult {
	const doc = documentRegistry.active;
	if (!doc || !hasEditorRenderer()) return 'failed';
	const layer = doc.activeLayer;
	if (!layer) return 'failed';
	const x = Math.floor(seedX);
	const y = Math.floor(seedY);
	if (x < 0 || y < 0 || x >= doc.width || y >= doc.height) return 'out-of-bounds';
	dropLastWand();

	const renderer = getEditorRenderer();
	const surfaces = renderer.surfaces;
	const tolerance = get(fillTolerance);
	const floodMode = get(fillFloodMode);
	const algorithm = get(wandAlgorithm);
	console.info('[wand]', `click=(${x},${y}) tol=${tolerance} mode=${floodMode} algo=${algorithm} selMode=${mode}`);

	const sel = doc.selection;
	const hasCurrent = !!(sel.active && sel.maskId && surfaces.has(sel.maskId));
	if (mode === 'subtract' && !hasCurrent) return 'no-selection';
	const baseMaskId = mode !== 'replace' && hasCurrent ? sel.maskId : null;

	const wandMask = buildWandMask(layer.surfaceId, x, y, tolerance, floodMode, algorithm);
	if (wandMask === 'failed' || wandMask === 'empty') return wandMask;

	const previous = sel.maskId;
	const result = combineAndCommit(wandMask, baseMaskId, mode);
	// The pre-click mask is kept for add/subtract (live re-apply needs it);
	// a replaced one is released.
	if (!baseMaskId && previous && previous !== result && surfaces.has(previous)) surfaces.dispose(previous);
	lastWand = {
		docId: doc.id,
		layerId: layer.id,
		layerSurfaceId: layer.surfaceId,
		seedX: x,
		seedY: y,
		selMode: mode,
		baseMaskId,
		resultMaskId: result,
		resultLoops: sel.outlineLoops,
		history: null,
		tolerance,
		floodMode,
		algorithm
	};
	return 'ok';
}

/** The wand region at (x, y) of `layerSurfaceId` as a mask surface. */
function buildWandMask(
	layerSurfaceId: SurfaceId,
	x: number,
	y: number,
	tolerance: number,
	floodMode: FloodMode,
	algorithm: WandAlgorithm
): SurfaceId | 'failed' | 'empty' {
	const doc = documentRegistry.active!;
	const renderer = getEditorRenderer();
	if (algorithm === 'smart') return buildSmartMask(layerSurfaceId, x, y, tolerance, floodMode);
	if (algorithm === 'supersmart') return buildSuperSmartMask(layerSurfaceId, x, y, tolerance, floodMode);
	const wandMask = buildFillMaskSurface(renderer, layerSurfaceId, doc.width, doc.height, {
		x,
		y,
		tolerance,
		mode: floodMode
	});
	if (!wandMask) return 'failed';
	if (!maskHasContent(renderer, wandMask, doc.width, doc.height)) {
		renderer.surfaces.dispose(wandMask);
		return 'empty';
	}
	return wandMask;
}

function buildSmartMask(
	layerSurfaceId: SurfaceId,
	x: number,
	y: number,
	tolerance: number,
	floodMode: FloodMode
): SurfaceId | 'failed' | 'empty' {
	const doc = documentRegistry.active!;
	const renderer = getEditorRenderer();
	const t0 = performance.now();
	const data = readLayerStraight(renderer, layerSurfaceId, doc.width, doc.height);
	if (!data) return 'failed';
	const mask = smartWandMask(data, doc.width, doc.height, x, y, tolerance, floodMode);
	const up = uploadMaskSurface(renderer.surfaces, mask, doc.width, doc.height);
	console.info('[wand]', `smart (Lab ΔE00) ${Math.round(performance.now() - t0)}ms pixels=${up.count}`);
	if (up.count === 0) {
		renderer.surfaces.dispose(up.id);
		return 'empty';
	}
	return up.id;
}

/** Super Smart caches: the per-layer analysis (superpixels, graph, palette)
 * keyed by a pixel hash, and the per-click model — so tolerance drags and
 * repeat clicks only redo the cheap parts. Released after 30 s idle. */
let ssLayer: { hash: number; prep: SuperSmartLayer } | null = null;
let ssClick: { key: string; click: SuperSmartClick } | null = null;
let ssTimer: ReturnType<typeof setTimeout> | null = null;

function touchSuperSmart(): void {
	if (ssTimer) clearTimeout(ssTimer);
	ssTimer = setTimeout(() => {
		ssLayer = null;
		ssClick = null;
		ssTimer = null;
	}, 30_000);
}

/** FNV-1a over the pixels as 32-bit words. */
function hashPixels(data: Uint8ClampedArray): number {
	const words = new Uint32Array(data.buffer, data.byteOffset, data.byteLength >> 2);
	let h = 0x811c9dc5;
	for (let i = 0; i < words.length; i++) h = Math.imul(h ^ words[i], 0x01000193);
	return h >>> 0;
}

function buildSuperSmartMask(
	layerSurfaceId: SurfaceId,
	x: number,
	y: number,
	tolerance: number,
	floodMode: FloodMode
): SurfaceId | 'failed' | 'empty' {
	const doc = documentRegistry.active!;
	const renderer = getEditorRenderer();
	const t0 = performance.now();
	const data = readLayerStraight(renderer, layerSurfaceId, doc.width, doc.height);
	if (!data) return 'failed';
	const hash = hashPixels(data);
	const t1 = performance.now();
	let layer =
		ssLayer && ssLayer.hash === hash && ssLayer.prep.W === doc.width && ssLayer.prep.H === doc.height ? ssLayer.prep : null;
	if (!layer) {
		layer = prepareSuperSmart(data, doc.width, doc.height);
		ssLayer = { hash, prep: layer };
		ssClick = null;
	}
	const t2 = performance.now();
	const key = `${Math.floor(x)},${Math.floor(y)},${floodMode}`;
	let click = ssClick && ssClick.key === key && ssClick.click.layer === layer ? ssClick.click : null;
	if (!click) {
		click = prepareSuperSmartClick(layer, data, x, y, floodMode);
		ssClick = { key, click };
	}
	const t3 = performance.now();
	touchSuperSmart();
	const mask = superSmartMask(click, data, tolerance);
	const t4 = performance.now();
	const up = uploadMaskSurface(renderer.surfaces, mask, doc.width, doc.height);
	console.info(
		'[wand]',
		`super smart read=${Math.round(t1 - t0)}ms layer=${Math.round(t2 - t1)}ms click=${Math.round(t3 - t2)}ms ` +
			`solve+band=${Math.round(t4 - t3)}ms total=${Math.round(performance.now() - t0)}ms ` +
			`superpixels=${layer.nsp} fallback=${click.fallback} pixels=${up.count}`
	);
	if (up.count === 0) {
		renderer.surfaces.dispose(up.id);
		return 'empty';
	}
	return up.id;
}

/**
 * Makes `wandMask` (owned; consumed) the selection — alone, or added to /
 * subtracted from `baseMaskId` (left untouched). Returns the new mask id.
 */
function combineAndCommit(wandMask: SurfaceId, baseMaskId: SurfaceId | null, mode: SelectionMode): SurfaceId {
	const doc = documentRegistry.active!;
	const renderer = getEditorRenderer();
	const surfaces = renderer.surfaces;
	let maskId = wandMask;
	if (baseMaskId) {
		maskId =
			mode === 'add'
				? unionMasks(surfaces, baseMaskId, wandMask, doc.width, doc.height)
				: subtractMasks(surfaces, baseMaskId, wandMask, doc.width, doc.height);
		surfaces.dispose(wandMask);
	}
	const sel = doc.selection;
	sel.maskId = maskId;
	sel.active = true;
	sel.kind = 'lasso';
	sel.rect = null;
	sel.points = null;
	sel.composite = true;
	sel.inverted = false;
	sel.outlineLoops = renderer.computeMaskOutline(maskId, doc.width, doc.height);
	sel.bounds = sel.outlineLoops.length ? boundsOfLoops(sel.outlineLoops) : null;
	// A subtract that empties the selection leaves no ants — drop it cleanly.
	if (mode === 'subtract' && !sel.outlineLoops.length) sel.active = false;
	renderer.refreshActiveSelection();
	documentRegistry.notifyChange(doc);
	return maskId;
}

/**
 * Rebuilds the live wand selection with the CURRENT tolerance / flood mode.
 * No-op (and the record is dropped) once it is no longer the current
 * selection: another selection, deselect, painted layer, other doc/layer.
 */
export function reapplyLastWand(): boolean {
	const rec = lastWand;
	if (!rec || !hasEditorRenderer()) return false;
	const doc = documentRegistry.active;
	const layer = doc?.layers.find((l) => l.id === rec.layerId);
	const sel = doc?.selection;
	const current =
		doc &&
		doc.id === rec.docId &&
		layer &&
		layer.surfaceId === rec.layerSurfaceId &&
		sel &&
		sel.maskId === rec.resultMaskId &&
		sel.outlineLoops === rec.resultLoops &&
		sel.composite &&
		(sel.active || rec.selMode === 'subtract');
	if (!current) {
		dropLastWand();
		return false;
	}
	const tolerance = get(fillTolerance);
	const floodMode = get(fillFloodMode);
	const algorithm = get(wandAlgorithm);
	if (tolerance === rec.tolerance && floodMode === rec.floodMode && algorithm === rec.algorithm) return true;
	const surfaces = getEditorRenderer().surfaces;
	if (rec.baseMaskId && !surfaces.has(rec.baseMaskId)) {
		dropLastWand();
		return false;
	}
	const wandMask = buildWandMask(layer.surfaceId, rec.seedX, rec.seedY, tolerance, floodMode, algorithm);
	if (wandMask === 'failed' || wandMask === 'empty') return false;
	const stale = rec.resultMaskId;
	rec.resultMaskId = combineAndCommit(wandMask, rec.baseMaskId, rec.selMode);
	rec.resultLoops = sel.outlineLoops;
	// Undo/redo: the wand's history step now ends in this selection.
	if (rec.history) refreshSelectionRecord(rec.history);
	rec.tolerance = tolerance;
	rec.floodMode = floodMode;
	rec.algorithm = algorithm;
	if (stale !== rec.resultMaskId && stale !== rec.baseMaskId && surfaces.has(stale)) surfaces.dispose(stale);
	return true;
}

// Tolerance / flood-mode edits live-update the last wand selection (no-op
// when there is none — including the immediate subscribe call).
fillTolerance.subscribe(() => {
	reapplyLastWand();
});
fillFloodMode.subscribe(() => {
	reapplyLastWand();
});
wandAlgorithm.subscribe(() => {
	reapplyLastWand();
});
