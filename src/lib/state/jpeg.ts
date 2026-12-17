// Layer: state (Svelte adapter). How JPEG files are saved (File ▸ Settings ▸
// General): at once with a fixed quality, or asking each time.

import { writable } from 'svelte/store';
import { getSettings, saveSettings } from '../services/settingsService';

export interface JpegSettings {
	/** 1..100. With `ask` the value the question starts at. */
	quality: number;
	ask: boolean;
}

const KEY = 'jpeg';
export const JPEG_DEFAULTS: JpegSettings = { quality: 92, ask: false };

export const jpegSettings = writable<JpegSettings>(
	typeof window === 'undefined' ? JPEG_DEFAULTS : getSettings(KEY, JPEG_DEFAULTS)
);

export function setJpegSettings(change: Partial<JpegSettings>): void {
	jpegSettings.update((s) => {
		const next = { ...s, ...change };
		saveSettings(KEY, next);
		return next;
	});
}
