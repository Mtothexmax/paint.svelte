// Layer: effects. Colour params marked `fromPalette` start as the current
// primary / secondary colour (Render ▸ Clouds, as in Paint.NET).

import { get } from 'svelte/store';
import { foregroundColor, backgroundColor } from '../state/ui';
import type { EffectParam, EffectSettings } from './types';

/** `settings` with every `fromPalette` colour set to the palette's colour now. */
export function withPaletteColors(def: { params: EffectParam[] }, settings: EffectSettings): EffectSettings {
	const own = def.params.filter((p) => p.kind === 'color' && p.fromPalette);
	if (own.length === 0) return settings;
	const out = { ...settings };
	for (const p of own) {
		const c = get(p.fromPalette === 'background' ? backgroundColor : foregroundColor);
		out[p.key] = ((c.r & 255) << 16) | ((c.g & 255) << 8) | (c.b & 255);
	}
	return out;
}
