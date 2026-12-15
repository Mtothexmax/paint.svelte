// Layer: platform. Saving a finished file to the user's Downloads folder.
//
// Browser: a normal download (`<a download>`); where the file lands is up to
// the browser, and the page never learns the path.
// Desktop app (Tauri): WebView2 / WebKitGTK do not handle `<a download>` for
// blob URLs, so the bytes go to the `save_download` command, which writes
// them to the Downloads folder (never overwriting: "name (1).png", …) and
// copies the full path to the clipboard.
// Android app: the WebView ignores downloads too; images go into the gallery
// (Pictures/Paint.svelte), other files into Downloads (platform/android.ts).

import { isAndroidApp, saveOnAndroid } from './android';

export interface SaveResult {
	/** Full path of the written file (desktop app only). */
	path: string | null;
	/** Whether the path was copied to the clipboard. */
	pathCopied: boolean;
}

interface TauriInternals {
	invoke: (cmd: string, args?: unknown, options?: { headers?: Record<string, string> }) => Promise<unknown>;
}

function tauri(): TauriInternals | null {
	const t = (globalThis as { __TAURI_INTERNALS__?: TauriInternals }).__TAURI_INTERNALS__;
	return t && typeof t.invoke === 'function' ? t : null;
}

function browserDownload(blob: Blob, filename: string): void {
	const url = URL.createObjectURL(blob);
	const a = document.createElement('a');
	a.href = url;
	a.download = filename;
	document.body.appendChild(a);
	a.click();
	a.remove();
	setTimeout(() => URL.revokeObjectURL(url), 2000);
}

/** Saves `blob` as `filename` into the Downloads folder (see the header). */
export async function saveToDownloads(blob: Blob, filename: string): Promise<SaveResult> {
	if (isAndroidApp()) {
		return { path: await saveOnAndroid(blob, filename), pathCopied: false };
	}
	const t = tauri();
	if (!t) {
		browserDownload(blob, filename);
		return { path: null, pathCopied: false };
	}
	const bytes = new Uint8Array(await blob.arrayBuffer());
	// Raw body + the name in a header: no JSON encoding of the image bytes.
	const res = (await t.invoke('save_download', bytes, {
		headers: { 'x-file-name': encodeURIComponent(filename) }
	})) as { path: string; copied: boolean };
	return { path: res.path, pathCopied: res.copied };
}
