// Layer: services. File > Import as Layers…: adds image files (PNG, JPG,
// WebP, GIF, BMP, … and SVG) to the active document as new layers, one per
// file, named after the file.
//
// Placement (like "Place" in other editors): centred on the canvas, scaled
// down to fit when larger, never scaled up. SVGs ask for their resolution
// first (SvgSizeDialog, also on File > Open) and are rasterised at exactly
// that size, so they stay crisp.

import { m } from '../i18n';
import { documentRegistry } from '../core/document/registry';
import { addLayerFromBitmap } from './layersService';
import { decodeImageFile, EXTRA_IMAGE_TYPES } from './imageDecode';
import { showNotice } from '../state/ui';
import { openDialog, type SvgSizePayload } from './dialogService';
import { deviceMaxTextureSize } from './device';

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

/** Largest long side the resolution slider offers. */
function maxLongSide(): number {
	return Math.max(16, Math.min(8192, deviceMaxTextureSize() ?? 8192));
}

/** Asks for the rasterising resolution; resolves the size, or null on Cancel. */
function askSvgSize(
	file: File,
	text: string,
	natural: { width: number; height: number },
	defaultLong: number,
	purpose: 'open' | 'import',
	canvas?: { width: number; height: number }
): Promise<{ width: number; height: number } | null> {
	const aspect = natural.width / natural.height;
	const maxLong = maxLongSide();
	const previewUrl = URL.createObjectURL(new Blob([text], { type: 'image/svg+xml' }));
	return new Promise((resolve) => {
		openDialog('svgSize', {
			fileName: file.name,
			previewUrl,
			aspect,
			defaultLong: Math.max(16, Math.min(maxLong, Math.round(defaultLong))),
			maxLong,
			purpose,
			canvasWidth: canvas?.width,
			canvasHeight: canvas?.height,
			onChoose: (long) => {
				URL.revokeObjectURL(previewUrl);
				if (long === null) return resolve(null);
				resolve(
					aspect >= 1
						? { width: long, height: Math.max(1, Math.round(long / aspect)) }
						: { width: Math.max(1, Math.round(long * aspect)), height: long }
				);
			}
		} satisfies SvgSizePayload);
	});
}

/**
 * File > Open for an .svg: asks for the resolution (starting at the SVG's
 * own size) and rasterises it. Null when the user cancels.
 */
export async function decodeSvgFile(file: File): Promise<ImageBitmap | null> {
	const { img, text } = await loadSvg(file);
	const natural = svgSize(img, text);
	const size = await askSvgSize(file, text, natural, Math.max(natural.width, natural.height), 'open');
	if (!size) return null;
	const canvas = new OffscreenCanvas(size.width, size.height);
	canvas.getContext('2d')!.drawImage(img, 0, 0, size.width, size.height);
	return canvas.transferToImageBitmap();
}

/** What gets drawn for one imported file, at the size it is placed at. */
type Source = { draw: CanvasImageSource; width: number; height: number; close?: () => void };

async function decodeForImport(file: File, docW: number, docH: number): Promise<Source | null> {
	if (isSvgFile(file)) {
		const { img, text } = await loadSvg(file);
		const natural = svgSize(img, text);
		// Starts at the fitted size, but may go larger than the canvas.
		const fit = Math.min(1, docW / natural.width, docH / natural.height);
		const size = await askSvgSize(
			file,
			text,
			natural,
			Math.max(natural.width, natural.height) * fit,
			'import',
			{ width: docW, height: docH }
		);
		return size ? { draw: img, ...size } : null;
	}
	// Raster images: scaled down to fit, never up.
	const bitmap = await decodeImageFile(file);
	const fit = Math.min(1, docW / bitmap.width, docH / bitmap.height);
	return {
		draw: bitmap,
		width: bitmap.width * fit,
		height: bitmap.height * fit,
		close: () => bitmap.close()
	};
}

/** Adds each file as a new layer of the active document. */
export async function importFilesAsLayers(fileList: FileList | File[]): Promise<void> {
	const files = Array.from(fileList);
	const doc = documentRegistry.active;
	if (!doc || !files.length) {
		if (!doc) showNotice(m.open_or_create_an_image_first(), 'error');
		return;
	}
	let ok = 0;
	let failed = 0;
	for (const file of files) {
		try {
			const src = await decodeForImport(file, doc.width, doc.height);
			if (!src) continue; // SVG resolution dialog cancelled
			try {
				// Centred at its placed size.
				const w = src.width;
				const h = src.height;
				const canvas = new OffscreenCanvas(doc.width, doc.height);
				const ctx = canvas.getContext('2d')!;
				ctx.imageSmoothingQuality = 'high';
				ctx.drawImage(src.draw, (doc.width - w) / 2, (doc.height - h) / 2, w, h);
				const bitmap = canvas.transferToImageBitmap();
				try {
					if (documentRegistry.active !== doc) return; // tab switched meanwhile
					addLayerFromBitmap(bitmap, file.name.replace(/\.[^.]+$/, '') || m.imported_layer());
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
	if (ok > 0) showNotice(ok === 1 ? m.imported_1_layer() : m.imported_layers({ ok }));
	if (failed > 0) showNotice(m.file_s_could_not_be_imported({ failed }), 'error');
}

/** File > Import as Layers…: picks image files and adds them as layers. */
export function importLayersFromPicker(): void {
	const input = document.createElement('input');
	input.type = 'file';
	input.accept = `image/*,${EXTRA_IMAGE_TYPES}`;
	input.multiple = true;
	input.onchange = () => {
		if (input.files && input.files.length) void importFilesAsLayers(input.files);
	};
	input.click();
}
