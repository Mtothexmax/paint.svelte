// Layer: services. Open/decode/validate/create/export documents. Talks to the
// renderer only through the render singleton (no direct pixi use).

import { get } from 'svelte/store';
import { m } from '../i18n';
import { newId } from '../core/id';
import { ImageDocument, type ViewState } from '../core/document/ImageDocument';
import { documentRegistry } from '../core/document/registry';
import { MAX_DIMENSION, validateSize } from '../core/limits';
import {
	canvasToJpegBlob,
	compositeDocumentToCanvas,
	destroyComposite,
	documentToOpaqueCanvas,
	encodeDocument,
	exportPng
} from '../render/export';
import {
	baseName,
	dirName,
	formatOfPath,
	isDesktopApp,
	pickOpenPaths,
	pickSavePath,
	readPathAsFile,
	rememberDirOf,
	writePath,
	type SaveFormat
} from '../platform/desktopFiles';
import { decodeClipboardImageBlob, readSystemClipboardImage, takeClipboardCopy } from './clipboardService';
import { decodeSvgFile, isSvgFile } from './importService';
import { rendererReady, getEditorRenderer } from '../render/EditorRenderer';
import type { EditorRenderer } from '../render/EditorRenderer';
import type { SurfaceId } from '../core/layers/Layer';
import { openDialog, type CloseConfirmPayload, type ConfirmPayload, type JpegSavePayload } from './dialogService';
import { fitView } from '../render/Viewport';
import { deviceMaxTextureSize } from './device';
import { showNotice, showToast } from '../state/ui';
import { makeThumbnail, rememberRecent } from '../state/recent';
import { jpegSettings } from '../state/jpeg';
import { finishFloatingMove } from '../state/moveTransform';
import { documentToPsdBlob, isPsdFile, psdFileToDocument } from './psdService';
import { blendModesLostInPdn, documentToPdnBlob, isPdnFile, pdnFileToDocument } from './pdnService';
import { decodeImageFile, EXTRA_IMAGE_TYPES } from './imageDecode';
import { saveToDownloads } from '../platform/saveFile';
import { isAndroidApp } from '../platform/android';

export interface NewCanvasRequest {
	name?: string;
	width: number;
	height: number;
	background: 'transparent' | string; // hex '#rrggbb'
}

function parseColor(hex: string): number {
	const clean = hex.replace('#', '');
	const value = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
	return parseInt(value.length === 6 ? value : 'ffffff', 16);
}

function initialView(width: number, height: number, vw: number, vh: number): ViewState {
	if (vw <= 0 || vh <= 0) return { zoom: 1, panX: 0, panY: 0 };
	return fitView(width, height, vw, vh);
}

let untitledCounter = 0;

/** Creates a new blank document with the requested background. */
export async function createNewDocument(req: NewCanvasRequest): Promise<boolean> {
	const name = req.name?.trim() || m.untitled({ n: ++untitledCounter });
	const validation = validateSize(req.width, req.height, deviceMaxTextureSize() ?? undefined);
	if (!validation.ok) {
		showNotice(validation.error ?? m.invalid_size(), 'error');
		return false;
	}
	const renderer = await rendererReady;
	const surfaceId =
		req.background === 'transparent'
			? renderer.surfaces.create(req.width, req.height)
			: renderer.surfaces.create(req.width, req.height, parseColor(req.background));
	const doc = new ImageDocument({
		name,
		width: req.width,
		height: req.height,
		surfaceId,
		view: initialView(req.width, req.height, renderer.viewWidth, renderer.viewHeight)
	});
	documentRegistry.open(doc);
	return true;
}

/** Opens files from a picker: the native Open dialog in the desktop app, a
 * file input (created on demand) in the browser. */
