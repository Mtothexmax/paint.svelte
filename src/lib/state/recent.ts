// Layer: state (Svelte adapter). Desktop app: recently opened / saved image
// files for the start screen's gallery — path, name and a small thumbnail —
// plus whether the gallery is collapsed and whether it is shown at all
// (File ▸ Settings). Everything lives in localStorage on this device.

import { writable, get } from 'svelte/store';

export interface RecentImage {
	path: string;
	name: string;
	/** Small JPEG data URL. */
	thumb: string;
	/** Date.now() of the last open / save. */
	at: number;
}

const LIST_KEY = 'paint.svelte.recentImages.v1';
const UI_KEY = 'paint.svelte.recentGallery.v1';
const MAX_ITEMS = 24;
const THUMB_PX = 160;

function load<T>(key: string, fallback: T): T {
	try {
		const raw = localStorage.getItem(key);
		return raw ? (JSON.parse(raw) as T) : fallback;
	} catch {
		return fallback;
	}
}
function save(key: string, value: unknown): void {
	try {
		localStorage.setItem(key, JSON.stringify(value));
	} catch {
		/* storage full / unavailable — the gallery is a convenience */
	}
}

const isBrowser = typeof window !== 'undefined';
const ui = isBrowser ? load<{ collapsed?: boolean; show?: boolean; namesOnly?: boolean }>(UI_KEY, {}) : {};

export const recentImages = writable<RecentImage[]>(
	isBrowser ? load<RecentImage[]>(LIST_KEY, []).filter((r) => r && typeof r.path === 'string') : []
);
/** Gallery folded away (only its header shows). */
export const recentCollapsed = writable<boolean>(ui.collapsed === true);
/** Settings ▸ General: show the gallery at all. */
export const showRecentImages = writable<boolean>(ui.show !== false);
/** Compact list of file names instead of thumbnails. */
export const recentNamesOnly = writable<boolean>(ui.namesOnly === true);

if (isBrowser) {
	recentImages.subscribe((list) => save(LIST_KEY, list));
	const saveUi = () =>
		save(UI_KEY, { collapsed: get(recentCollapsed), show: get(showRecentImages), namesOnly: get(recentNamesOnly) });
	recentCollapsed.subscribe(saveUi);
	showRecentImages.subscribe(saveUi);
	recentNamesOnly.subscribe(saveUi);
}

function samePath(a: string, b: string): boolean {
	const norm = (p: string) => p.replace(/\\/g, '/').toLowerCase();
	return norm(a) === norm(b);
}

/** Scales `source` (an image or canvas of `w`×`h`) into a small JPEG data URL. */
export function makeThumbnail(source: CanvasImageSource, w: number, h: number): string {
	const scale = Math.min(1, THUMB_PX / Math.max(w, h));
	const tw = Math.max(1, Math.round(w * scale));
	const th = Math.max(1, Math.round(h * scale));
	const canvas = document.createElement('canvas');
	canvas.width = tw;
	canvas.height = th;
	const ctx = canvas.getContext('2d');
	if (!ctx) return '';
	// JPEG has no alpha: show transparency on a neutral grey.
	ctx.fillStyle = '#3a3d44';
	ctx.fillRect(0, 0, tw, th);
	ctx.imageSmoothingQuality = 'high';
	ctx.drawImage(source, 0, 0, tw, th);
	return canvas.toDataURL('image/jpeg', 0.72);
}

/** Puts `path` at the front of the list (replacing an older entry). */
export function rememberRecent(path: string, name: string, thumb: string): void {
	recentImages.update((list) => {
		const old = list.find((r) => samePath(r.path, path));
		const item: RecentImage = { path, name, thumb: thumb || old?.thumb || '', at: Date.now() };
		return [item, ...list.filter((r) => !samePath(r.path, path))].slice(0, MAX_ITEMS);
	});
}

export function forgetRecent(path: string): void {
	recentImages.update((list) => list.filter((r) => !samePath(r.path, path)));
}

export function clearRecent(): void {
	recentImages.set([]);
}
