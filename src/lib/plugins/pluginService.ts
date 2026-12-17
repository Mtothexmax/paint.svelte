// Layer: plugins. Installed plugins: their files are kept on the device
// (IndexedDB), turned into effects, and installed / switched / removed from
// Settings ▸ Plugins or by dropping a .glsl / .js file on the app.

import { m } from '../i18n';
import { get, writable, type Readable } from 'svelte/store';
import { documentRegistry } from '../core/document/registry';
import { effectById, setPluginEffects } from '../effects/registry';
import type { ResolvedEffect } from '../effects/types';
import { getEditorRenderer, hasEditorRenderer } from '../render/EditorRenderer';
import { openDialog, type ConfirmPayload } from '../services/dialogService';
import { lastApplied } from '../state/repeat';
import { showNotice } from '../state/ui';
import { isBuiltInPlugin } from './builtin';
import { parsePlugin, PLUGIN_PREFIX, toEffect, type PluginDefinition } from './definition';
import { shaderError } from './shader';

const DB_NAME = 'paint-plugins';
const STORE = 'files';

interface StoredPlugin {
	source: string;
	enabled: boolean;
}

export interface InstalledPlugin extends StoredPlugin {
	definition: PluginDefinition;
}

function withStore<T>(mode: IDBTransactionMode, run: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
	return new Promise((resolve, reject) => {
		const open = indexedDB.open(DB_NAME, 2);
		open.onupgradeneeded = () => open.result.createObjectStore(STORE);
		open.onerror = () => reject(open.error ?? new Error(m.plugins_cannot_be_stored_in_this_browser()));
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
				reject(tx.error ?? new Error(m.saving_the_plugin_failed()));
			};
		};
	});
}

const sorted = (list: InstalledPlugin[]) => [...list].sort((a, b) => a.definition.name.localeCompare(b.definition.name));

const store = writable<InstalledPlugin[]>([]);
/** Installed plugins, by name (the built-in ones are not listed). */
export const plugins: Readable<InstalledPlugin[]> = { subscribe: store.subscribe };

const toEffects = (list: InstalledPlugin[]): ResolvedEffect[] => list.filter((p) => p.enabled).map((p) => toEffect(p.definition));

let loaded: Promise<void> | null = null;

function load(): Promise<void> {
	return (loaded ??= withStore<StoredPlugin[]>('readonly', (s) => s.getAll()).then(
		(files) => {
			const list: InstalledPlugin[] = [];
			for (const { source, enabled } of files) {
				try {
					const definition = parsePlugin(source);
					// An id that has since become a built-in effect: that one wins.
					if (!isBuiltInPlugin(definition.id)) list.push({ source, enabled, definition });
				} catch (err) {
					console.warn('[plugins] skipped:', err);
				}
			}
			store.set(sorted(list));
		},
		(err) => console.warn('[plugins] not available:', err)
	));
}

/** The enabled plugins' effects, for the effect catalog at startup. */
export async function loadPluginEffects(): Promise<ResolvedEffect[]> {
	await load();
	return toEffects(get(store));
}

function update(list: InstalledPlugin[]): void {
	store.set(sorted(list));
	setPluginEffects(toEffects(list));
	// "Repeat" must not bring a removed plugin back to life.
	const last = get(lastApplied)?.effectId;
	if (last?.startsWith(PLUGIN_PREFIX) && !effectById(last)) lastApplied.set(null);
	// Live layer effects of a changed plugin: draw them anew.
	if (!hasEditorRenderer()) return;
	for (const layer of documentRegistry.active?.layers ?? [])
		if (layer.effects?.some((e) => e.id.startsWith(PLUGIN_PREFIX))) getEditorRenderer().refreshLayerEffects(layer.id);
}

/** Reads and checks a plugin file without installing it. */
export async function inspectPlugin(file: File): Promise<InstalledPlugin> {
	const source = await file.text();
	const definition = parsePlugin(source);
	if (isBuiltInPlugin(definition.id)) throw new Error(m.is_built_in_already_give_your_version({ id: definition.id }));
	const error = definition.passes.length ? shaderError(definition) : null;
	if (error) throw new Error(m.the_shader_does_not_work({ error }));
	return { source, enabled: true, definition };
}

/** Installs a checked plugin; another version of it is replaced. */
export async function installPlugin(plugin: InstalledPlugin): Promise<void> {
	await load();
	const { id } = plugin.definition;
	await withStore('readwrite', (s) => s.put({ source: plugin.source, enabled: plugin.enabled } satisfies StoredPlugin, id));
	update([...get(store).filter((p) => p.definition.id !== id), plugin]);
}

export async function setPluginEnabled(id: string, enabled: boolean): Promise<void> {
	const plugin = get(store).find((p) => p.definition.id === id);
	if (plugin) await installPlugin({ ...plugin, enabled });
}

export async function removePlugin(id: string): Promise<void> {
	await withStore('readwrite', (s) => s.delete(id));
	update(get(store).filter((p) => p.definition.id !== id));
}

const message = (err: unknown) => (err instanceof Error ? err.message : String(err));

/** .glsl / .js files dropped on / opened with the app: asks before installing. */
export async function offerPlugins(files: File[]): Promise<void> {
	const found: InstalledPlugin[] = [];
	for (const file of files) {
		try {
			found.push(await inspectPlugin(file));
		} catch (err) {
			showNotice(`${file.name}: ${message(err)}`, 'error');
		}
	}
	if (!found.length) return;
	const names = found.map((p) => p.definition.name).join(', ');
	openDialog('confirm', {
		title: found.length > 1 ? m.install_plugins() : m.install_plugin(),
		message: found.map(({ definition: d }) => `${d.name} ${d.version}${d.author ? ` by ${d.author}` : ''}`).join(', '),
		detail:
			m.you_find_it_under_effects_plugins() +
			(found.some((p) => p.definition.script !== null)
				? m.it_contains_a_script_scripts_run_shut_off()
				: m.a_plugin_is_a_shader_it_can_change_the()),
		confirmLabel: m.install(),
		onConfirm: async () => {
			try {
				for (const plugin of found) await installPlugin(plugin);
				showNotice(m.installed({ names }));
			} catch (err) {
				showNotice(m.installing_failed({ message: message(err) }), 'error');
			}
		}
	} satisfies ConfirmPayload);
}
