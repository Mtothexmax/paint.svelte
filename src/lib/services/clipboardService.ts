// Layer: services. App-level clipboard (internal GPU surface) plus paste-as-
// new-layer. The clipboard is intentionally NOT per document: copy in tab A,
// paste into tab B works. Cut = Copy + one 'Cut' history entry (the erase).

import { m } from '../i18n';
import { documentRegistry } from '../core/document/registry';
import { createRasterLayer, type SurfaceId } from '../core/layers/Layer';
import type { Rect } from '../core/geometry';
import { getEditorRenderer, hasEditorRenderer } from '../render/EditorRenderer';
import { blitMaskedInto } from '../render/selection';
import { surfaceToPngThumbnailUrl, writeSurfaceToSystemClipboard, documentToPngBlob } from '../render/export';
import { extractStraightCanvas } from '../render/readback';
import { resizeCanvas } from '../render/resize';
import { openDialog, type PasteDialogPayload, type PasteOversizeChoice } from './dialogService';
import { deleteSelection, setRectSelectionUnrecorded } from './selectionService';
import { captureSelectionState, releaseSelectionState, restoreSelectionState, type SelectionState } from './selectionHistory';
import { openSurfaceAsDocument } from './fileService';
import { showNotice, statusBar } from '../state/ui';
import { fitView } from '../render/Viewport';
import { isDesktopApp, readClipboardImage } from '../platform/desktopFiles';
import { finishFloatingMove, pasteAsFloat, pasteFloatAvailable, type PasteFloatHooks } from '../state/moveTransform';
import type { ImageDocument } from '../core/document/ImageDocument';
import type { Layer } from '../core/layers/Layer';
import { surfaceEntry } from '../render/surfaceHistory';

interface ClipboardContent {
	surfaceId: SurfaceId;
	width: number;
	height: number;
	/** Where the pixels were copied from in the document (paste puts them back there). */
	x: number;
	y: number;
}

let content: ClipboardContent | null = null;

/**
 * Where the next paste goes (Pinta): 'layer' (Ctrl+V) floats the image over
 * the ACTIVE layer, 'newLayer' (Ctrl+Shift+V) first adds an empty layer
 * above it and floats the image there. Either way Move Selected Pixels
 * takes over, the selection is the pasted rectangle and the pixels are
 * placed when the float is finished. Reset to 'layer' by every paste.
 */
export type PasteTarget = 'layer' | 'newLayer';
let nextPasteTarget: PasteTarget = 'layer';

/** Sets the target of the next paste (the keyboard handler knows Shift). */
export function setNextPasteTarget(t: PasteTarget): void {
	nextPasteTarget = t;
}

function takePasteTarget(): PasteTarget {
	const t = nextPasteTarget;
	nextPasteTarget = 'layer';
	return t;
}

/**
 * Origin and size of the last copy made in this app. Ctrl+V usually pastes
 * through the SYSTEM clipboard (see onSystemClipboard), which only carries
 * pixels; an image of exactly this size is taken to be that copy and goes
 * back to the same position, like in Paint.NET.
 */
let lastCopy: { x: number; y: number; width: number; height: number } | null = null;

/**
 * True once a copy has successfully mirrored its pixels onto the SYSTEM
 * clipboard. When that is the case Ctrl+V is left to the browser, so whatever
 * is really on the OS clipboard (a Paint.NET selection, a screenshot, …) wins
 * over our internal copy.
 */
let onSystemClipboard = false;

/** True when the last copy reached the system clipboard, so the browser's own
 * paste event can be trusted to deliver the image. */
export function systemClipboardHasImage(): boolean {
	return onSystemClipboard;
}

/** True when an internal clipboard image is available. */
export function hasClipboardImage(): boolean {
	return !!content;
}

function dropContent(): void {
	if (content && hasEditorRenderer()) {
		getEditorRenderer().surfaces.dispose(content.surfaceId);
	}
	content = null;
}

