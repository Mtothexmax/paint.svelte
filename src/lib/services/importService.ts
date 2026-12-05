// Layer: services. File > Import as Layers…: adds image files (PNG, JPG,
// WebP, GIF, BMP, … and SVG) to the active document as new layers, one per
// file, named after the file.
//
// Placement (like "Place" in other editors): centred on the canvas, scaled
// down to fit when larger, never scaled up. SVGs are rasterised at exactly
// the placed size, so they stay crisp.

import { documentRegistry } from '../core/document/registry';
import { addLayerFromBitmap } from './layersService';
import { decodeClipboardImageBlob } from './clipboardService';
import { showNotice } from '../state/ui';

export function isSvgFile(file: File): boolean {
	return file.type === 'image/svg+xml' || /\.svgz?$/i.test(file.name);
}

/** Loads an SVG file as an <img> (scripts never run in this mode). The blob
 * is re-typed: a file picked without a MIME type would not decode as SVG. */
async function loadSvg(file: File): Promise<{ img: HTMLImageElement; text: string }> {
	const text = await file.text();
	const url = URL.createObjectURL(new Blob([text], { type: 'image/svg+xml' }));
	try {
		const img = new Image();
		img.decoding = 'async';
		img.src = url;
		await img.decode();
		return { img, text };
	} finally {
		// The decoded image keeps its own copy; the URL can go.
		URL.revokeObjectURL(url);
	}
}

/** Long side for an SVG without width/height (viewBox only). */
const SVG_DEFAULT = 512;

function svgSize(img: HTMLImageElement, text: string): { width: number; height: number } {
	// An SVG with only a viewBox reports the browser's default size (or 0);
	// take its aspect from the viewBox instead.
	const hasSize = /<svg[^>]*\swidth\s*=/i.test(text) && /<svg[^>]*\sheight\s*=/i.test(text);
	if (hasSize && img.naturalWidth > 0 && img.naturalHeight > 0) {
		return { width: img.naturalWidth, height: img.naturalHeight };
	}
	const vb = /<svg[^>]*\sviewBox\s*=\s*["']\s*[-\d.eE]+[\s,]+[-\d.eE]+[\s,]+([\d.eE]+)[\s,]+([\d.eE]+)/i.exec(text);
	const aspect = vb ? parseFloat(vb[1]) / parseFloat(vb[2]) : 1;
	if (!(aspect > 0) || !isFinite(aspect)) return { width: SVG_DEFAULT, height: SVG_DEFAULT };
	return aspect >= 1
		? { width: SVG_DEFAULT, height: Math.max(1, Math.round(SVG_DEFAULT / aspect)) }
		: { width: Math.max(1, Math.round(SVG_DEFAULT * aspect)), height: SVG_DEFAULT };
}

/**
 * Decodes an SVG to a bitmap at its own size (or `maxW`×`maxH`, scaled to
 * fit, when given) — used by File > Open for .svg files.
 */
export async function decodeSvgFile(file: File, maxW?: number, maxH?: number): Promise<ImageBitmap> {
	const { img, text } = await loadSvg(file);
	let { width, height } = svgSize(img, text);
	if (maxW && maxH) {
		const s = Math.min(maxW / width, maxH / height);
		width = Math.max(1, Math.round(width * s));
		height = Math.max(1, Math.round(height * s));
	}
	const canvas = new OffscreenCanvas(width, height);
	canvas.getContext('2d')!.drawImage(img, 0, 0, width, height);
	return canvas.transferToImageBitmap();
}

type Source = { draw: CanvasImageSource; width: number; height: number; close?: () => void };

async function decodeForImport(file: File): Promise<Source> {
	if (isSvgFile(file)) {
		const { img, text } = await loadSvg(file);
		return { draw: img, ...svgSize(img, text) };
	}
	const bitmap = await decodeClipboardImageBlob(file);
	return { draw: bitmap, width: bitmap.width, height: bitmap.height, close: () => bitmap.close() };
}

/** Adds each file as a new layer of the active document. */
export async function importFilesAsLayers(fileList: FileList | File[]): Promise<void> {
	const files = Array.from(fileList);
	const doc = documentRegistry.active;
	if (!doc || !files.length) {
		if (!doc) showNotice('Open or create an image first.', 'error');
		return;
	}
	let ok = 0;
	let failed = 0;
	for (const file of files) {
		try {
			const src = await decodeForImport(file);
			try {
				// Fit inside the canvas (never enlarge), centred.
				const scale = Math.min(1, doc.width / src.width, doc.height / src.height);
				const w = src.width * scale;
				const h = src.height * scale;
				const canvas = new OffscreenCanvas(doc.width, doc.height);
				const ctx = canvas.getContext('2d')!;
				ctx.imageSmoothingQuality = 'high';
				ctx.drawImage(src.draw, (doc.width - w) / 2, (doc.height - h) / 2, w, h);
				const bitmap = canvas.transferToImageBitmap();
				try {
					if (documentRegistry.active !== doc) return; // tab switched meanwhile
					addLayerFromBitmap(bitmap, file.name.replace(/\.[^.]+$/, '') || 'Imported Layer');
					ok++;
				} finally {
					bitmap.close();
				}
			} finally {
				src.close?.();
			}
		} catch {
			failed++;
		}
	}
	if (ok > 0) showNotice(`Imported ${ok} layer${ok > 1 ? 's' : ''}.`);
	if (failed > 0) showNotice(`${failed} file(s) could not be imported.`, 'error');
}

/** File > Import as Layers…: picks image files and adds them as layers. */
export function importLayersFromPicker(): void {
	const input = document.createElement('input');
	input.type = 'file';
	input.accept = 'image/*,.svg';
	input.multiple = true;
	input.onchange = () => {
		if (input.files && input.files.length) void importFilesAsLayers(input.files);
	};
	input.click();
}
