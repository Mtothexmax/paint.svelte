// Layer: platform. Registers the service worker (src/service-worker.ts) that
// keeps the website's own files on the device: later visits start without
// asking the server for each file, and work offline. The desktop and Android
// apps ship their files, so they do not need it.

import { base } from '$app/paths';

export function registerOfflineCache(): void {
	if (import.meta.env.DEV || !('serviceWorker' in navigator) || '__TAURI_INTERNALS__' in window) return;
	// Late enough not to compete with startup.
	setTimeout(() => {
		navigator.serviceWorker.register(`${base}/service-worker.js`).catch((err) => console.warn('[offline] not available:', err));
	}, 3000);
}
