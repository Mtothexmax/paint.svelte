// Layer: plugins. Presents an installed plugin's effects as ordinary effects
// of the catalog: same menus, dialog, preview, undo and remembered settings.

import type { EffectParam, EffectSettings, ResolvedEffect } from '../effects/types';
import { renderInSandbox } from './sandbox';
import { shaderError, shaderFilters } from './shader';
import type { ControlValue, PluginControl, PluginEffect, PluginRecord } from './types';

const HUES = 'linear-gradient(90deg,#f00,#ff0 17%,#0f0 33%,#0ff 50%,#00f 67%,#f0f 83%,#f00)';
/** Slider backgrounds for the API's named track styles. */
const TRACKS: Record<string, string> = {
	hue: HUES,
	'hue-shift': HUES,
	saturation: 'linear-gradient(90deg,#808080,#f33)',
	'saturation-adjustment': 'linear-gradient(90deg,#808080,#f33)',
	lightness: 'linear-gradient(90deg,#000,#fff)',
	alpha: 'linear-gradient(90deg,transparent,#fff)',
	contrast: 'linear-gradient(90deg,#808080,#000 50%,#fff 50%)',
	'cyan-red': 'linear-gradient(90deg,#0ff,#f00)',
	'magenta-green': 'linear-gradient(90deg,#f0f,#0f0)',
	'yellow-blue': 'linear-gradient(90deg,#ff0,#00f)',
	temperature: 'linear-gradient(90deg,#48f,#fa3)',
	tint: 'linear-gradient(90deg,#3c5,#e4d)'
};

function toParam(c: PluginControl): EffectParam {
	const base = { key: c.key, label: c.label };
	switch (c.type) {
		case 'range':
			return {
				...base,
				min: c.min,
				max: c.max,
				step: c.step,
				default: c.defaultValue,
				gradient: TRACKS[c.track],
				centerTick: c.min === -c.max
			};
		case 'checkbox':
			return { ...base, kind: 'checkbox', default: c.defaultValue ? 1 : 0 };
		case 'color':
			return { ...base, kind: 'color', default: parseInt(c.defaultValue.slice(1), 16) };
		case 'select':
			return {
				...base,
				kind: 'select',
				default: c.choices.findIndex((o) => o.value === c.defaultValue),
				options: c.choices.map((o, value) => ({ value, label: o.label }))
			};
		case 'text':
			// The one control that is not a number (see EffectText.svelte).
			return { ...base, kind: 'text', default: c.defaultValue as unknown as number };
	}
}

/** Settings → the values the plugin gets. Saved settings may come from an
 * older version of the plugin, so each is checked against its control. */
function toValues(effect: PluginEffect, settings: EffectSettings): Record<string, ControlValue> {
	const values: Record<string, ControlValue> = {};
	for (const c of effect.controls) {
		const v: unknown = settings[c.key];
		if (c.type === 'text') values[c.key] = typeof v === 'string' ? v.slice(0, 4096) : c.defaultValue;
		else if (typeof v !== 'number' || !Number.isFinite(v)) values[c.key] = c.defaultValue;
		else if (c.type === 'range') values[c.key] = Math.max(c.min, Math.min(c.max, v));
		else if (c.type === 'checkbox') values[c.key] = v !== 0;
		else if (c.type === 'color') values[c.key] = `#${(v & 0xffffff).toString(16).padStart(6, '0')}`;
		else values[c.key] = c.choices[v]?.value ?? c.defaultValue;
	}
	return values;
}

export function toResolvedEffect(record: PluginRecord, effect: PluginEffect): ResolvedEffect {
	const pluginId = record.manifest.id;
	const params = effect.controls.map(toParam);
	const defaults: EffectSettings = Object.fromEntries(params.map((p) => [p.key, p.default]));
	// Both ways offered: the GPU runs it, unless this device rejects the shader.
	let shaderOk: boolean | null = effect.shader.length ? null : false;
	const onGpu = () => (shaderOk ??= !effect.cpu || shaderError(effect) === null);
	return {
		id: `plugin.${pluginId}.${effect.id}`,
		label: effect.name,
		menu: effect.menu === 'Adjustments' ? 'Adjustments' : effect.category === 'Root' ? 'Plugins' : effect.category,
		icon: effect.icon ?? '🧩',
		params,
		defaults,
		filter: (settings) => (onGpu() ? shaderFilters(effect, { ...defaults, ...settings }) : []),
		...(effect.cpu && {
			compute: (input, settings, signal) =>
				renderInSandbox(pluginId, record.source, { ...input, effect: effect.id, values: toValues(effect, settings) }, signal)
		}),
		...(effect.cpu && effect.shader.length > 0 && { usesCompute: () => !onGpu() }),
		plugin: record.manifest.name
	};
}
