// Layer: render (pixi). Composites a document (without checkerboard) for
// PNG download and system-clipboard copies.

import { m } from '../i18n';
import { Container, Sprite } from 'pixi.js';
import { createSurfaceTexture, createU8Texture } from './surfaceTexture';
import { SPRITE_BLENDS } from '../render/SurfaceStore';
import { advancedBlendModeIndex } from './layerBlend';
import type { ImageDocument } from '../core/document/ImageDocument';
import type { EditorRenderer } from './EditorRenderer';
import { extractStraightCanvas } from './readback';
import { saveToDownloads, type SaveResult } from '../platform/saveFile';

function canvasToBlob(canvas: HTMLCanvasElement, type = 'image/png'): Promise<Blob> {
	return new Promise((resolve, reject) => {
		canvas.toBlob((b) => (b ? resolve(b) : reject(new Error(m.failed_to_encode_image()))), type);
	});
}

/**
 * Renders the document's layers at 100% into a temporary render target and
 * downloads the result as a PNG. Layers with enabled live effects are
 * composited through their effect chain (same texture the canvas shows).
 */
export async function exportPng(renderer: EditorRenderer, doc: ImageDocument): Promise<SaveResult> {
	const blob = await documentToPngBlob(renderer, doc);

	const baseName = doc.name.replace(/\.[^.]+$/, '');
	return saveToDownloads(blob, `${baseName}.png`);
}

/**
 * Composites the whole document exactly like `exportPng` (visible layers at
 * 100%, live effects applied, no checkerboard) and returns the canvas plus
 * its scene graph, so callers that need the pixels (clipboard) can encode
 * them themselves. Pair with `destroyComposite` when done.
 */
export function compositeDocumentToCanvas(
	renderer: EditorRenderer,
	doc: ImageDocument
): { canvas: HTMLCanvasElement; container: Container; rt: ReturnType<typeof createSurfaceTexture> } {
	// Advanced blend modes (difference, exclusion, overlay, …) cannot render
	// into a surface via `sprite.blendMode` — Pixi's backdrop sampling only
	// works on the screen target. With any such layer visible, composite
	// sequentially through SurfaceStore (native modes batch identically one
	// by one, advanced modes blend against an explicit snapshot).
	const sequential = doc.layers.some(
		(layer) => layer.visible && advancedBlendModeIndex(layer.blendMode) !== null
	);
	if (sequential) {
		const rt = createSurfaceTexture(doc.width, doc.height);
		const rtId = renderer.surfaces.adopt(rt);
		renderer.surfaces.clear(rtId);
		for (const layer of doc.layers) {
			if (!layer.visible) continue;
			const tex =
				renderer.exportTextureFor(layer) ?? renderer.surfaces.getTexture(layer.surfaceId);
			renderer.surfaces.compositeTexture(tex, rtId, layer.opacity, layer.blendMode);
		}
		renderer.surfaces.release(rtId);
		// Straight-alpha encode (see extractStraightCanvas): extract.canvas would
		// bake premultiplied RGB into the PNG, darkening translucent edges.
		const canvas = extractStraightCanvas(renderer, rt);
		return { canvas, container: new Container(), rt };
	}

	const container = new Container();
	for (const layer of doc.layers) {
		if (!layer.visible) continue;
		const tex = renderer.exportTextureFor(layer) ?? renderer.surfaces.getTexture(layer.surfaceId);
		const sprite = new Sprite(tex);
		sprite.alpha = layer.opacity;
		sprite.blendMode = SPRITE_BLENDS[layer.blendMode] ?? 'normal';
		sprite.width = doc.width;
		sprite.height = doc.height;
		container.addChild(sprite);
	}

	const rt = createSurfaceTexture(doc.width, doc.height);
	renderer.app.renderer.render({ container, target: rt, clear: true });

	// Straight-alpha encode (see extractStraightCanvas): extract.canvas would
	// bake premultiplied RGB into the PNG, darkening translucent edges.
	const canvas = extractStraightCanvas(renderer, rt);
	return { canvas, container, rt };
}

/** Releases the scene graph / render target from `compositeDocumentToCanvas`. */
export function destroyComposite(composite: {
	canvas: HTMLCanvasElement;
	container: Container;
	rt: ReturnType<typeof createSurfaceTexture>;
}): void {
	composite.rt.destroy(true);
	composite.container.destroy({ children: true });
}

/** Encodes the whole composited document (exactly what Save As PNG writes)
 * into a PNG blob. */
export async function documentToPngBlob(
	renderer: EditorRenderer,
	doc: ImageDocument
): Promise<Blob> {
	const composite = compositeDocumentToCanvas(renderer, doc);
	try {
		return await canvasToBlob(composite.canvas);
	} finally {
		destroyComposite(composite);
	}
}

/**
 * Composites the document like `exportPng`, flattens it onto white (JPEG has
 * no alpha channel) and downloads it as `<name>.jpg`.
 */
export async function exportJpg(
	renderer: EditorRenderer,
	doc: ImageDocument,
	quality = 0.92
): Promise<SaveResult> {
	const blob = await documentToJpegBlob(renderer, doc, quality);
	const baseName = doc.name.replace(/\.[^.]+$/, '');
	return saveToDownloads(blob, `${baseName}.jpg`);
}