export function openFromPicker(dir?: string | null): void {
	if (isDesktopApp()) {
		void pickOpenPaths(dir)
			.then((paths) => openPaths(paths))
			.catch((err) => {
				console.error(err);
				showNotice(m.could_not_show_the_open_dialog(), 'error');
			});
		return;
	}
	// Android: `image/*` opens the photo picker, which shows pictures only
	// (no PSD, nothing outside the gallery); ask which one is wanted.
	if (isAndroidApp()) {
		openDialog('confirm', {
			title: m.open(),
			message: m.open_a_picture_from_the_gallery_or_browse(),
			detail: m.files_shows_every_folder_and_also_psd_pdn(),
			confirmLabel: m.pictures(),
			onConfirm: () => showFileInput('image/*'),
			secondaryLabel: m.files(),
			onSecondary: () => showFileInput('*/*')
		} satisfies ConfirmPayload);
		return;
	}
	showFileInput(`image/*,${EXTRA_IMAGE_TYPES},.psd,.pdn`);
}

function showFileInput(accept: string): void {
	const input = document.createElement('input');
	input.type = 'file';
	input.accept = accept;
	input.multiple = true;
	input.onchange = () => {
		if (input.files && input.files.length) void openFiles(input.files);
	};
	input.click();
}

/**
 * Desktop app: opens image files by path (Open dialog, "Open with", double
 * click). Each document remembers its path, so Save writes back to it. A file
 * that is already open is just brought to the front.
 */
export async function openPaths(paths: string[]): Promise<void> {
	const files: File[] = [];
	const filePaths: string[] = [];
	let unreadable = 0;
	for (const path of paths) {
		const open = documentRegistry.all.find((d) => d.filePath && samePath(d.filePath, path));
		if (open) {
			documentRegistry.setActive(open.id);
			continue;
		}
		try {
			files.push(await readPathAsFile(path));
			filePaths.push(path);
			rememberDirOf(path);
		} catch (err) {
			console.error(err);
			unreadable++;
		}
	}
	if (unreadable) showNotice(m.could_not_read_file_s({ unreadable }), 'error');
	if (files.length) await openFiles(files, filePaths);
}

/**
 * File ▸ Revert (desktop app): reloads the active image from its file on
 * disk, discarding every change and the undo history. Asks first; does
 * nothing (with a hint) when the file no longer exists. The reloaded image
 * keeps the tab position.
 */
export async function revertActiveDocument(): Promise<void> {
	const doc = documentRegistry.active;
	const path = doc?.filePath;
	if (!doc || !path || !isDesktopApp()) return;
	let file: File;
	try {
		file = await readPathAsFile(path);
	} catch {
		showToast(m.cannot_revert_no_longer_exists_or_cannot_be({ path: baseName(path) }));
		return;
	}
	openDialog('confirm', {
		title: m.revert(),
		message: m.reload_from_disk({ path: baseName(path) }),
		detail: m.all_changes_and_the_undo_history_of_this(),
		confirmLabel: m.revert(),
		onConfirm: async () => {
			if (!documentRegistry.getById(doc.id)) return;
			const index = documentRegistry.indexOf(doc.id);
			const before = new Set(documentRegistry.all.map((d) => d.id));
			await openFiles([file], [path]);
			const fresh = documentRegistry.all.find((d) => !before.has(d.id) && d.filePath === path);
			if (!fresh) return; // decoding failed (openFiles told the user)
			documentRegistry.move(fresh.id, index);
			documentRegistry.close(doc.id);
			documentRegistry.setActive(fresh.id);
			showNotice(m.reverted_to_the_saved({ path: baseName(path) }));
		}
	} satisfies ConfirmPayload);
}

/** Windows paths are case-insensitive and may use either slash. */
function samePath(a: string, b: string): boolean {
	const norm = (p: string) => p.replace(/\\/g, '/').toLowerCase();
	return norm(a) === norm(b);
}

/** Decodes + validates files and opens each as a new tab. `paths[i]` is the
 * file on disk `files[i]` came from (desktop app), if known. */
