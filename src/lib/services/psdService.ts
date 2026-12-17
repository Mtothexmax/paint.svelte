// Layer: services. Photoshop (.psd) files: save a document with its layers
// (name, visibility, opacity, blend mode) and open one as a layered
// document. The ag-psd library is loaded on first use, so it does not
// weigh on start-up.
//
// Not carried over: live layer effects and text stay ours (they are written
// rendered into the layer pixels); from Photoshop files, groups are
// flattened into their layers (group visibility / opacity applied), layer
// masks, clipping, adjustment layers and layer styles are ignored.

import { m } from '../i18n';
import type { BlendMode, Layer as PsdLayer, Psd } from 'ag-psd';
import { ImageDocument } from '../core/document/ImageDocument';
import { createRasterLayer, type Layer } from '../core/layers/Layer';
import type { EditorRenderer } from '../render/EditorRenderer';
import { extractStraightBytes } from '../render/readback';
import { compositeDocumentToCanvas, destroyComposite } from '../render/export';
import { fitView } from '../render/Viewport';

/** Our blend-mode ids ↔ Photoshop's. */
const TO_PSD: Record<string, BlendMode> = {
	normal: 'normal',
	multiply: 'multiply',
	screen: 'screen',
	overlay: 'overlay',
	darken: 'darken',
	lighten: 'lighten',
	'color-dodge': 'color dodge',
	'color-burn': 'color burn',
	'hard-light': 'hard light',
	'soft-light': 'soft light',
	difference: 'difference',
	exclusion: 'exclusion',
	add: 'linear dodge'
};
const FROM_PSD: Record<string, string> = Object.fromEntries(Object.entries(TO_PSD).map(([ours, psd]) => [psd, ours]));

export function isPsdFile(file: File): boolean {
	return /\.ps[db]$/i.test(file.name) || file.type === 'image/vnd.adobe.photoshop';
}

/** Smallest rect holding every non-transparent pixel, or null when empty. */
function opaqueBounds(px: Uint8ClampedArray, w: number, h: number): { x: number; y: number; width: number; height: number } | null {
	let minX = w, minY = h, maxX = -1, maxY = -1;
	for (let y = 0; y < h; y++) {
		const row = y * w * 4;
		for (let x = 0; x < w; x++) {
			if (px[row + x * 4 + 3] === 0) continue;
			if (x < minX) minX = x;
			if (x > maxX) maxX = x;
			if (y < minY) minY = y;
			if (y > maxY) maxY = y;
		}
	}
	return maxX < 0 ? null : { x: minX, y: minY, width: maxX - minX + 1, height: maxY - minY + 1 };
}

function crop(px: Uint8ClampedArray, w: number, r: { x: number; y: number; width: number; height: number }): Uint8ClampedArray {
	const out = new Uint8ClampedArray(r.width * r.height * 4);
	for (let y = 0; y < r.height; y++) {
		const src = ((r.y + y) * w + r.x) * 4;
		out.set(px.subarray(src, src + r.width * 4), y * r.width * 4);
	}
	return out;
}

/** The document as a layered PSD (bottom layer first, like ours). Layer
 * pixels are written as shown: live effects and text rendered in. */
export async function documentToPsdBlob(renderer: EditorRenderer, doc: ImageDocument): Promise<Blob> {
	const { writePsdUint8Array } = await import('ag-psd');
	const { width, height } = doc;
	const children: PsdLayer[] = [];
	for (const layer of doc.layers) {
		const tex = renderer.exportTextureFor(layer) ?? renderer.surfaces.getTexture(layer.surfaceId);
		const { pixels } = extractStraightBytes(renderer, tex, width, height);
		// Only the used area is stored (smaller files, as Photoshop does).
		const r = opaqueBounds(pixels, width, height);
		const base: PsdLayer = {
			name: layer.name,
			hidden: !layer.visible,
			opacity: layer.opacity,
			blendMode: TO_PSD[layer.blendMode] ?? 'normal'
		};
		if (r) {
			children.push({
				...base,
				left: r.x,
				top: r.y,
				right: r.x + r.width,
				bottom: r.y + r.height,
				imageData: { width: r.width, height: r.height, data: crop(pixels, width, r) }
			});
		} else {
			children.push({ ...base, left: 0, top: 0, right: 0, bottom: 0 });
		}
	}
	// The merged image: what viewers, thumbnails and apps without layer
	// support show.
	const composite = compositeDocumentToCanvas(renderer, doc);
	let merged: ImageData;
	try {
		merged = composite.canvas.getContext('2d')!.getImageData(0, 0, width, height);
	} finally {
		destroyComposite(composite);
	}
	const psd: Psd = {
		width,
		height,
		children,
		imageData: { width, height, data: merged.data }
	};
	const bytes = writePsdUint8Array(psd, { noBackground: true, generateThumbnail: false });
	return new Blob([bytes as BlobPart], { type: 'image/vnd.adobe.photoshop' });
}

