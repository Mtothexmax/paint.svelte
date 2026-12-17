// Layer: plugins. Reads a plugin: ONE text file with a JSON header in a
// comment. In a .glsl file the shader follows. A .js file ("type": "script" in
// the header) is a script with a window of its own (see session.ts); its
// shader, if it has one, is in a second comment. The plugins in ./builtin use
// exactly the same format as the ones people install. Guide: PLUGINS.md.

import { getLocale } from '../i18n';
import type { EffectParam, EffectSettings, ResolvedEffect } from '../effects/types';
import { shaderFilters } from './shader';

export const PLUGIN_MENU = 'Plugins';
/** Effect ids of plugins start with this (built-in ones too). */
export const PLUGIN_PREFIX = 'plugin.';

const MAX_LENGTH = 200_000;
const MAX_PASSES = 8;
const MAX_CONTROLS = 32;

export interface ShaderPass {
	code: string;
	/** Line of the file the code starts on (for compiler messages). */
	line: number;
}

export interface PluginDefinition {
	id: string;
	name: string;
	icon: string;
	version: string;
	author: string;
	license: string;
	website: string;
	description: string;
	params: EffectParam[];
	/** Shader passes; a script plugin may do without. */
	passes: ShaderPass[];
	/** Script plugins: the whole file (so error messages have its lines). */
	script: string | null;
	/** Width of the window, if the plugin asks for one. */
	width: number | null;
	/** The plugin's own translations into the app's language. */
	texts: Record<string, string>;
}

type Json = Record<string, unknown>;

const isObject = (v: unknown): v is Json => !!v && typeof v === 'object' && !Array.isArray(v);

function text(from: Json, key: string, max: number, fallback?: string): string {
	const v = from[key] ?? fallback;
	if (typeof v !== 'string' || (!v.trim() && fallback === undefined)) throw new Error(`"${key}" is missing in the header.`);
	return v.trim().slice(0, max);
}

function number(from: Json, key: string, where: string, fallback?: number): number {
	const v = from[key] ?? fallback;
	if (typeof v !== 'number' || !Number.isFinite(v)) throw new Error(`${where}: "${key}" must be a number.`);
	return v;
}

