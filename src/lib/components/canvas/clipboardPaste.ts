// Layer: components/canvas. Paste events of the browser, and the desktop app's
// own way to the clipboard when none arrives.
import { get } from 'svelte/store';
import { m } from '../../i18n';
import { documentRegistry } from '../../core/document/registry';
import { isDesktopApp, readClipboardImage } from '../../platform/desktopFiles';
import {
	decodeClipboardImageBlob,
	hasClipboardImage,
	pasteBitmapAsLayer,
	systemClipboardHasImage
} from '../../services/clipboardService';
import { dialog } from '../../services/dialogService';
import { openFiles } from '../../services/fileService';
import { commandForEvent } from '../../services/keymap';
import { showNotice } from '../../state/ui';
import { isTextTarget } from './keyboard';
import { clearPasteCatcher } from './pasteCatcher';

/** When the last paste event arrived (see watchNativePaste). */
let lastPasteEventAt = 0;

/**
 * Desktop app: Ctrl+V with an image on the OS clipboard sometimes fires no
 * paste event at all in WebView2. If none arrives shortly after the key,
 * read the clipboard image natively.
 */
export function watchNativePaste(e: KeyboardEvent): void {
	if (!isDesktopApp() || e.defaultPrevented) return;
	const isPaste =
		((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'v' && commandForEvent(e)?.id === 'edit.paste') ||
		(e.shiftKey && e.key === 'Insert');
	if (!isPaste || isTextTarget(e.target) || get(dialog).kind) return;
	// The keyboard handler pasted the internal clipboard itself.
	if (!systemClipboardHasImage() && hasClipboardImage()) return;
	const at = performance.now();
	setTimeout(() => {
		if (lastPasteEventAt < at) void pasteNativeClipboard();
	}, 250);
}

/** One Ctrl+V = one paste: the late paste event and the native fallback
 * (or a second event) arriving for the same key press are dropped. */
let pasteClaimedAt = -Infinity;
function claimPaste(): boolean {
	const now = performance.now();
	if (now - pasteClaimedAt < 700) return false;
	pasteClaimedAt = now;
	return true;
}

/** Pastes the OS clipboard image read natively (desktop app). */
async function pasteNativeClipboard(): Promise<void> {
	if (!claimPaste()) return;
	const bitmap = await readClipboardImage();
	if (!bitmap) return;
	if (documentRegistry.active) {
		pasteBitmapAsLayer(bitmap);
		return;
	}
	// No document: open it as a new one, like a pasted file.
	const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
	canvas.getContext('2d')!.drawImage(bitmap, 0, 0);
	bitmap.close();
	const blob = await canvas.convertToBlob({ type: 'image/png' });
	await openFiles([new File([blob], 'Clipboard.png', { type: 'image/png' })]);
}

/**
 * Native paste (Ctrl+V, or the browser's Edit > Paste): pastes an OS-
 * clipboard IMAGE as a new layer of the active document — or, with no
 * document open, as a new tab. Text pastes are ignored (the catcher is
 * wiped so nothing accumulates in it).
 */
export function onPaste(e: ClipboardEvent): void {
	lastPasteEventAt = performance.now();
	clearPasteCatcher();
	if (isTextTarget(e.target) || get(dialog).kind) return;
	const items = e.clipboardData?.items;
	if (!items) return;
	const list = Array.from(items);
	// 1) Anything the browser already labels as an image (PNG from
	//    browsers, screenshots, image files, translated DIBs).
	for (const item of list) {
		if (!item.type.startsWith('image/')) continue;
		const file = item.getAsFile();
		if (!file) continue;
		e.preventDefault();
		void pasteClipboardFile(file);
		return;
	}
	// 2) No image and no text: some clipboard managers (Ditto) expose raw
	//    bytes without a usable MIME type. Try decoding those files.
	if (list.some((item) => item.type.startsWith('text/') || item.kind === 'string')) {
		// Desktop app: WebView2 hands over only the HTML of a picture
		// copied in a browser — read the pixels natively instead.
		if (isDesktopApp()) void pasteNativeClipboard();
		return;
	}
	for (const item of list) {
		if (item.kind !== 'file') continue;
		const file = item.getAsFile();
		if (!file) continue;
		e.preventDefault();
		void pasteClipboardFile(file);
		return;
	}
}

async function pasteClipboardFile(file: File): Promise<void> {
	if (!claimPaste()) return;
	if (!documentRegistry.active) {
		await openFiles([file]);
		return;
	}
	try {
		pasteBitmapAsLayer(await decodeClipboardImageBlob(file));
	} catch {
		showNotice(m.could_not_paste_the_clipboard_image(), 'error');
	}
}
