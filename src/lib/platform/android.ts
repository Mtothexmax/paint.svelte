// Layer: platform. The Android app's own bridge, `window.PaintAndroid`
// (src-tauri/gen/android/app/src/main/java/dev/paintsvelte/app/PaintBridge.kt):
// saving into the gallery / Downloads and the images other apps share with
// us ("Send to", "Open with"). The Android WebView ignores `<a download>`,
// and the desktop commands (src-tauri/src/lib.rs) are not built there.

import { m } from '../i18n';

interface PaintAndroidBridge {
	saveFile(base64: string, name: string, mime: string): string;
	takeOpenFiles(): string;
	/** Missing in apps built before it was added. */
	openLink?(url: string): void;
}

function bridge(): PaintAndroidBridge | null {
	const b = (globalThis as { PaintAndroid?: PaintAndroidBridge }).PaintAndroid;
	return b && typeof b.saveFile === 'function' ? b : null;
}

/** True in the Android app (the bridge is there). */
export function isAndroidApp(): boolean {
	return bridge() !== null;
}

/** Opens a web page in the user's browser; false outside the Android app. */
export function openAndroidLink(url: string): boolean {
	const b = bridge();
	if (!b?.openLink) return false;
	b.openLink(url);
	return true;
}

function toBase64(bytes: Uint8Array): string {
	let s = '';
	const chunk = 0x8000;
	for (let i = 0; i < bytes.length; i += chunk) {
		s += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk) as unknown as number[]);
	}
	return btoa(s);
}

function fromBase64(data: string): Uint8Array<ArrayBuffer> {
	const bin = atob(data);
	const out = new Uint8Array(bin.length);
	for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
	return out;
}

const MIME_BY_EXT: Record<string, string> = {
	png: 'image/png',
	jpg: 'image/jpeg',
	jpeg: 'image/jpeg',
	webp: 'image/webp',
	tiff: 'image/tiff',
	psd: 'image/vnd.adobe.photoshop'
};

/**
 * Saves `blob` as `filename`: images into the gallery (Pictures/Paint.svelte),
 * anything else into Downloads/Paint.svelte. Resolves to the folder path the
 * user finds it under; throws with Android's message on failure.
 */
export async function saveOnAndroid(blob: Blob, filename: string): Promise<string> {
	const b = bridge();
	if (!b) throw new Error('Not running in the Android app.');
	const ext = /\.([^.]+)$/.exec(filename)?.[1]?.toLowerCase() ?? '';
	const mime = blob.type || MIME_BY_EXT[ext] || 'application/octet-stream';
	const res = JSON.parse(b.saveFile(toBase64(new Uint8Array(await blob.arrayBuffer())), filename, mime)) as {
		ok: boolean;
		path?: string;
		error?: string;
	};
	if (!res.ok) throw new Error(res.error || m.could_not_save_the_file());
	return res.path ?? filename;
}

/**
 * Calls `open` with the images shared with the app: the one that started it
 * right away, later ones whenever Android hands them over. `failed` gets the
 * count of files that could not be read.
 */
export function listenForAndroidShares(open: (files: File[]) => void, failed: (count: number) => void): () => void {
	const b = bridge();
	if (!b) return () => {};
	const drain = () => {
		let list: { name?: string; mime?: string; data?: string; error?: string }[];
		try {
			list = JSON.parse(b.takeOpenFiles());
		} catch (err) {
			console.error('[open] could not fetch the shared files:', err);
			return;
		}
		const files: File[] = [];
		let bad = 0;
		for (const f of list) {
			if (!f.data) {
				console.error('[open] shared file unreadable:', f.name, f.error);
				bad++;
				continue;
			}
			const ext = /\.([^.]+)$/.exec(f.name ?? '')?.[1]?.toLowerCase() ?? '';
			files.push(new File([fromBase64(f.data)], f.name || 'Shared image', { type: f.mime || MIME_BY_EXT[ext] || '' }));
		}
		if (bad) failed(bad);
		if (files.length) open(files);
	};
	// MainActivity calls this on a share while the app is running.
	const w = window as unknown as { __paintOpenPaths?: () => void };
	w.__paintOpenPaths = drain;
	drain();
	return () => {
		delete w.__paintOpenPaths;
	};
}
