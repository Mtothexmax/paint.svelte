// Layer: plugins. The plugins that come with the app: every file in
// ./builtin. They use the same format as installed ones.

import type { ResolvedEffect } from '../effects/types';
import { parsePlugin, toEffect } from './definition';

const sources = import.meta.glob<string>(['./builtin/*.glsl', './builtin/*.js'], { eager: true, query: '?raw', import: 'default' });

/** File name = id. */
export const isBuiltInPlugin = (id: string): boolean => `./builtin/${id}.glsl` in sources || `./builtin/${id}.js` in sources;

export function builtInPluginEffects(): ResolvedEffect[] {
	return Object.entries(sources).flatMap(([path, source]) => {
		try {
			return [toEffect(parsePlugin(source))];
		} catch (err) {
			console.error(`[plugins] ${path}:`, err);
			return [];
		}
	});
}