// --- pasting foreign images (DIB tolerance) -------------------------------
// Clipboard managers like Ditto serve CF_DIB: BMP pixels WITHOUT the 14-byte
// file header (which native apps like Paint.NET read directly). Browsers may
// expose those bytes as image/bmp — or with no usable MIME type at all — and
// the image decoder then chokes on the missing header. Sniffing for a bare
// DIB and wrapping it in a file header makes those pastes work.

/** BITMAPINFOHEADER sizes (v3 + v4 + v5) a bare DIB can start with. */
const DIB_HEADER_SIZES = new Set([40, 52, 56, 108, 124]);

/** True when bytes look like a bare CF_DIB rather than a BMP file ('BM'). */
function isBareDib(bytes: Uint8Array): boolean {
	if (bytes.length < 4) return false;
	if (bytes[0] === 0x42 && bytes[1] === 0x4d) return false;
	const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
	return DIB_HEADER_SIZES.has(view.getUint32(0, true));
}

/** Wraps bare DIB bytes in a BMP file header so image decoders accept them.
 * Palette/bitfield handling covers 1/4/8-bit paletted and BI_BITFIELDS
 * data; anything truncated throws. */
function dibToBmpBlob(dib: Uint8Array): Blob {
	const view = new DataView(dib.buffer, dib.byteOffset, dib.byteLength);
	const infoSize = view.getUint32(0, true);
	const bitCount = view.getUint16(14, true);
	const compression = view.getUint32(16, true);
	const colorsUsed = view.getUint32(32, true);
	let paletteBytes: number;
	if (compression === 3) {
		paletteBytes = 12; // BI_BITFIELDS color masks
	} else if (bitCount <= 8) {
		paletteBytes = (colorsUsed || 1 << bitCount) * 4;
	} else {
		paletteBytes = 0;
	}
	if (14 + infoSize + paletteBytes > dib.length) throw new Error(m.truncated_dib());
	const header = new DataView(new ArrayBuffer(14));
	header.setUint16(0, 0x4d42, true); // 'BM'
	header.setUint32(2, 14 + dib.length, true);
	header.setUint32(6, 0, true); // reserved
	header.setUint32(10, 14 + infoSize + paletteBytes, true); // bfOffBits
	// Exact copy: BlobPart requires ArrayBufferView<ArrayBuffer>.
	return new Blob([header.buffer, new Uint8Array(dib)], { type: 'image/bmp' });
}

/** Decodes an image blob from the clipboard, tolerating bare CF_DIB bytes
 * (Ditto & co). Throws when the bytes are no decodable image. */
export async function decodeClipboardImageBlob(blob: Blob): Promise<ImageBitmap> {
	try {
		return await createImageBitmap(blob);
	} catch {
		// Fall through to the DIB sniff below.
	}
	const bytes = new Uint8Array(await blob.arrayBuffer());
	if (!isBareDib(bytes)) throw new Error(m.not_a_decodable_image());
	return await createImageBitmap(dibToBmpBlob(bytes));
}

/**
 * Copies the selected pixels of the active layer into the internal clipboard
 * (the whole layer when nothing is selected). The selection mask is the
 * authority, so composite (add/subtract) and complement selections copy fine.
 */