/** The composited document as a JPEG (transparent areas become white). */
export async function documentToJpegBlob(renderer: EditorRenderer, doc: ImageDocument, quality = 0.92): Promise<Blob> {
	const composite = compositeDocumentToCanvas(renderer, doc);
	try {
		const flat = document.createElement('canvas');
		flat.width = composite.canvas.width;
		flat.height = composite.canvas.height;
		const g = flat.getContext('2d');
		if (!g) throw new Error('2D canvas unavailable.');
		g.fillStyle = '#ffffff';
		g.fillRect(0, 0, flat.width, flat.height);
		g.drawImage(composite.canvas, 0, 0);
		return await new Promise<Blob>((resolve, reject) =>
			flat.toBlob((b) => (b ? resolve(b) : reject(new Error(m.failed_to_encode_jpeg()))), 'image/jpeg', quality)
		);
	} finally {
		destroyComposite(composite);
	}
}

/** The composited document as a WebP (keeps transparency). Rejects where the
 * engine cannot encode WebP (it would silently fall back to PNG). */
export async function documentToWebpBlob(renderer: EditorRenderer, doc: ImageDocument, quality = 0.92): Promise<Blob> {
	const composite = compositeDocumentToCanvas(renderer, doc);
	try {
		const blob = await new Promise<Blob>((resolve, reject) =>
			composite.canvas.toBlob((b) => (b ? resolve(b) : reject(new Error(m.failed_to_encode_webp()))), 'image/webp', quality)
		);
		if (blob.type !== 'image/webp') throw new Error(m.webp_encoding_is_not_supported_here());
		return blob;
	} finally {
		destroyComposite(composite);
	}
}

/** The composited document encoded as `format`. */
export function encodeDocument(renderer: EditorRenderer, doc: ImageDocument, format: 'png' | 'jpeg' | 'webp'): Promise<Blob> {
	if (format === 'jpeg') return documentToJpegBlob(renderer, doc);
	if (format === 'webp') return documentToWebpBlob(renderer, doc);
	return documentToPngBlob(renderer, doc);
}

/** Writes the whole composited document to the SYSTEM clipboard as PNG
 * (readable by external image editors) — pixel-identical to Save As PNG.
 * Rejects if the Clipboard API or a permission is unavailable. */
export async function writeDocumentToSystemClipboard(
	renderer: EditorRenderer,
	doc: ImageDocument
): Promise<Blob> {
	if (typeof navigator === 'undefined' || !navigator.clipboard?.write || typeof ClipboardItem === 'undefined') {
		throw new Error(m.clipboard_api_not_available_in_this_browser());
	}
	const blob = await documentToPngBlob(renderer, doc);
	await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
	return blob;
}

/** Encodes a surface's pixels at 100% into a PNG blob. The surface keeps its
 * alpha (suitable for clipboard copies of selections). */
export async function surfaceToPngBlob(
	renderer: EditorRenderer,
	surfaceId: string,
	w: number,
	h: number
): Promise<Blob> {
	const rt = createSurfaceTexture(w, h);
	const sprite = new Sprite(renderer.surfaces.getTexture(surfaceId));
	const holder = new Container();
	holder.addChild(sprite);
	renderer.app.renderer.render({ container: holder, target: rt, clear: true });

	// Straight-alpha encode (see extractStraightCanvas).
	const canvas = extractStraightCanvas(renderer, rt);
	const blob = await canvasToBlob(canvas);
	sprite.destroy();
	holder.destroy();
	rt.destroy(true);
	return blob;
}

/**
 * Same as `surfaceToPngBlob` but scaled down to fit a `maxSize`×`maxSize` box
 * and returned as a PNG **data URL**, which is what the paste dialog needs for
 * its preview. Downscaling BEFORE the readback keeps the extraction cheap even
 * for a 6000 px screenshot. Returns '' when the canvas is unavailable.
 */
export function surfaceToPngThumbnailUrl(
	renderer: EditorRenderer,
	surfaceId: string,
	w: number,
	h: number,
	maxSize = 180
): string {
	if (w <= 0 || h <= 0) return '';
	const scale = Math.min(1, maxSize / Math.max(w, h));
	const tw = Math.max(1, Math.round(w * scale));
	const th = Math.max(1, Math.round(h * scale));
	const rt = createU8Texture(tw, th);
	const sprite = new Sprite(renderer.surfaces.getTexture(surfaceId));
	sprite.width = tw;
	sprite.height = th;
	const holder = new Container();
	holder.addChild(sprite);
	renderer.app.renderer.render({ container: holder, target: rt, clear: true });

	let url = '';
	try {
		// Straight-alpha encode (see extractStraightCanvas).
		const canvas = extractStraightCanvas(renderer, rt);
		url = canvas.toDataURL('image/png');
	} catch {
		url = '';
	}
	sprite.destroy();
	holder.destroy({ children: true });
	rt.destroy(true);
	return url;
}

/** Writes a surface to the SYSTEM clipboard as PNG (readable by external image
 * editors). Rejects if the Clipboard API or a permission is unavailable. */
export async function writeSurfaceToSystemClipboard(
	renderer: EditorRenderer,
	surfaceId: string,
	w: number,
	h: number
): Promise<void> {
	if (typeof navigator === 'undefined' || !navigator.clipboard?.write || typeof ClipboardItem === 'undefined') {
		throw new Error(m.clipboard_api_not_available_in_this_browser());
	}
	const blob = await surfaceToPngBlob(renderer, surfaceId, w, h);
	await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
}
