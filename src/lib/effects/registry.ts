// Layer: effects. Lazy effect registry.
//
// The effect definitions live in ./catalog.ts (auto-discovered, ~100 modules)
// and are loaded with `loadEffects()` AFTER the app shell has painted. Until
// then the catalog is empty: menus show their static entries, `effectById`
// returns undefined (callers already treat that as "unknown effect"), and the
// effect commands are not registered yet. Code that genuinely needs the
// definitions (session restore, …) awaits `loadEffects()`; UI reads the
// `effectCatalog` store and updates when it arrives.

import { m as msg } from '../i18n';
import { writable, type Readable } from 'svelte/store';
import type { ResolvedEffect } from './types';

/** Menu label of the top-level "Adjustments" menu: everything in the
 * `adjustments/` folder is surfaced there instead of under Effects (Paint.NET
 * groups tonal adjustments separately). */
export const ADJUSTMENTS_MENU = 'Adjustments';

/** Second group of the Adjustments menu (everything in `segmentation/`):
 * Threshold, Adaptive B&W and the clustering / graph segmenters. */
export const SEGMENTATION_MENU = 'Segmentation';

/** Canonical Effects submenu order (unknown menus sort last, alphabetically). */
const MENU_ORDER = ['blurs', 'distort', 'noise', 'photo', 'render', 'stylize'];

/** Menus that live under Adjustments instead of Effects. */
const NOT_EFFECTS = new Set([ADJUSTMENTS_MENU, SEGMENTATION_MENU]);

export interface EffectGroup {
	/** Lower-case English name, whatever language the label is in. */
	id: string;
	label: string;
	effects: ResolvedEffect[];
}

export interface EffectCatalog {
	/** All effects, sorted by label. */
	effects: readonly ResolvedEffect[];
	/** The Adjustments menu's standard group, sorted by label. */
	adjustmentEffects: readonly ResolvedEffect[];
	/** The Adjustments menu's Segmentation group, sorted by label. */
	segmentationEffects: readonly ResolvedEffect[];
	/** Effects submenus (Adjustments/Segmentation excluded), canonical order. */
	effectMenusWithEntries: readonly EffectGroup[];
	byId: ReadonlyMap<string, ResolvedEffect>;
}

/** The menus' names as shown; a menu without an entry keeps its own name. */
const MENU_NAMES: Record<string, string> = {
	adjustments: msg.adjustments(),
	segmentation: msg.segmentation(),
	blurs: msg.blurs(),
	distort: msg.distort(),
	noise: msg.noise(),
	object: msg.object(),
	photo: msg.photo(),
	plugins: msg.plugins(),
	render: msg.render(),
	stylize: msg.stylize()
};
export const menuName = (menu: string): string => MENU_NAMES[menuKey(menu)] ?? menu;

const menuKey = (label: string) => label.toLowerCase().replace(/[^a-z]/g, '');

function buildCatalog(resolved: ResolvedEffect[]): EffectCatalog {
	const effects = [...resolved].sort((a, b) => a.label.localeCompare(b.label));
	const groups = new Map<string, ResolvedEffect[]>();
	for (const e of effects) {
		if (e.unlisted || NOT_EFFECTS.has(e.menu)) continue;
		const list = groups.get(e.menu) ?? [];
		list.push(e);
		groups.set(e.menu, list);
	}
	const rank = (label: string) => {
		const i = MENU_ORDER.indexOf(menuKey(label));
		return i === -1 ? MENU_ORDER.length : i;
	};
	const effectMenusWithEntries = [...groups]
		.sort(([a], [b]) => rank(a) - rank(b) || a.localeCompare(b))
		.map(([menu, list]) => ({ id: menuKey(menu), label: menuName(menu), effects: list }));
	return {
		effects,
		adjustmentEffects: effects.filter((e) => e.menu === ADJUSTMENTS_MENU),
		segmentationEffects: effects.filter((e) => e.menu === SEGMENTATION_MENU),
		effectMenusWithEntries,
		byId: new Map(effects.map((e) => [e.id, e]))
	};
}

let current: EffectCatalog | null = null;
let loading: Promise<EffectCatalog> | null = null;
const store = writable<EffectCatalog | null>(null);
const readyHooks: ((catalog: EffectCatalog) => void)[] = [];
let builtIn: ResolvedEffect[] = [];

/**
 * Runs `hook` with the catalog once it has loaded (immediately if it already
 * has) and again whenever plugins change it — BEFORE `effectCatalog`
 * subscribers are notified, so e.g. the effect commands exist by the time
 * menus rebuild from the store.
 */
export function onEffectsLoaded(hook: (catalog: EffectCatalog) => void): void {
	readyHooks.push(hook);
	if (current) hook(current);
}

/** The loaded catalog (null until `loadEffects()` has resolved). */
export const effectCatalog: Readable<EffectCatalog | null> = { subscribe: store.subscribe };

function publish(plugins: ResolvedEffect[]): EffectCatalog {
	const catalog = buildCatalog([...builtIn, ...plugins]);
	current = catalog;
	for (const hook of readyHooks) hook(catalog);
	store.set(catalog);
	return catalog;
}

/** Installed plugins' effects. Never holds up or breaks the built-in ones. */
function loadPlugins(): Promise<ResolvedEffect[]> {
	const late = new Promise<ResolvedEffect[]>((resolve) => setTimeout(() => resolve([]), 3000));
	const found = import('../plugins/pluginService').then((m) => m.loadPluginEffects());
	return Promise.race([found, late]).catch((err) => {
		console.error('[plugins] not loaded:', err);
		return [];
	});
}

/** Swaps the installed plugins' part of the catalog. */
export function setPluginEffects(plugins: ResolvedEffect[]): void {
	if (current) publish(plugins);
}

/** Loads the effect definitions once; later calls return the same promise. */
export function loadEffects(): Promise<EffectCatalog> {
	loading ??= Promise.all([import('./catalog'), loadPlugins()]).then(
		([m, plugins]) => {
			builtIn = m.resolveEffects();
			return publish(plugins);
		},
		(err) => {
			loading = null; // allow a retry (e.g. a flaky network on first load)
			throw err;
		}
	);
	return loading;
}

/** Synchronous access for code that only runs after the catalog loaded
 * (dialogs, menus opened by the user). Null before that. */
export function getEffectCatalog(): EffectCatalog | null {
	return current;
}

/** The effect with this id, or undefined (unknown OR catalog not loaded yet). */
export function effectById(id: string): ResolvedEffect | undefined {
	return current?.byId.get(id);
}