export function copySelection(): boolean {
	const doc = documentRegistry.active;
	if (!doc || !hasEditorRenderer()) return false;
	// A floating paste / move is placed first: the copy must hold the pixels
	// where they are NOW (and remember that spot for the next paste), not
	// where the float was lifted from.
	finishFloatingMove();
	const layer = doc.activeLayer;
	if (!layer) return false;

	const renderer = getEditorRenderer();
	const surfaces = renderer.surfaces;
	const w = doc.width;
	const h = doc.height;
	const sel = doc.selection;
	const bounds: Rect = sel.active && sel.bounds ? sel.bounds : { x: 0, y: 0, width: w, height: h };

	let regionId: SurfaceId;
	if (sel.active && sel.maskId && surfaces.has(sel.maskId)) {
		const full = surfaces.create(w, h);
		blitMaskedInto(surfaces, sel.maskId, layer.surfaceId, full, 'normal', w, h);
		regionId = surfaces.copyRegion(full, bounds);
		surfaces.dispose(full);
	} else {
		regionId = surfaces.copyRegion(layer.surfaceId, bounds);
	}

	dropContent();
	content = { surfaceId: regionId, width: bounds.width, height: bounds.height, x: bounds.x, y: bounds.y };
	lastCopy = { x: bounds.x, y: bounds.y, width: bounds.width, height: bounds.height };
	showNotice(m.copied_3());
	// Mirror onto the system clipboard too, so Ctrl+V pastes through the
	// browser (and so the copy is usable in other apps). Until this resolves
	// we assume it did NOT work, so the internal clipboard still answers
	// Ctrl+V; a success flips the flag and hands Ctrl+V to the OS clipboard.
	onSystemClipboard = false;
	void writeSurfaceToSystemClipboard(renderer, regionId, bounds.width, bounds.height).then(
		() => {
			onSystemClipboard = true;
		},
		() => {
			showNotice(m.copied_system_clipboard_unavailable_here(), 'error');
		}
	);
	return true;
}

/** Copies the selection, then erases it — recorded as ONE 'Cut' history entry. */
export function cutSelection(): boolean {
	const doc = documentRegistry.active;
	if (!doc || !hasEditorRenderer()) return false;
	finishFloatingMove();
	if (!copySelection()) return false;
	return deleteSelection(m.cut());
}

/**
 * Copies the whole flattened image (all visible layers + live effects —
 * pixel-identical to Save As PNG) to the internal clipboard AND the system
 * clipboard, so it pastes here (new layer) and in external apps.
 */
export async function copyImage(): Promise<boolean> {
	const doc = documentRegistry.active;
	if (!doc || !hasEditorRenderer()) return false;
	const renderer = getEditorRenderer();
	let blob: Blob;
	try {
		blob = await documentToPngBlob(renderer, doc);
	} catch (err) {
		console.error(err);
		showNotice(m.could_not_copy_the_image(), 'error');
		return false;
	}
	// Internal clipboard (same PNG the system gets) so paste-as-new-layer
	// and Ctrl+V keep working on exactly what was copied.
	let bitmap: ImageBitmap;
	try {
		bitmap = await createImageBitmap(blob);
	} catch (err) {
		console.error(err);
		showNotice(m.could_not_copy_the_image(), 'error');
		return false;
	}
	const surfaceId = renderer.surfaces.createFromBitmap(bitmap);
	bitmap.close();
	dropContent();
	content = { surfaceId, width: doc.width, height: doc.height, x: 0, y: 0 };
	lastCopy = { x: 0, y: 0, width: doc.width, height: doc.height };
	showNotice(m.copied_image_to_clipboard());
	// Mirror onto the system clipboard too (same flag contract as
	// copySelection: until this resolves, the internal copy answers Ctrl+V).
	onSystemClipboard = false;
	try {
		await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
		onSystemClipboard = true;
	} catch {
		showNotice(m.copied_system_clipboard_unavailable_here(), 'error');
	}
	return true;
}

/**
 * Pastes the internal clipboard into a NEW layer at the position it was
 * copied from (top-left for images from elsewhere)
 * on the active document, recorded as one 'Paste' history entry.
 *
 * When the image does not fit on the canvas the Paint.NET question is shown
 * first (expand the canvas / keep the canvas size / cancel) — in that case the
 * paste happens only after the user answers.
 */
