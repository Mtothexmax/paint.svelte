// Layer: effects. The effect CATALOG: every effect definition, discovered at
// build time. Loaded lazily by registry.ts (`loadEffects()`), so the ~100
// effect modules land in their own chunk and are fetched right after the app
// shell has painted instead of blocking startup.
//
// Every effect is one file under `src/lib/effects/<menu>/<id>.ts` that
// default-exports an EffectDefinition — adding an effect needs no registry
// edits: drop a file in and it appears in its menu and gets its command.
//
// Only the effect FOLDERS are globbed. Infra files (types.ts, registry.ts,
// index.ts, apply.ts, shaders.ts, catalog.ts) are excluded on purpose:
// `index.ts` re-exports the registry, and pulling it into the glob created an
// import cycle that left a module namespace `undefined` in production builds.

import { builtInPluginEffects } from '../plugins/builtin';
import type { EffectDefinition, EffectSettings, ResolvedEffect } from './types';

const modules = import.meta.glob<{ default?: unknown }>(
	[
		'./adjustments/*.ts',
		'./blurs/*.ts',
		'./distort/*.ts',
		'./noise/*.ts',
		'./object/*.ts',
		'./photo/*.ts',
		'./plugins/*.ts',
		'./render/*.ts',
		'./segmentation/*.ts',
		'./stylize/*.ts'
	],
	{ eager: true }
);

function titleCase(s: string): string {
	return s.charAt(0).toUpperCase() + s.slice(1);
}

function isEffectDefinition(value: unknown): value is EffectDefinition {
	if (!value || typeof value !== 'object') return false;
	const def = value as Partial<EffectDefinition>;
	return typeof def.label === 'string' && Array.isArray(def.params) && typeof def.filter === 'function';
}

/** Default settings of a definition. An `xy` param stores its halves under
 * `keyX` / `keyY`, so it seeds BOTH (seeding only `key` left filters that read
 * `settings.keyX` with `undefined`, i.e. NaN in the uniform). */
function defaultsOf(def: EffectDefinition): EffectSettings {
	return Object.fromEntries(
		def.params.flatMap((p) =>
			p.kind === 'xy'
				? [
						[`${p.key}X`, p.default],
						[`${p.key}Y`, p.defaultY ?? p.default]
					]
				: [[p.key, p.default]]
		)
	) as EffectSettings;
}

/** All effect definitions with id (file name), menu (folder) and defaults,
 * plus the plugins that come with the app (src/lib/plugins/builtin). */
export function resolveEffects(): ResolvedEffect[] {
	const out: ResolvedEffect[] = builtInPluginEffects();
	for (const [path, mod] of Object.entries(modules)) {
		const entry = mod?.default; // defensive: a namespace can be undefined mid-cycle
		if (!isEffectDefinition(entry)) continue;
		const parts = path.replace(/^\.\//, '').replace(/\.ts$/, '').split('/');
		const id = parts[parts.length - 1];
		if (!id) continue;
		const folder = parts.slice(0, -1).join('/');
		out.push({
			...entry,
			id,
			menu: entry.menu ?? (folder ? titleCase(folder.split('/').pop()!) : 'Effects'),
			defaults: defaultsOf(entry)
		});
	}
	return out;
}
