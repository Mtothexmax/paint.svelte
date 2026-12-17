// Layer: platform. Files on disk in the desktop app (Tauri): native Open /
// Save As dialogs, reading and writing image files by path, and the images
// the operating system asks us to open ("Open with", double click). All
// helpers are desktop-only; `isDesktopApp()` says whether they are usable.
// The Rust side lives in src-tauri/src/lib.rs (mod files).

interface TauriInternals {
	invoke: (cmd: string, args?: unknown, options?: { headers?: Record<string, string> }) => Promise<unknown>;
}

function tauri(): TauriInternals | null {
	const t = (globalThis as { __TAURI_INTERNALS__?: TauriInternals }).__TAURI_INTERNALS__;
	return t && typeof t.invoke === 'function' ? t : null;
}

function mustTauri(): TauriInternals {
	const t = tauri();
	if (!t) throw new Error('Not running in the desktop app.');
	return t;
}

/** Calls a command of the desktop app (src-tauri/src). */
export const invokeDesktop = (cmd: string, args?: unknown) => mustTauri().invoke(cmd, args);

/** True in the Windows / macOS / Linux app (not the browser, not Android). */
export function isDesktopApp(): boolean {
	if (!tauri()) return false;
	return typeof navigator === 'undefined' || !/Android|iPhone|iPad/i.test(navigator.userAgent);
}

/** Formats Save writes back in place; anything else goes through Save As. */
export type SaveFormat = 'png' | 'jpeg' | 'webp' | 'psd' | 'pdn' | 'tiff' | 'tga';

export function formatOfPath(path: string): SaveFormat | null {
	const ext = extensionOf(path);
	if (ext === 'png') return 'png';
	if (ext === 'jpg' || ext === 'jpeg') return 'jpeg';
	if (ext === 'webp') return 'webp';
	if (ext === 'tif' || ext === 'tiff') return 'tiff';
	if (ext === 'psd' || ext === 'pdn' || ext === 'tga') return ext;
	return null;
}

export function extensionOf(path: string): string {
	const m = /\.([^.\\/]+)$/.exec(path);
	return m ? m[1].toLowerCase() : '';
}

export function baseName(path: string): string {
	return path.split(/[\\/]/).pop() || path;
}

export function dirName(path: string): string | null {
	const i = Math.max(path.lastIndexOf('/'), path.lastIndexOf('\\'));
	return i > 0 ? path.slice(0, i) : null;
}

const MIME: Record<string, string> = {
	png: 'image/png',
	jpg: 'image/jpeg',
	jpeg: 'image/jpeg',
	webp: 'image/webp',
	gif: 'image/gif',
	bmp: 'image/bmp',
	svg: 'image/svg+xml',
	avif: 'image/avif',
	ico: 'image/x-icon',
	tif: 'image/tiff',
	tiff: 'image/tiff',
	psd: 'image/vnd.adobe.photoshop'
};

// The folder of the last file opened or saved through a dialog: the next
// Open / Save As starts there (the OS dialogs do not reliably remember it).
const LAST_DIR_KEY = 'paint.svelte.lastDir';

function lastDir(): string | null {
	try {
		return localStorage.getItem(LAST_DIR_KEY);
	} catch {
		return null;
	}
}

/** Remembers the folder of `path` for the next dialog. */
export function rememberDirOf(path: string): void {
	const dir = dirName(path);
	if (!dir) return;
	try {
		localStorage.setItem(LAST_DIR_KEY, dir);
	} catch {
		/* storage unavailable */
	}
}

/** Native multi-file Open dialog (starts in `dir`, else the last used
 * folder); [] when cancelled. */
export async function pickOpenPaths(dir?: string | null): Promise<string[]> {
	const paths = (await mustTauri().invoke('pick_open_files', { dir: dir ?? lastDir() })) as string[];
	if (paths.length) rememberDirOf(paths[0]);
	return paths;
}

/** Native Save As dialog; null when cancelled. Starts in `dir` (the image's
 * own folder), else in the last used folder. */
export async function pickSavePath(name: string, dir: string | null, format: SaveFormat): Promise<string | null> {
	const ext = format === 'jpeg' ? 'jpg' : format;
	const path = (await mustTauri().invoke('pick_save_file', { name, dir: dir ?? lastDir(), ext })) as string | null;
	if (path) rememberDirOf(path);
	return path;
}

/** Reads a file into a `File` named after it (with a MIME type from the extension). */
export async function readPathAsFile(path: string): Promise<File> {
	const data = await mustTauri().invoke('read_file', { path });
	const bytes = data instanceof ArrayBuffer ? new Uint8Array(data) : new Uint8Array(data as number[]);
	const type = MIME[extensionOf(path)] ?? '';
	return new File([bytes], baseName(path), { type });
}

/** Whether a file exists at `path` (desktop app). */
export async function pathExists(path: string): Promise<boolean> {
	try {
		return (await mustTauri().invoke('path_exists', { path })) as boolean;
	} catch {
		return false;
	}
}

/** Writes `blob` to `path`, replacing the file. */
export async function writePath(path: string, blob: Blob): Promise<void> {
	const bytes = new Uint8Array(await blob.arrayBuffer());
	await mustTauri().invoke('write_file', bytes, {
		headers: { 'x-file-path': encodeURIComponent(path) }
	});
}

/**
 * Calls `open` with every file the operating system asked us to open: the
 * ones from the command line right away, and later ones (a second
 * "Open with" while the app runs) whenever they arrive.
 */
export function listenForOpenRequests(open: (paths: string[]) => void): () => void {
	const t = tauri();
	if (!t || !isDesktopApp()) return () => {};
	let busy = false;
	let again = false;
	const drain = async () => {
		if (busy) {
			again = true;
			return;
		}
		busy = true;
		try {
			do {
				again = false;
				const paths = (await t.invoke('take_open_paths')) as string[];
				if (paths.length) open(paths);
			} while (again);
		} catch (err) {
			console.error('[open] could not fetch the files to open:', err);
		} finally {
			busy = false;
		}
	};
	const w = window as unknown as { __paintOpenPaths?: () => void };
	w.__paintOpenPaths = () => void drain();
	void drain();
	return () => {
		delete w.__paintOpenPaths;
	};
}

/**
 * The image on the OS clipboard, read natively (desktop app). WebView2 often
 * gives the page's paste event no image for a picture copied in a browser —
 * only its HTML — so paste falls back to this. Null when there is no image.
 */
export async function readClipboardImage(): Promise<ImageBitmap | null> {
	const t = tauri();
	if (!t || !isDesktopApp()) return null;
	let data: unknown;
	try {
		data = await t.invoke('read_clipboard_image');
	} catch {
		return null;
	}
	const bytes = data instanceof ArrayBuffer ? new Uint8Array(data) : new Uint8Array(data as number[]);
	if (bytes.length < 8) return null;
	const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
	const width = view.getUint32(0, true);
	const height = view.getUint32(4, true);
	if (!width || !height || bytes.length < 8 + width * height * 4) return null;
	const pixels = new Uint8ClampedArray(bytes.buffer, bytes.byteOffset + 8, width * height * 4);
	return await createImageBitmap(new ImageData(pixels, width, height), { premultiplyAlpha: 'premultiply' });
}