export function pasteAsNewLayer(): boolean {
	const doc = documentRegistry.active;
	if (!doc) {
		showNotice(m.no_document_is_open(), 'error');
		return false;
	}
	if (!content) {
		showNotice(m.clipboard_is_empty(), 'error');
		return false;
	}
	if (!hasEditorRenderer()) return false;
	// A floating paste / move is committed first (Paint.NET).
	finishFloatingMove();
	const surfaces = getEditorRenderer().surfaces;
	if (!surfaces.has(content.surfaceId)) {
		content = null;
		showNotice(m.clipboard_is_empty(), 'error');
		return false;
	}

	// The clipboard surface is owned by the clipboard and must survive the
	// dialog, so the paste blits straight from it (never disposing it).
	return placePastedImage(content.surfaceId, content.width, content.height, false, { x: content.x, y: content.y });
}

/**
 * Shared placement for both paste paths. Pastes at `origin` (moved inward so
 * the image stays on the canvas; top-left without one); when the image is
 * larger than the canvas the user is asked what to do first.
 *
 * `ownsSource` must be true when `srcId` is a temporary surface created for
 * this paste — it is then disposed once the pixels have been consumed (or the
 * paste is cancelled).
 */
function placePastedImage(
	srcId: SurfaceId,
	w: number,
	h: number,
	ownsSource: boolean,
	origin: { x: number; y: number } | null = null
): boolean {
	const doc = documentRegistry.active;
	if (!doc || !hasEditorRenderer()) {
		if (ownsSource) disposeSource(srcId);
		return false;
	}
	const target = takePasteTarget();
	const fits = w <= doc.width && h <= doc.height;
	if (!fits) {
		askOversize(srcId, w, h, ownsSource, target);
		return true;
	}
	const at = origin ?? viewTopLeft(doc);
	const x = Math.max(0, Math.min(Math.round(at.x), doc.width - w));
	const y = Math.max(0, Math.min(Math.round(at.y), doc.height - h));
	pasteAt(srcId, w, h, target, x, y);
	if (ownsSource) disposeSource(srcId);
	return true;
}

/** The image point at the top-left corner of the visible canvas area
 * (Pinta pastes images from elsewhere there; clamped by the caller). */
function viewTopLeft(doc: ImageDocument): { x: number; y: number } {
	const zoom = doc.view.zoom || 1;
	return { x: Math.floor(-doc.view.panX / zoom), y: Math.floor(-doc.view.panY / zoom) };
}

function disposeSource(srcId: SurfaceId): void {
	const renderer = getEditorRenderer();
	if (renderer.surfaces.has(srcId)) renderer.surfaces.dispose(srcId);
}

/** Pastes `srcId` (`w`×`h`) at (`x`, `y`) as a float (Pinta): over the
 * active layer for target 'layer', over a new empty layer above it for
 * 'newLayer'. The selection becomes the pasted rectangle. Until the float
 * is placed nothing is final; the paste is then ONE history entry whose
 * undo also brings the previous selection back (and removes the added
 * layer). Without the move engine (or on a text layer for 'layer') the
 * image is placed straight away as a new layer. */