export async function openFiles(fileList: FileList | File[], paths?: (string | null)[]): Promise<void> {
	const files = Array.from(fileList);
	const isPlugin = files.map((f) => /\.(glsl|js)$/i.test(f.name));
	if (isPlugin.includes(true)) {
		// Plugins are offered for installing; images among them still open.
		await openFiles(files.filter((_, i) => !isPlugin[i]), paths?.filter((_, i) => !isPlugin[i]));
		const { offerPlugins } = await import('../plugins/pluginService');
		return offerPlugins(files.filter((_, i) => isPlugin[i]));
	}
	if (!files.length) return;
	let ok = 0;
	let failed = 0;
	const limit = deviceMaxTextureSize();
	for (const [index, file] of files.entries()) {
		try {
			if (isPsdFile(file) || isPdnFile(file)) {
				// Photoshop / Paint.NET file: opens with its layers.
				const renderer = await rendererReady;
				const read = isPdnFile(file) ? pdnFileToDocument : psdFileToDocument;
				const doc = await read(renderer, file, (w, h) =>
					w > 0 && h > 0 && w <= MAX_DIMENSION && h <= MAX_DIMENSION && w * h <= 2 ** 26 && validateSize(w, h, limit ?? undefined).ok
				);
				if (!doc) {
					failed++;
					continue;
				}
				doc.filePath = paths?.[index] ?? null;
				if (doc.filePath) rememberRecent(doc.filePath, file.name || baseName(doc.filePath), '');
				documentRegistry.open(doc);
				ok++;
				continue;
			}
			// DIB-tolerant: clipboard managers (Ditto) serve bare CF_DIB. SVGs
			// are rasterised at their own size.
			const bitmap = isSvgFile(file) ? await decodeSvgFile(file) : await decodeImageFile(file);
			if (!bitmap) continue; // SVG resolution dialog cancelled
			if (bitmap.width > MAX_DIMENSION || bitmap.height > MAX_DIMENSION || bitmap.width * bitmap.height > 2 ** 26) {
				bitmap.close();
				failed++;
				continue;
			}
			const v = validateSize(bitmap.width, bitmap.height, limit ?? undefined);
			if (!v.ok) {
				bitmap.close();
				failed++;
				continue;
			}
			const renderer = await rendererReady;
			const w = bitmap.width;
			const h = bitmap.height;
			const surfaceId = renderer.surfaces.createFromBitmap(bitmap);
			// Desktop app: a file opened by path joins the start-screen gallery.
			const path = paths?.[index];
			if (path) rememberRecent(path, file.name || baseName(path), makeThumbnail(bitmap, w, h));
			// The texture now owns a copy; the bitmap can be released.
			bitmap.close();
			const doc = new ImageDocument({
				name: file.name || m.image(),
				width: w,
				height: h,
				surfaceId,
				view: initialView(w, h, renderer.viewWidth, renderer.viewHeight)
			});
			doc.filePath = paths?.[index] ?? null;
			documentRegistry.open(doc);
			ok++;
		} catch {
			failed++;
		}
	}
	if (ok > 0) {
		showNotice(ok === 1 ? m.opened_1_document() : m.opened_documents({ ok }));
	}
	if (failed > 0) {
		showNotice(
			failed === files.length
				? m.could_not_open_the_file_s_unsupported_or_too()
				: m.file_s_skipped_unsupported_or_too_large({ failed }),
			'error'
		);
	}
}

/**
 * Opens an image taken from the OS clipboard as a brand-new document. Reads the
 * first image item (e.g. a screenshot or copied picture) and opens it in a new
 * tab. Requires a secure context (https / localhost) for clipboard access.
 */
