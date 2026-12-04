// Layer: state (Svelte adapter). Phone layout switch + which bottom sheet is
// open. The phone layout kicks in on narrow screens and on short touch
// screens (a phone in landscape); everything wider keeps the desktop shell.

import { readable, writable } from 'svelte/store';

const MOBILE_QUERY = '(max-width: 700px), (pointer: coarse) and (max-height: 500px)';

/** True while the phone layout is active. Live: follows rotation/resizes. */
export const isMobile = readable<boolean>(false, (set) => {
	if (typeof window === 'undefined' || !window.matchMedia) return;
	const mq = window.matchMedia(MOBILE_QUERY);
	const sync = () => set(mq.matches);
	sync();
	mq.addEventListener('change', sync);
	return () => mq.removeEventListener('change', sync);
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