function pasteAt(srcId: SurfaceId, w: number, h: number, target: PasteTarget, x = 0, y = 0): void {
	const doc = documentRegistry.active;
	if (!doc || !hasEditorRenderer()) return;
	const renderer = getEditorRenderer();
	const surfaces = renderer.surfaces;
	const active = doc.activeLayer;
	const intoNewLayer = target === 'newLayer' || !active || active.kind !== 'raster';
	if (pasteFloatAvailable()) {
		const before = captureSelectionState(doc);
		// Pinta: a pasted layer goes right above the active one.
		let added: { layer: Layer; index: number; prevActiveId: string | null } | null = null;
		if (intoNewLayer) {
			const surfaceId = surfaces.create(doc.width, doc.height);
			surfaces.clear(surfaceId);
			const layer = createRasterLayer(surfaceId, m.pasted_layer());
			const index = active ? doc.layers.indexOf(active) + 1 : doc.layers.length;
			added = { layer, index, prevActiveId: doc.activeLayerId };
			doc.insertLayer(layer, index);
			doc.setActiveLayer(layer.id);
			renderer.rebuildActiveLayers();
		}
		setRectSelectionUnrecorded('rect', { x, y }, { x: x + w, y: y + h });
		const pasted = captureSelectionState(doc);
		const floatId = surfaces.copyRegion(srcId, { x: 0, y: 0, width: w, height: h });
		const hooks = pasteHooks(doc, before, pasted, added);
		if (pasteAsFloat(floatId, { x, y, width: w, height: h }, hooks)) {
			doc.setDirty(true);
			documentRegistry.notifyChange(doc);
			return;
		}
		// No float possible: undo the preparations, then a plain new layer.
		hooks.cancel();
		hooks.dispose(false);
	}
	const surfaceId = surfaces.create(doc.width, doc.height);
	// Anything that does not fit is clipped by the surface (that is the
	// "keep canvas size" behaviour).
	surfaces.blitRegion(srcId, surfaceId, x, y, 'normal', 1);
	commitPasteLayer(surfaceId);
}

/** What a floating paste does besides the layer pixels: the selection it
 * set (and the layer it added) are taken back by undo / cancel and come
 * back with redo. */
function pasteHooks(
	doc: ImageDocument,
	before: SelectionState,
	pasted: SelectionState,
	added: { layer: Layer; index: number; prevActiveId: string | null } | null
): PasteFloatHooks {
	const renderer = getEditorRenderer();
	const removeAdded = () => {
		if (!added || !doc.layers.includes(added.layer)) return;
		doc.removeLayer(added.layer.id);
		const prev = added.prevActiveId && doc.layers.find((l) => l.id === added.prevActiveId);
		const fallback = doc.layers[Math.min(added.index, doc.layers.length) - 1] ?? doc.layers[0];
		if (prev || fallback) doc.setActiveLayer((prev || fallback)!.id);
		renderer.rebuildActiveLayers();
	};
	let disposed = false;
	return {
		label: added ? m.paste_into_new_layer() : m.paste(),
		undo: () => {
			removeAdded();
			restoreSelectionState(doc, before);
			documentRegistry.notifyChange(doc);
		},
		redo: () => {
			if (added && !doc.layers.includes(added.layer)) {
				doc.insertLayer(added.layer, Math.min(added.index, doc.layers.length));
				doc.setActiveLayer(added.layer.id);
				renderer.rebuildActiveLayers();
			}
			// The pasted rectangle: the paste entry's own redo then moves it
			// to where the float was placed.
			restoreSelectionState(doc, pasted);
		},
		cancel: () => {
			removeAdded();
			restoreSelectionState(doc, before);
			documentRegistry.notifyChange(doc);
		},
		copies: () => [before.maskCopy, pasted.maskCopy].filter((id) => id !== null),
		dispose: (applied) => {
			if (disposed) return;
			disposed = true;
			releaseSelectionState(before);
			releaseSelectionState(pasted);
			// The layer a taken-back paste had added. (While the paste is done, a
			// layer missing from the document belongs to the step that removed it.)
			if (!applied && added && !doc.layers.includes(added.layer) && renderer.surfaces.has(added.layer.surfaceId)) {
				renderer.surfaces.dispose(added.layer.surfaceId);
			}
		}
	};
}

/** The answer callback of the dialog currently on screen, if any. A second
 * paste while it is open answers the first one with 'cancel' so its (owned)
 * source surface is released instead of leaking. */
let pendingOversize: (() => void) | null = null;

/**
 * Shows the Paint.NET-style "the image is larger than the canvas" dialog. The
 * preview thumbnail is generated synchronously from the GPU surface; the
 * actual paste waits for the answer.
 */