export async function openFromClipboard(): Promise<void> {
	if (typeof navigator === 'undefined' || !navigator.clipboard?.read) {
		showNotice(m.clipboard_access_is_not_available_here(), 'error');
		return;
	}
	try {
		const items = await navigator.clipboard.read();
		for (const item of items) {
			const type = item.types.find((t) => t.startsWith('image/'));
			if (!type) continue;
			const blob = await item.getType(type);
			// DIB-tolerant (see decodeClipboardImageBlob).
			const bitmap = await decodeClipboardImageBlob(blob);
			const tooBig = bitmap.width > MAX_DIMENSION || bitmap.height > MAX_DIMENSION || bitmap.width * bitmap.height > 2 ** 26;
			const v = validateSize(bitmap.width, bitmap.height, deviceMaxTextureSize() ?? undefined);
			if (tooBig || !v.ok) {
				bitmap.close();
				showNotice(m.clipboard_image_is_too_large(), 'error');
				return;
			}
			const renderer = await rendererReady;
			const w = bitmap.width;
			const h = bitmap.height;
			const surfaceId = renderer.surfaces.createFromBitmap(bitmap);
			bitmap.close();
			openSurfaceAsDocument(surfaceId, w, h, m.clipboard());
			showNotice(m.opened_image_from_clipboard());
			return;
		}
		showNotice(m.clipboard_contains_no_image(), 'error');
	} catch (err) {
		console.error(err);
		showNotice(m.could_not_read_the_clipboard(), 'error');
	}
}

/**
 * Edit ▸ Paste into New Image: the clipboard image in a new tab of exactly
 * its size. The system clipboard wins, our own copy is the fallback.
 */
export async function pasteIntoNewImage(): Promise<void> {
	const renderer = await rendererReady;
	const bitmap = await readSystemClipboardImage();
	if (!bitmap) {
		const copy = takeClipboardCopy();
		if (copy) openSurfaceAsDocument(copy.surfaceId, copy.width, copy.height, m.clipboard());
		else showNotice(m.clipboard_contains_no_image(), 'error');
		return;
	}
	const { width, height } = bitmap;
	if (width * height > 2 ** 26 || !validateSize(width, height, deviceMaxTextureSize() ?? undefined).ok) {
		bitmap.close();
		showNotice(m.clipboard_image_is_too_large(), 'error');
		return;
	}
	const surfaceId = renderer.surfaces.createFromBitmap(bitmap);
	bitmap.close();
	openSurfaceAsDocument(surfaceId, width, height, m.clipboard());
}

/**
 * Opens an already uploaded surface (`width`×`height`, now owned by the new
 * document) in a new tab. It never came from a file, so it starts out
 * unsaved and closing it asks first.
 */
export function openSurfaceAsDocument(surfaceId: SurfaceId, width: number, height: number, name: string): ImageDocument {
	const renderer = getEditorRenderer();
	const doc = new ImageDocument({
		name,
		width,
		height,
		surfaceId,
		view: initialView(width, height, renderer.viewWidth, renderer.viewHeight)
	});
	doc.setDirty(true);
	documentRegistry.open(doc);
	return doc;
}

/** Formats with their own menu command. PSD and PDN keep the layers. */
export type ExtraFormat = 'psd' | 'pdn' | 'tiff' | 'tga';

/** The document as a JPEG: at once with the quality from the settings, or
 * after asking for one. Null: the question was cancelled. */
async function encodeJpeg(renderer: EditorRenderer, doc: ImageDocument): Promise<Blob | null> {
	const { quality, ask } = get(jpegSettings);
	const canvas = documentToOpaqueCanvas(renderer, doc);
	if (!ask) return canvasToJpegBlob(canvas, quality);
	return new Promise((onChoose) => openDialog('jpegSave', { canvas, quality, onChoose } satisfies JpegSavePayload));
}

