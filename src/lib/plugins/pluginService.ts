// Layer: plugins. Installed plugins: stored on the device (IndexedDB), turned
// into effects, installed / switched / removed from Settings ▸ Plugins or by
// dropping a .paintjs file on the app.

import { get, writable, type Readable } from 'svelte/store';
import { documentRegistry } from '../core/document/registry';
import { setPluginEffects } from '../effects/registry';
import type { ResolvedEffect } from '../effects/types';
import { getEditorRenderer, hasEditorRenderer } from '../render/EditorRenderer';
import { openDialog, type ConfirmPayload } from '../services/dialogService';
import { lastApplied } from '../state/repeat';
import { showNotice } from '../state/ui';
import { checkDefinition, readPackage } from './package';
import { closePlugin, describePlugin } from './sandbox';
import { shaderError } from './shader';
import { toResolvedEffect } from './toEffect';
import type { PluginRecord } from './types';

const DB_NAME = 'paint-plugins';
const STORE = 'plugins';

function withStore<T>(mode: IDBTransactionMode, run: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
	return new Promise((resolve, reject) => {
		const open = indexedDB.open(DB_NAME, 1);
		open.onupgradeneeded = () => open.result.createObjectStore(STORE);
		open.onerror = () => reject(open.error ?? new Error('Plugins cannot be stored in this browser.'));
		open.onsuccess = () => {
			const db = open.result;
			const tx = db.transaction(STORE, mode);
			const req = run(tx.objectStore(STORE));
			tx.oncomplete = () => {
				db.close();
				resolve(req.result);
			};
			tx.onabort = () => {
				db.close();
				reject(tx.error ?? new Error('Saving the plugin failed.'));
			};
		};
	});
}

const byName = (records: PluginRecord[]) => [...records].sort((a, b) => a.manifest.name.localeCompare(b.manifest.name));

const store = writable<PluginRecord[]>([]);
/** Installed plugins, by name. */
export const plugins: Readable<PluginRecord[]> = { subscribe: store.subscribe };

const toEffects = (records: PluginRecord[]): ResolvedEffect[] =>
	records.filter((r) => r.enabled).flatMap((r) => r.effects.map((e) => toResolvedEffect(r, e)));

let loaded: Promise<void> | null = null;

function load(): Promise<void> {
	return (loaded ??= withStore<PluginRecord[]>('readonly', (s) => s.getAll()).then(
		(records) => store.set(byName(records)),
		(err) => console.warn('[plugins] not available:', err)
	));
}

/** The enabled plugins' effects, for the effect catalog at startup. */
export async function loadPluginEffects(): Promise<ResolvedEffect[]> {
	await load();
	return toEffects(get(store));
}

function update(records: PluginRecord[]): void {
	store.set(byName(records));
	// "Repeat" must not bring a removed plugin back to life.
	if (get(lastApplied)?.effectId?.startsWith('plugin.')) lastApplied.set(null);
	setPluginEffects(toEffects(records));
	// Live layer effects of a changed plugin: draw them anew.
	if (!hasEditorRenderer()) return;
	for (const layer of documentRegistry.active?.layers ?? [])
		if (layer.effects?.some((e) => e.id.startsWith('plugin.'))) getEditorRenderer().refreshLayerEffects(layer.id);
}

/** Reads and checks a package without installing it. */
export async function inspectPlugin(file: File): Promise<PluginRecord> {
	const { manifest, source } = await readPackage(file);
	const { effects, skipped } = checkDefinition(await describePlugin(source));
	for (const effect of effects) {
		// With a CPU version there is a way to run it anyway.
		const error = effect.shader.length && !effect.cpu ? shaderError(effect) : null;
		if (error) throw new Error(`The shader of ${effect.name} does not work: ${error}`);
	}
	return { manifest, source, effects, skipped, enabled: true, installedAt: Date.now() };
}

/** Installs a checked plugin; another version of it is replaced. */
export async function installPlugin(record: PluginRecord): Promise<void> {
	await load();
	const { id } = record.manifest;
	await withStore('readwrite', (s) => s.put(record, id));
	closePlugin(id);
	update([...get(store).filter((r) => r.manifest.id !== id), record]);
}

export async function setPluginEnabled(id: string, enabled: boolean): Promise<void> {
	const record = get(store).find((r) => r.manifest.id === id);
	if (!record) return;
	const next = { ...record, enabled };
	await withStore('readwrite', (s) => s.put(next, id));
	closePlugin(id);
	update(get(store).map((r) => (r.manifest.id === id ? next : r)));
}

export async function removePlugin(id: string): Promise<void> {
	await withStore('readwrite', (s) => s.delete(id));
	closePlugin(id);
	update(get(store).filter((r) => r.manifest.id !== id));
}

const message = (err: unknown) => (err instanceof Error ? err.message : String(err));

/** .paintjs files dropped on / opened with the app: asks before installing. */
export async function offerPlugins(files: File[]): Promise<void> {
	const records: PluginRecord[] = [];
	for (const file of files) {
		try {
			records.push(await inspectPlugin(file));
		} catch (err) {
			showNotice(`${file.name}: ${message(err)}`, 'error');
		}
	}
	if (!records.length) return;
	const skipped = records.flatMap((r) => r.skipped);
	openDialog('confirm', {
		title: records.length > 1 ? 'Install plugins?' : 'Install plugin?',
		message: records.map((r) => `${r.manifest.name} ${r.manifest.version} by ${r.manifest.author}`).join(', '),
		detail:
			`Adds: ${records.flatMap((r) => r.effects.map((e) => e.name)).join(', ')}.` +
			(skipped.length ? ` Not available here: ${skipped.join(', ')}.` : '') +
			' Plugins run isolated: they get the pixels of the layer they change, but no internet and no files.',
		confirmLabel: 'Install',
		onConfirm: async () => {
			try {
				for (const record of records) await installPlugin(record);
				showNotice(`Installed ${records.map((r) => r.manifest.name).join(', ')}.`);
			} catch (err) {
				showNotice(`Installing failed: ${message(err)}`, 'error');
			}
		}
	} satisfies ConfirmPayload);
}