function askOversize(srcId: SurfaceId, w: number, h: number, ownsSource: boolean, target: PasteTarget): void {
	const doc = documentRegistry.active!;
	const renderer = getEditorRenderer();
	pendingOversize?.();
	const previewUrl = surfaceToPngThumbnailUrl(renderer, srcId, w, h);
	let answered = false;

	const finish = (choice: PasteOversizeChoice) => {
		if (answered) return;
		answered = true;
		pendingOversize = null;
		// A copy while the dialog was open may have dropped the surface.
		const alive = renderer.surfaces.has(srcId);
		if (alive && choice !== 'cancel') {
			if (choice === 'newImage') {
				pasteIntoNewImage(srcId, w, h);
			} else if (choice === 'expand') {
				growCanvasFor(w, h);
				// Bigger than the old canvas: it lands top-left (Pinta).
				pasteAt(srcId, w, h, target);
				// The canvas just outgrew the viewport — frame it all
				// (same as View > Fit to Window).
				fitActiveView();
			} else {
				pasteAt(srcId, w, h, target);
			}
		}
		if (ownsSource) disposeSource(srcId);
	};
	pendingOversize = () => finish('cancel');

	openDialog('paste', {
		previewUrl,
		imageWidth: w,
		imageHeight: h,
		canvasWidth: doc.width,
		canvasHeight: doc.height,
		onChoose: finish
	} satisfies PasteDialogPayload);
}

/** Opens a copy of `srcId` (`w`×`h`) as a new image in its own tab. */
function pasteIntoNewImage(srcId: SurfaceId, w: number, h: number): void {
	const surfaces = getEditorRenderer().surfaces;
	const surfaceId = surfaces.create(w, h);
	surfaces.blitRegion(srcId, surfaceId, 0, 0, 'normal', 1);
	openSurfaceAsDocument(surfaceId, w, h, m.pasted_image());
}

/** Grows the canvas (centred, like Pinta) to at least `w`×`h`. Recorded
 * as its own undoable 'Canvas Size' entry. */
function growCanvasFor(w: number, h: number): boolean {
	const doc = documentRegistry.active;
	if (!doc) return false;
	const newW = Math.max(doc.width, w);
	const newH = Math.max(doc.height, h);
	if (newW === doc.width && newH === doc.height) return false;
	// Pinta: the canvas grows around its centre.
	return resizeCanvas(getEditorRenderer(), newW, newH, 0, 0);
}

/** Frames the whole canvas in the viewport (mirrors View > Fit to Window). */
function fitActiveView(): void {
	const doc = documentRegistry.active;
	if (!doc || !hasEditorRenderer()) return;
	const renderer = getEditorRenderer();
	doc.view = fitView(doc.width, doc.height, renderer.viewWidth, renderer.viewHeight);
	renderer.refreshActiveView();
	statusBar.update((s) => ({ ...s, zoomPct: Math.round(doc.view.zoom * 100) }));
}

/** Shared tail of both paste paths: wraps `surfaceId` (doc-sized, content
 * already blitted) into a new top layer + history entry. */
function commitPasteLayer(surfaceId: SurfaceId): void {
	const doc = documentRegistry.active!;
	const renderer = getEditorRenderer();
	const layer = createRasterLayer(surfaceId, m.pasted_layer());
	const index = doc.layers.length;

	doc.insertLayer(layer, index);
	doc.setActiveLayer(layer.id);
	renderer.rebuildActiveLayers();
	doc.setDirty(true);
	documentRegistry.notifyChange(doc);

	doc.history.push(surfaceEntry(renderer.surfaces, doc, {
		label: m.paste(),
		swaps: [{ before: null, after: surfaceId }],
		undo: () => {
			doc.removeLayer(layer.id);
			const last = doc.layers[doc.layers.length - 1];
			if (last) doc.setActiveLayer(last.id);
			renderer.rebuildActiveLayers();
			documentRegistry.notifyChange(doc);
		},
		redo: () => {
			doc.insertLayer(layer, index);
			doc.setActiveLayer(layer.id);
			renderer.rebuildActiveLayers();
			documentRegistry.notifyChange(doc);
		}
	}));
}

