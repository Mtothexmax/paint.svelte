// Layer: platform. Native side of updates and of links into the user's
// browser (src-tauri/src/updates.rs, PaintBridge.kt).

import { invokeDesktop, isDesktopApp } from './desktopFiles';
import { isAndroidApp, openAndroidLink } from './android';

/** Who updates this copy: "none" (web app: always current; store installs),
 * "setup" (it can install the new version itself) or "manual". */
export async function updateWay(): Promise<'none' | 'setup' | 'manual'> {
	if (isAndroidApp()) return 'manual';
	if (!isDesktopApp()) return 'none';
	const kind = await invokeDesktop('install_kind');
	return kind === 'store' ? 'none' : kind === 'setup' ? 'setup' : 'manual';
}

/** Downloads and starts the setup program; the app closes. */
export async function installUpdate(url: string, checksum: string): Promise<void> {
	await invokeDesktop('install_update', { url, checksum });
}

/** Opens a web page outside the app. */
export function openLink(url: string): void {
	if (isDesktopApp()) void invokeDesktop('open_link', { url });
	else if (!openAndroidLink(url)) window.open(url, '_blank', 'noopener');
}

/** Links in the installed apps open in the user's browser, never in (or
 * instead of) the app window. */
export function routeExternalLinks(): () => void {
	if (!isDesktopApp() && !isAndroidApp()) return () => {};
	const onClick = (e: MouseEvent) => {
		const link = (e.target as Element | null)?.closest?.('a[href]') as HTMLAnchorElement | null;
		if (!link || link.target !== '_blank' || !link.href.startsWith('https://')) return;
		e.preventDefault();
		openLink(link.href);
	};
	window.addEventListener('click', onClick);
	return () => window.removeEventListener('click', onClick);
}