/** The document encoded as `format` (flat formats: as shown). Null: cancelled. */
async function encodeAs(renderer: EditorRenderer, doc: ImageDocument, format: SaveFormat): Promise<Blob | null> {
	if (format === 'jpeg') return encodeJpeg(renderer, doc);
	if (format === 'psd') return documentToPsdBlob(renderer, doc);
	if (format === 'pdn') {
		const blob = await documentToPdnBlob(renderer, doc);
		if (blendModesLostInPdn(doc)) showToast(m.paint_net_does_not_have_every_blend_mode());
		return blob;
	}
	if (format !== 'tiff' && format !== 'tga') return encodeDocument(renderer, doc, format);
	const { width, height } = doc;
	const composite = compositeDocumentToCanvas(renderer, doc);
	let pixels: Uint8ClampedArray<ArrayBuffer>;
	try {
		pixels = composite.canvas.getContext('2d')!.getImageData(0, 0, width, height).data as Uint8ClampedArray<ArrayBuffer>;
	} finally {
		destroyComposite(composite);
	}
	if (format === 'tiff') {
		const { encodeTiff } = await import('../core/formats/tiff');
		return new Blob([await encodeTiff({ width, height, pixels })], { type: 'image/tiff' });
	}
	const { encodeTga } = await import('../core/formats/tga');
	return new Blob([encodeTga({ width, height, pixels })], { type: 'application/octet-stream' });
}

/** Exports the active document as PNG (default) or JPG via a download.
 * Resolves true when the file was written (the document then counts as saved). */
export async function exportActiveDocument(format: 'png' | 'jpg' | ExtraFormat = 'png'): Promise<boolean> {
	const doc = documentRegistry.active;
	if (!doc) {
		showNotice(m.no_document_is_open(), 'error');
		return false;
	}
	const renderer = await rendererReady;
	try {
		let saved;
		if (format === 'png') saved = await exportPng(renderer, doc);
		else {
			const blob = await encodeAs(renderer, doc, format === 'jpg' ? 'jpeg' : format);
			if (!blob) return false;
			saved = await saveToDownloads(blob, `${doc.name.replace(/\.[^.]+$/, '')}.${format}`);
		}
		if (saved.path) {
			showNotice(saved.pathCopied ? m.saved_to_path_copied({ path: saved.path }) : m.saved_to({ path: saved.path }));
		}
		doc.markSaved();
		documentRegistry.notifyChange(doc);
		return true;
	} catch (err) {
		console.error(err);
		// Android reports why (e.g. a missing storage permission).
		showNotice(isAndroidApp() && err instanceof Error ? m.export_failed({ message: err.message }) : m.export_failed_2(), 'error');
		return false;
	}
}

/**
 * Save (Ctrl+S). Desktop app: writes the image back to the file it came from
 * when we can write its format; otherwise (new image, GIF, SVG, …) asks
 * where to save, like Save As. Browser: downloads a PNG.
 * Resolves true when the file was written.
 */
export async function saveActiveDocument(): Promise<boolean> {
	if (!isDesktopApp()) return exportActiveDocument('png');
	const doc = documentRegistry.active;
	if (!doc) {
		showNotice(m.no_document_is_open(), 'error');
		return false;
	}
	const format = doc.filePath ? formatOfPath(doc.filePath) : null;
	if (!doc.filePath || !format) return saveActiveDocumentAs();
	return writeDocument(doc, doc.filePath, format);
}

/**
 * Save As (Ctrl+Shift+S). Desktop app: native dialog (the
 * format follows the chosen extension), then the image belongs to the new
 * file. Browser: downloads a PNG.
 */
export async function saveActiveDocumentAs(): Promise<boolean> {
	if (!isDesktopApp()) return exportActiveDocument('png');
	const doc = documentRegistry.active;
	if (!doc) {
		showNotice(m.no_document_is_open(), 'error');
		return false;
	}
	const current = doc.filePath ? formatOfPath(doc.filePath) : null;
	const stem = (doc.filePath ? baseName(doc.filePath) : doc.name).replace(/\.[^.]+$/, '') || m.image();
	const format: SaveFormat = current ?? 'png';
	let path: string | null;
	try {
		path = await pickSavePath(`${stem}.${format === 'jpeg' ? 'jpg' : format}`, doc.filePath ? dirName(doc.filePath) : null, format);
	} catch (err) {
		console.error(err);
		showNotice(m.could_not_show_the_save_dialog(), 'error');
		return false;
	}
	if (!path) return false;
	// No or an unknown extension: PNG.
	let chosen = formatOfPath(path);
	if (!chosen) {
		path = `${path}.png`;
		chosen = 'png';
	}
	return writeDocument(doc, path, chosen);
}