/**
 * Pastes an OS-clipboard image (already decoded to a bitmap) as a new layer:
 * at the position of the last copy made here when it has that copy's size
 * (it is that copy coming back through the system clipboard), else at the
 * TOP-LEFT of the active document. Closes the bitmap after upload. When
 * the image is larger than the canvas the user is asked what to do first.
 */
export function pasteBitmapAsLayer(bitmap: ImageBitmap): boolean {
	const doc = documentRegistry.active;
	if (!doc || !hasEditorRenderer()) {
		bitmap.close();
		return false;
	}
	// A floating paste / move is committed first (Paint.NET).
	finishFloatingMove();
	const surfaces = getEditorRenderer().surfaces;
	const srcId = surfaces.createFromBitmap(bitmap);
	const w = bitmap.width;
	const h = bitmap.height;
	bitmap.close();
	const origin = lastCopy && lastCopy.width === w && lastCopy.height === h ? lastCopy : null;
	// The temporary surface is owned by this paste (disposed by placePastedImage).
	return placePastedImage(srcId, w, h, true, origin);
}

/** The image on the system clipboard; null without one or without permission. */
export async function readSystemClipboardImage(): Promise<ImageBitmap | null> {
	let bitmap: ImageBitmap | null = null;
	try {
		if (isDesktopApp()) {
			bitmap = await readClipboardImage();
		} else if (navigator.clipboard?.read) {
			for (const item of await navigator.clipboard.read()) {
				const type = item.types.find((t) => t.startsWith('image/'));
				if (!type) continue;
				bitmap = await decodeClipboardImageBlob(await item.getType(type));
				break;
			}
		}
	} catch {
		bitmap = null; // no permission / no image: use the internal copy
	}
	return bitmap;
}

/** The image a paste would use now, as a bitmap (the caller's), and where it
 * was copied from in this app, if it was. */
export async function clipboardImage(): Promise<{ bitmap: ImageBitmap; origin: { x: number; y: number } | null } | null> {
	let bitmap = await readSystemClipboardImage();
	if (!bitmap && content && hasEditorRenderer()) {
		const renderer = getEditorRenderer();
		if (renderer.surfaces.has(content.surfaceId))
			bitmap = await createImageBitmap(extractStraightCanvas(renderer, renderer.surfaces.getTexture(content.surfaceId)));
	}
	if (!bitmap) return null;
	const own = lastCopy && lastCopy.width === bitmap.width && lastCopy.height === bitmap.height;
	return { bitmap, origin: own ? { x: lastCopy!.x, y: lastCopy!.y } : null };
}

/**
 * Edit ▸ Paste / Paste into New Layer from the menu: like Ctrl+V, the
 * SYSTEM clipboard wins (desktop app: read natively; browser: async
 * Clipboard API, which may ask for permission), the internal copy is the
 * fallback.
 */
export async function pasteFromClipboard(target: PasteTarget): Promise<boolean> {
	const doc = documentRegistry.active;
	if (!doc) {
		showNotice(m.no_document_is_open(), 'error');
		return false;
	}
	const bitmap = await readSystemClipboardImage();
	setNextPasteTarget(target);
	if (bitmap) return pasteBitmapAsLayer(bitmap);
	if (!content) {
		takePasteTarget();
		showNotice(m.clipboard_is_empty(), 'error');
		return false;
	}
	return pasteAsNewLayer();
}

/** A copy of the internal clipboard's image, owned by the caller. */
export function takeClipboardCopy(): { surfaceId: SurfaceId; width: number; height: number } | null {
	if (!content || !hasEditorRenderer()) return null;
	const surfaces = getEditorRenderer().surfaces;
	if (!surfaces.has(content.surfaceId)) return null;
	const { width, height } = content;
	return { surfaceId: surfaces.copyRegion(content.surfaceId, { x: 0, y: 0, width, height }), width, height };
}
