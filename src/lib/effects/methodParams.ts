// Layer: effects. Helpers for effects that bundle several methods behind a
// 'tabs' switch (Region Segmentation, Binarization): each method's params
// carry a key prefix in the shared settings, so every method keeps its own
// values, and are shown only while their method is selected.

import type { EffectParam, EffectSettings } from './types';

export interface MethodSpec {
	value: number;
	label: string;
	title?: string;
	prefix: string;
}

/** Prefixes each param's key and shows it only for `method`. */
export function forMethod(method: MethodSpec, params: EffectParam[], switchKey = 'method'): EffectParam[] {
	return params.map((p) => ({
		...p,
		key: method.prefix + p.key,
		showWhen: { key: switchKey, values: [method.value] }
	}));
}

/** The settings of `method` with the prefix stripped, plus the given shared keys. */
export function methodSettings(settings: EffectSettings, method: MethodSpec, shared: string[] = []): EffectSettings {
	const own: EffectSettings = {};
	for (const key of shared) own[key] = settings[key];
	for (const [key, value] of Object.entries(settings)) {
		if (key.startsWith(method.prefix)) own[key.slice(method.prefix.length)] = value;
	}
	return own;
}
