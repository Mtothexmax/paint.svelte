// Layer: state (Svelte adapter). Phone layout switch + which bottom sheet is
// open. The phone layout belongs to the DEVICE, not the window size: the
// Android app and mobile browsers get it (a mobile browser's "Desktop site"
// switch, or DevTools device mode, changes the user agent and so the
// layout); a narrow desktop window keeps the desktop shell.

import { readable, writable } from 'svelte/store';

/** Mobile device / mobile browser mode, from the user agent. */
function mobileDevice(): boolean {
	if (typeof navigator === 'undefined') return false;
	const uaData = (navigator as Navigator & { userAgentData?: { mobile?: boolean } }).userAgentData;
	if (typeof uaData?.mobile === 'boolean' && uaData.mobile) return true;
	// Android covers the app's WebView and Android tablets ("Mobile"-less UA).
	return /Android|iPhone|iPad|iPod|Mobi/i.test(navigator.userAgent);
}

/** True while the phone layout is active (fixed per page load). */
export const isMobile = readable<boolean>(false, (set) => {
	set(mobileDevice());
});

/** Bottom sheets of the phone layout (one at a time). */
export type MobileSheet = 'menu' | 'layers' | 'history' | 'docs' | 'save';

export const mobileSheet = writable<MobileSheet | null>(null);

/** Opens a sheet, or closes it when it is already the open one. */
export function toggleMobileSheet(sheet: MobileSheet): void {
	mobileSheet.update((cur) => (cur === sheet ? null : sheet));
}

export function closeMobileSheet(): void {
	mobileSheet.set(null);
}