/**
 * Save as PSD / PDN (both keep the layers: names, visibility, opacity, blend
 * modes), TIFF or TGA. Desktop app: Save dialog, then the image belongs to
 * that file. Browser: downloads it.
 */
export async function saveActiveDocumentAsFormat(format: ExtraFormat): Promise<boolean> {
	if (!isDesktopApp()) return exportActiveDocument(format);
	const doc = documentRegistry.active;
	if (!doc) {
		showNotice(m.no_document_is_open(), 'error');
		return false;
	}
	const stem = (doc.filePath ? baseName(doc.filePath) : doc.name).replace(/\.[^.]+$/, '') || m.image();
	let path: string | null;
	try {
		path = await pickSavePath(`${stem}.${format}`, doc.filePath ? dirName(doc.filePath) : null, format);
	} catch (err) {
		console.error(err);
		showNotice(m.could_not_show_the_save_dialog(), 'error');
		return false;
	}
	if (!path) return false;
	const chosen = formatOfPath(path);
	if (!chosen) path = `${path}.${format}`;
	return writeDocument(doc, path, chosen ?? format);
}

async function writeDocument(doc: ImageDocument, path: string, format: SaveFormat): Promise<boolean> {
	const renderer = await rendererReady;
	let blob: Blob | null;
	try {
		blob = await encodeAs(renderer, doc, format);
		if (!blob) return false;
		await writePath(path, blob);
	} catch (err) {
		console.error(err);
		showNotice(m.could_not_save({ path: baseName(path) }), 'error');
		return false;
	}
	doc.filePath = path;
	doc.name = baseName(path);
	doc.markSaved();
	void createImageBitmap(blob)
		.then((bmp) => {
			rememberRecent(path, baseName(path), makeThumbnail(bmp, bmp.width, bmp.height));
			bmp.close();
		})
		.catch(() => rememberRecent(path, baseName(path), ''));
	documentRegistry.notifyChange(doc);
	showNotice(m.saved({ path: baseName(path) }));
	return true;
}

/** Closes the active document (if any), asking first when it has unsaved changes. */
export function closeActiveDocument(): void {
	const doc = documentRegistry.active;
	if (doc) closeDocument(doc.id);
}

/** Switches the active tab to the given document. */
export function switchToDocument(id: string): void {
	finishFloatingMove();
	documentRegistry.setActive(id);
}

/**
 * Closes a specific document (tab). With unsaved changes the user is asked
 * first: Save (then close), Don't Save (close) or Cancel.
 */
export function closeDocument(id: string): void {
	const doc = documentRegistry.getById(id);
	if (!doc) return;
	finishFloatingMove();
	if (!doc.modified) {
		documentRegistry.close(id);
		return;
	}
	// Show which image is meant.
	documentRegistry.setActive(id);
	openDialog('closeConfirm', {
		docId: id,
		docName: doc.name,
		onSave: async () => {
			if (documentRegistry.getById(id) !== doc) return;
			documentRegistry.setActive(id);
			if (await saveActiveDocument()) documentRegistry.close(id);
		},
		onDiscard: () => {
			if (documentRegistry.getById(id) === doc) documentRegistry.close(id);
		},
		onDiscardAll: () => {
			for (const d of [...documentRegistry.all]) documentRegistry.close(d.id);
		}
	} satisfies CloseConfirmPayload);
}

/** Convenience id generator re-export kept local to this service. */
export { newId };
