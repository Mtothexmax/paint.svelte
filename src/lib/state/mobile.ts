// Layer: state (Svelte adapter). Phone layout switch + which bottom sheet is
// open. By default ('auto') the phone layout belongs to the DEVICE, not the
// window size: the Android app and mobile browsers get it (a mobile browser's
// "Desktop site" switch, or DevTools device mode, changes the user agent and
// so the layout); a narrow desktop window keeps the desktop shell. View >
// Desktop / Mobile Layout overrides that (remembered across restarts).

import { derived, get, writable } from 'svelte/store';
import { getSettings, saveSettings } from '../services/settingsService';

/** Mobile device / mobile browser mode, from the user agent. */
function mobileDevice(): boolean {
	if (typeof navigator === 'undefined') return false;
	const uaData = (navigator as Navigator & { userAgentData?: { mobile?: boolean } }).userAgentData;
	if (typeof uaData?.mobile === 'boolean' && uaData.mobile) return true;
	// Android covers the app's WebView and Android tablets ("Mobile"-less UA).
	return /Android|iPhone|iPad|iPod|Mobi/i.test(navigator.userAgent);
}

export type LayoutMode = 'auto' | 'desktop' | 'mobile';

const SETTINGS_KEY = 'view.layout';

function storedMode(): LayoutMode {
	if (typeof window === 'undefined') return 'auto';
	const m = getSettings<{ mode: string }>(SETTINGS_KEY, { mode: 'auto' }).mode;
	return m === 'desktop' || m === 'mobile' ? m : 'auto';
}

/** The user's layout choice (View menu); 'auto' follows the device. */
export const layoutMode = writable<LayoutMode>(storedMode());

export function setLayoutMode(mode: LayoutMode): void {
	layoutMode.set(mode);
	saveSettings(SETTINGS_KEY, { mode });
	mobileSheet.set(null);
}

/** True while the phone layout is active. */
export const isMobile = derived(layoutMode, (mode) =>
	mode === 'mobile' ? true : mode === 'desktop' ? false : mobileDevice()
);

/** Bottom sheets of the phone layout (one at a time). */
export type MobileSheet = 'menu' | 'effects' | 'layers' | 'history' | 'docs' | 'save';

export const mobileSheet = writable<MobileSheet | null>(null);

/** Opens a sheet, or closes it when it is already the open one. */
export function toggleMobileSheet(sheet: MobileSheet): void {
	mobileSheet.update((cur) => (cur === sheet ? null : sheet));
}

export function closeMobileSheet(): void {
	mobileSheet.set(null);
}

/** Puts the caret into a field a dialog opened for typing, but only on a
 * computer: on a phone (or any touch-only screen) that would pop up the
 * on-screen keyboard over half the dialog, unasked. */
export function autoFocus(el: HTMLInputElement | null | undefined, select = false): void {
	if (!el || get(isMobile)) return;
	if (typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches && !matchMedia('(any-pointer: fine)').matches) return;
	el.focus();
	if (select) el.select();
}