function toParam(raw: unknown): EffectParam {
	if (!isObject(raw)) throw new Error('"controls" must be a list of { … } entries.');
	const key = raw.key;
	if (typeof key !== 'string' || !/^[A-Za-z][A-Za-z0-9]{0,31}$/.test(key))
		throw new Error(`A control needs a "key" of letters and digits (found ${JSON.stringify(key)}).`);
	const where = `Control "${key}"`;
	const param: EffectParam = { key, label: text(raw, 'label', 60, key), default: 0 };
	const type = raw.type ?? 'range';
	if (type === 'range' || type === 'angle') {
		param.min = number(raw, 'min', where, 0);
		param.max = number(raw, 'max', where, type === 'angle' ? 360 : 100);
		param.step = number(raw, 'step', where, 1);
		if (param.max <= param.min || param.step <= 0) throw new Error(`${where}: "max" must be above "min" and "step" above 0.`);
		param.default = Math.max(param.min, Math.min(param.max, number(raw, 'default', where, param.min)));
		param.centerTick = param.min === -param.max;
		if (type === 'angle') param.kind = 'angle';
	} else if (type === 'checkbox') {
		param.kind = 'checkbox';
		param.default = raw.default ? 1 : 0;
	} else if (type === 'color') {
		const hex = raw.default ?? '#000000';
		if (typeof hex !== 'string' || !/^#[0-9a-f]{6}$/i.test(hex)) throw new Error(`${where}: "default" must look like "#ff8800".`);
		param.kind = 'color';
		param.default = parseInt(hex.slice(1), 16);
	} else if (type === 'select') {
		const options = raw.options;
		if (!Array.isArray(options) || !options.length || options.length > 64 || options.some((o) => typeof o !== 'string'))
			throw new Error(`${where}: "options" must be a list of texts.`);
		param.kind = 'select';
		param.options = options.map((label: string, value) => ({ value, label: label.slice(0, 60) }));
		param.default = number(raw, 'default', where, 0);
		if (!param.options[param.default]) throw new Error(`${where}: "default" is the position in the list, starting at 0.`);
	} else throw new Error(`${where}: unknown type ${JSON.stringify(type)}.`);
	if (raw.showWhen !== undefined) {
		const when = raw.showWhen;
		if (!isObject(when) || typeof when.key !== 'string' || !Array.isArray(when.values))
			throw new Error(`${where}: "showWhen" needs "key" and "values".`);
		param.showWhen = { key: when.key, values: when.values.map(Number) };
	}
	return param;
}

/** The passes in `code`, which starts on line `first` of the file. */
function readPasses(code: string, first: number): ShaderPass[] {
	const passes: ShaderPass[] = [{ code: '', line: first }];
	code.split('\n').forEach((line, i) => {
		if (/^\s*#pass\b/.test(line)) passes.push({ code: '', line: first + i + 1 });
		else passes[passes.length - 1].code += `${line}\n`;
	});
	if (passes.length > MAX_PASSES) throw new Error(`At most ${MAX_PASSES} passes are possible.`);
	for (const pass of passes)
		if (!/\bvec4\s+effect\s*\(/.test(pass.code)) throw new Error(`vec4 effect(vec2 p) is missing (pass starting at line ${pass.line}).`);
	return passes;
}

/** `"translations": { "de": { "English text": "German text" } }`; what is
 * missing (or not a text) stays as it is. */
function readTexts(json: Json, locale: string): Record<string, string> {
	const all = isObject(json.translations) ? json.translations[locale] : null;
	return isObject(all) ? Object.fromEntries(Object.entries(all).filter((e): e is [string, string] => typeof e[1] === 'string')) : {};
}

/** Reads and checks a plugin file; throws an Error made for showing. */
export function parsePlugin(source: string, locale: string = getLocale()): PluginDefinition {
	if (source.length > MAX_LENGTH) throw new Error('The file is too large for a plugin.');
	const header = /^\uFEFF?\s*\/\*\s*paint-plugin\b([\s\S]*?)\*\//.exec(source);
	if (!header) throw new Error('This is not a plugin: it must start with /* paint-plugin { … } */.');
	let json: unknown;
	try {
		json = JSON.parse(header[1]);
	} catch (err) {
		throw new Error(`The header is not valid JSON: ${err instanceof Error ? err.message : err}`);
	}
	if (!isObject(json)) throw new Error('The header must be one { … } block.');
	const id = text(json, 'id', 100);
	if (!/^[a-z0-9]+([.-][a-z0-9]+)*$/.test(id)) throw new Error('"id" may only have small letters, digits, "." and "-".');
	const controls = json.controls ?? [];
	if (!Array.isArray(controls) || controls.length > MAX_CONTROLS) throw new Error(`"controls" must be a list (at most ${MAX_CONTROLS}).`);
	const texts = readTexts(json, locale);
	const own = (s: string) => (Object.hasOwn(texts, s) ? texts[s] : s);
	const params = controls.map(toParam).map((p) => ({ ...p, label: own(p.label), ...(p.options && { options: p.options.map((o) => ({ ...o, label: own(o.label) })) }) }));
	const keys = new Set(params.map((p) => p.key));
	if (keys.size !== params.length) throw new Error('Two controls have the same "key".');
	for (const p of params)
		if (p.showWhen && !keys.has(p.showWhen.key)) throw new Error(`Control "${p.key}": "showWhen" names an unknown control.`);

	const website = text(json, 'website', 300, '');
	const type = json.type ?? 'shader';
	if (type !== 'shader' && type !== 'script') throw new Error('"type" must be "shader" or "script".');
	const rest = source.slice(header[0].length);
	const first = header[0].split('\n').length;
	let passes: ShaderPass[] = [];
	if (type === 'shader') passes = readPasses(rest, first);
	else {
		const shader = /\/\*\s*shader\b([\s\S]*?)\*\//.exec(rest);
		if (shader) passes = readPasses(shader[1], first + rest.slice(0, shader.index + shader[0].indexOf(shader[1])).split('\n').length - 1);
	}
	return {
		id,
		name: own(text(json, 'name', 60)),
		icon: text(json, 'icon', 8, '🧩') || '🧩',
		version: text(json, 'version', 20, '1.0'),
		author: text(json, 'author', 100, ''),
		license: text(json, 'license', 100, ''),
		website: /^https?:\/\//i.test(website) ? website : '',
		description: own(text(json, 'description', 500, '')),
		params,
		passes,
		script: type === 'script' ? source : null,
		width: typeof json.width === 'number' ? Math.max(280, Math.min(900, json.width)) : null,
		texts
	};
}

/** The plugin as an ordinary effect: same dialog, preview, undo and commands. */
export function toEffect(plugin: PluginDefinition): ResolvedEffect {
	const defaults: EffectSettings = Object.fromEntries(plugin.params.map((p) => [p.key, p.default]));
	return {
		id: PLUGIN_PREFIX + plugin.id,
		label: plugin.name,
		menu: PLUGIN_MENU,
		icon: plugin.icon,
		params: plugin.params,
		defaults,
		filter: (settings, live) => shaderFilters(plugin, { ...defaults, ...settings }, live),
		...(plugin.script !== null && { script: plugin })
	};
}
