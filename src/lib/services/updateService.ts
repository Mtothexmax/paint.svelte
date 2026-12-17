// Layer: services. Looks for a newer release on GitHub and offers it in a
// window. Only in the installed apps: the web app is always current and a
// store updates its own copies. The request carries nothing about the user.

import { m } from '../i18n';
import { get, writable } from 'svelte/store';
import { isNewer } from '../core/version';
import { updateWay } from '../platform/updates';
import { dialog, openDialog } from './dialogService';
import { getSettings, saveSettings } from './settingsService';

const LATEST = 'https://api.github.com/repos/Mtothexmax/paint.svelte/releases/latest';
const PAGE = 'https://github.com/Mtothexmax/paint.svelte/releases/';
const KEY = 'updates';
const DAY = 24 * 60 * 60 * 1000;

interface Saved {
	/** Look when the app starts. */
	auto: boolean;
	lastCheck: number;
	/** Version the user does not want to be asked about again. */
	skip: string;
}
const saved = () => getSettings<Saved>(KEY, { auto: true, lastCheck: 0, skip: '' });
const save = (change: Partial<Saved>) => saveSettings(KEY, { ...saved(), ...change });

export interface Update {
	version: string;
	page: string;
	/** The setup program with its checksum, when the app can install it. */
	setup: { url: string; checksum: string } | null;
}

export const autoUpdateCheck = writable(typeof localStorage === 'undefined' ? true : saved().auto);
export function setAutoUpdateCheck(on: boolean): void {
	autoUpdateCheck.set(on);
	save({ auto: on });
}
export const skipVersion = (version: string) => save({ skip: version });

interface Release {
	tag_name?: unknown;
	html_url?: unknown;
	assets?: { name?: unknown; browser_download_url?: unknown; digest?: unknown }[];
}

/** The newer release, or null when this version is the latest. */
export async function findUpdate(way: 'setup' | 'manual'): Promise<Update | null> {
	const answer = await fetch(LATEST, { cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(15000) });
	if (!answer.ok) throw new Error(m.github_answered({ status: answer.status }));
	const release = (await answer.json()) as Release;
	save({ lastCheck: Date.now() });
	const tag = String(release.tag_name ?? '');
	if (!isNewer(tag, __APP_VERSION__)) return null;
	const file = way === 'setup' ? release.assets?.find((a) => String(a.name).endsWith('-setup.exe')) : undefined;
	const checksum = /^sha256:([0-9a-f]{64})$/i.exec(String(file?.digest))?.[1];
	const page = String(release.html_url);
	return {
		version: tag.replace(/^v/, ''),
		page: page.startsWith(PAGE) ? page : `${PAGE}latest`,
		setup: file && checksum ? { url: String(file.browser_download_url), checksum } : null
	};
}

/** Settings ▸ General ▸ Check now. False when there is nothing newer. */
export async function checkNow(): Promise<boolean> {
	const way = await updateWay();
	const update = way === 'none' ? null : await findUpdate(way);
	if (update) openDialog('update', update);
	return !!update;
}

/** After the start, at most once a day. Being offline is no news. */
export async function checkAtStart(): Promise<void> {
	const { auto, lastCheck, skip } = saved();
	const since = Date.now() - lastCheck;
	if (!auto || (since >= 0 && since < DAY)) return;
	try {
		const way = await updateWay();
		const update = way === 'none' ? null : await findUpdate(way);
		if (!update || update.version === skip) return;
		// Never in place of a window that is open.
		while (get(dialog).kind) await new Promise((r) => setTimeout(r, 2000));
		openDialog('update', update);
	} catch (err) {
		console.info('[updates] could not look for a new version:', err);
	}
}
