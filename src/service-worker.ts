/// <reference no-default-lib="true"/>
/// <reference lib="esnext" />
/// <reference lib="webworker" />
// Keeps the app's files on the device. GitHub Pages lets browsers reuse them
// for ten minutes only; after that every visit asked for each of ~80 files.
// - Built files carry a hash in their name and never change: cache first.
// - The page itself comes from the network, so updates show up at once; the
//   stored copy is for being offline or on a very slow connection.

import { build, version } from '$service-worker';

const sw = self as unknown as ServiceWorkerGlobalScope;
const PREFIX = 'paint.svelte-app-';
const CACHE = PREFIX + version;
// The AI runtime (28 MB) stays with the normal browser cache.
const ASSETS = build.filter((path) => !path.endsWith('.wasm'));
const PAGE_TIMEOUT_MS = 3000;

sw.addEventListener('install', (event) => {
	event.waitUntil(
		(async () => {
			const cache = await caches.open(CACHE);
			await Promise.all(
				ASSETS.map(async (path) => {
					// Unchanged since the last version: copy instead of loading.
					const known = await caches.match(path);
					if (known) await cache.put(path, known);
					else await cache.add(path);
				})
			);
			await cache.add(sw.registration.scope);
		})()
	);
});

sw.addEventListener('activate', (event) => {
	event.waitUntil(
		(async () => {
			for (const key of await caches.keys()) {
				// Other projects share the github.io origin: only ours.
				if (key.startsWith(PREFIX) && key !== CACHE) await caches.delete(key);
			}
			await sw.registration.navigationPreload?.enable();
			await sw.clients.claim();
		})()
	);
});

async function page(event: FetchEvent): Promise<Response> {
	const cache = await caches.open(CACHE);
	const stored = await cache.match(sw.registration.scope);
	const fresh = (async () => {
		const response = ((await event.preloadResponse) as Response | undefined) ?? (await fetch(event.request));
		if (response.ok) await cache.put(sw.registration.scope, response.clone());
		return response;
	})();
	if (!stored) return fresh;
	event.waitUntil(fresh.catch(() => {}));
	const timeout = new Promise<Response>((resolve) => setTimeout(() => resolve(stored), PAGE_TIMEOUT_MS));
	return Promise.race([fresh.catch(() => stored), timeout]);
}

async function asset(request: Request): Promise<Response> {
	const stored = await caches.match(request.url);
	if (stored) return stored;
	const response = await fetch(request);
	// A newer page than this worker: keep its files as well.
	if (response.ok) await (await caches.open(CACHE)).put(request.url, response.clone());
	return response;
}

sw.addEventListener('fetch', (event) => {
	const { request } = event;
	if (request.method !== 'GET') return;
	const url = new URL(request.url);
	if (request.mode === 'navigate' && url.origin + url.pathname === sw.registration.scope) event.respondWith(page(event));
	else if (url.href.startsWith(`${sw.registration.scope}_app/immutable/`) && !url.pathname.endsWith('.wasm')) event.respondWith(asset(request));
});