/** 8-bit straight RGBA from ag-psd pixel data (also 16 / 32-bit files). */
function toRgba8(data: ArrayLike<number> & { BYTES_PER_ELEMENT?: number }): Uint8ClampedArray {
	if (data instanceof Uint8ClampedArray) return data;
	if (data instanceof Uint8Array) return new Uint8ClampedArray(data.buffer, data.byteOffset, data.length);
	const out = new Uint8ClampedArray(data.length);
	if (data instanceof Uint16Array) for (let i = 0; i < data.length; i++) out[i] = data[i] >> 8;
	else for (let i = 0; i < data.length; i++) out[i] = Math.round(Math.max(0, Math.min(1, data[i])) * 255);
	return out;
}

export interface FlatLayer {
	name: string;
	visible: boolean;
	opacity: number;
	blendMode: string;
	left: number;
	top: number;
	width: number;
	height: number;
	pixels: Uint8ClampedArray | null;
}

/** Leaf layers bottom-first; a group's visibility and opacity are folded
 * into its layers. */
function flatten(layers: PsdLayer[] | undefined, visible: boolean, opacity: number, out: FlatLayer[]): void {
	for (const l of layers ?? []) {
		const v = visible && !l.hidden;
		const o = opacity * (l.opacity ?? 1);
		if (l.children) {
			flatten(l.children, v, o, out);
			continue;
		}
		const img = l.imageData;
		out.push({
			name: l.name || m.layer_2({ layers: out.length + 1 }),
			visible: v,
			opacity: o,
			blendMode: FROM_PSD[l.blendMode ?? 'normal'] ?? 'normal',
			left: l.left ?? 0,
			top: l.top ?? 0,
			width: img?.width ?? 0,
			height: img?.height ?? 0,
			pixels: img ? toRgba8(img.data) : null
		});
	}
}

/** A doc-sized surface with `pixels` placed at (left, top). */
async function placeLayer(renderer: EditorRenderer, w: number, h: number, l: FlatLayer): Promise<string> {
	if (!l.pixels || l.width <= 0 || l.height <= 0) {
		const id = renderer.surfaces.create(w, h);
		renderer.surfaces.clear(id);
		return id;
	}
	const canvas = document.createElement('canvas');
	canvas.width = w;
	canvas.height = h;
	const ctx = canvas.getContext('2d')!;
	ctx.putImageData(new ImageData(new Uint8ClampedArray(l.pixels), l.width, l.height), l.left, l.top);
	const bitmap = await createImageBitmap(canvas);
	try {
		return renderer.surfaces.createFromBitmap(bitmap);
	} finally {
		bitmap.close();
	}
}

/** Reads a PSD into a layered document (not yet opened). Throws when the
 * file cannot be read. */
export async function psdFileToDocument(
	renderer: EditorRenderer,
	file: File,
	check: (w: number, h: number) => boolean
): Promise<ImageDocument | null> {
	const { readPsd } = await import('ag-psd');
	const psd = readPsd(await file.arrayBuffer(), { useImageData: true, skipThumbnail: true, skipLinkedFilesData: true });
	const { width: w, height: h } = psd;
	if (!check(w, h)) return null;
	const flat: FlatLayer[] = [];
	flatten(psd.children, true, 1, flat);
	// No layers (a flattened file): the merged image is the only layer.
	if (!flat.some((l) => l.pixels) && psd.imageData) {
		flat.length = 0;
		flat.push({
			name: m.background_2(),
			visible: true,
			opacity: 1,
			blendMode: 'normal',
			left: 0,
			top: 0,
			width: psd.imageData.width,
			height: psd.imageData.height,
			pixels: toRgba8(psd.imageData.data)
		});
	}
	if (!flat.length) return null;
	return layeredDocument(renderer, file.name || 'Image.psd', w, h, flat);
}

/** A document (not yet opened) made of `flat`, bottom layer first. */
export async function layeredDocument(
	renderer: EditorRenderer,
	name: string,
	w: number,
	h: number,
	flat: FlatLayer[]
): Promise<ImageDocument> {
	const layers: Layer[] = [];
	for (const l of flat) {
		const layer = createRasterLayer(await placeLayer(renderer, w, h, l), l.name);
		layer.visible = l.visible;
		layer.opacity = Math.max(0, Math.min(1, l.opacity));
		layer.blendMode = l.blendMode;
		layers.push(layer);
	}
	const doc = new ImageDocument({
		name,
		width: w,
		height: h,
		surfaceId: layers[0].surfaceId,
		view: fitView(w, h, renderer.viewWidth, renderer.viewHeight)
	});
	doc.layers = layers;
	doc.activeLayerId = layers[layers.length - 1].id;
	return doc;
}
