// Layer: plugins. Reads a .paintjs package and checks everything that comes
// out of it — the manifest, and the description the plugin's own code hands
// back from the sandbox. Both are untrusted: only plain, bounded values of
// the expected type get through to menus and dialogs.

import { PLUGIN_API_VERSION, type PluginControl, type PluginEffect, type PluginManifest } from './types';
import { readZip } from './zip';

const MAX_PACKAGE = 5 * 1024 * 1024;
const MAX_SOURCE = 1024 * 1024;
const MAX_ASSET = 384 * 1024;
const MAX_SHADER = 64 * 1024;

const MIME: Record<string, string> = {
	gif: 'image/gif',
	jpeg: 'image/jpeg',
	jpg: 'image/jpeg',
	json: 'application/json',
	png: 'image/png',
	svg: 'image/svg+xml',
	txt: 'text/plain',
	webp: 'image/webp'
};

type Plain = Record<string, unknown>;

function object(value: unknown, what: string): Plain {
	if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error(`${what} must be an object.`);
	return value as Plain;
}

function text(value: unknown, what: string, max: number, fallback?: string): string {
	if (value === undefined && fallback !== undefined) return fallback;
	if (typeof value !== 'string' || value.length > max) throw new Error(`${what} must be text of at most ${max} characters.`);
	const out = value.trim();
	if (!out && fallback === undefined) throw new Error(`${what} is missing.`);
	return out;
}

function id(value: unknown, what: string): string {
	if (typeof value !== 'string' || !/^[a-z0-9][a-z0-9._-]{0,63}$/i.test(value)) throw new Error(`${what} is not a valid id.`);
	return value;
}

function checkManifest(raw: unknown): PluginManifest {
	const m = object(raw, 'plugin.json');
	if (m.apiVersion !== PLUGIN_API_VERSION) throw new Error(`This app supports plugin API version ${PLUGIN_API_VERSION}.`);
	const website = text(m.website, 'The website in plugin.json', 500, '');
	return {
		id: id(m.id, 'The plugin id'),
		name: text(m.name, 'The plugin name', 80),
		version: text(m.version, 'The plugin version', 32),
		author: text(m.author, 'The plugin author', 80, 'Unknown'),
		description: text(m.description, 'The plugin description', 500, ''),
		license: text(m.license, 'The plugin license', 120, ''),
		website: /^https:\/\//i.test(website) ? website : ''
	};
}

/** Puts packaged files into the source as data URLs (`paintDotJs.asset()`). */
function inlineAssets(source: string, files: Map<string, Uint8Array>): string {
	const out = source.replace(/paintDotJs\.asset\(\s*(["'`])([A-Za-z0-9_.-]+)\1\s*\)/g, (_all, _quote, name: string) => {
		const data = files.get(`assets/${name}`);
		if (!data) throw new Error(`The package lacks its file ${name}.`);
		if (data.length > MAX_ASSET) throw new Error(`${name} is larger than 384 KB.`);
		const mime = MIME[name.split('.').pop()!.toLowerCase()];
		if (!mime) throw new Error(`Files like ${name} are not supported in plugins.`);
		let binary = '';
		for (let i = 0; i < data.length; i += 0x8000) binary += String.fromCharCode(...data.subarray(i, i + 0x8000));
		return JSON.stringify(`data:${mime};base64,${btoa(binary)}`);
	});
	if (out.includes('paintDotJs.asset(')) throw new Error('paintDotJs.asset() needs a plain file name.');
	return out;
}

export async function readPackage(file: File): Promise<{ manifest: PluginManifest; source: string }> {
	if (file.size > MAX_PACKAGE) throw new Error('Plugin packages may not be larger than 5 MB.');
	const files = await readZip(new Uint8Array(await file.arrayBuffer()));
	const json = files.get('plugin.json');
	const js = files.get('plugin.js');
	if (!json || !js) throw new Error('The package needs plugin.json and plugin.js at its top level.');
	const decoder = new TextDecoder();
	let raw: unknown;
	try {
		raw = JSON.parse(decoder.decode(json));
	} catch {
		throw new Error('plugin.json is not valid JSON.');
	}
	const manifest = checkManifest(raw);
	if (js.length > MAX_SOURCE) throw new Error('plugin.js may not be larger than 1 MB.');
	return { manifest, source: inlineAssets(decoder.decode(js), files) };
}

const TRACKS = new Set([
	'hue',
	'hue-shift',
	'saturation',
	'saturation-adjustment',
	'lightness',
	'alpha',
	'contrast',
	'cyan-red',
	'magenta-green',
	'yellow-blue',
	'temperature',
	'tint'
]);

function checkControl(raw: unknown, effect: string): PluginControl {
	const c = object(raw, `A control of ${effect}`);
	const key = id(c.key, `A control key of ${effect}`);
	const where = `Control ${key} of ${effect}`;
	const label = text(c.label, `${where}: the label`, 80, '');
	switch (c.type) {
		case 'range': {
			const [min, max, step, defaultValue] = [c.min, c.max, c.step ?? 1, c.defaultValue].map(Number);
			if (![min, max, step, defaultValue].every(Number.isFinite) || max <= min || step <= 0 || defaultValue < min || defaultValue > max)
				throw new Error(`${where} has an invalid range.`);
			const track = typeof c.track === 'string' && TRACKS.has(c.track) ? c.track : '';
			return { type: 'range', key, label, min, max, step, defaultValue, track };
		}
		case 'checkbox':
			return { type: 'checkbox', key, label, defaultValue: !!c.defaultValue };
		case 'color': {
			const defaultValue = String(c.defaultValue ?? '#000000');
			if (!/^#[0-9a-f]{6}$/i.test(defaultValue)) throw new Error(`${where} has an invalid colour.`);
			return { type: 'color', key, label, defaultValue };
		}
		case 'text':
			return { type: 'text', key, label, defaultValue: String(c.defaultValue ?? '').slice(0, 4096) };
		case 'select': {
			if (!Array.isArray(c.choices) || !c.choices.length || c.choices.length > 64) throw new Error(`${where} has no valid choices.`);
			const choices = c.choices.map((choice: unknown) => {
				const [value, name] = Array.isArray(choice) ? choice : [object(choice, where).value, object(choice, where).label];
				return { value: String(value).slice(0, 120), label: String(name ?? value).slice(0, 120) };
			});
			const defaultValue = String(c.defaultValue);
			if (!choices.some((o) => o.value === defaultValue)) throw new Error(`${where} has an invalid default.`);
			return { type: 'select', key, label, defaultValue, choices };
		}
		default:
			throw new Error(`${where} is of an unknown kind.`);
	}
}

function checkIcon(icon: unknown): string | undefined {
	if (typeof icon !== 'string' || icon.length > 600 * 1024) return undefined;
	return /^data:image\/png;base64,[A-Za-z0-9+/]+={0,2}$/.test(icon) ? icon : undefined;
}

/** Checks what the plugin registered (as reported by the sandbox). */
export function checkDefinition(raw: unknown): { effects: PluginEffect[]; skipped: string[] } {
	const def = object(raw, 'The plugin');
	const list = Array.isArray(def.effects) ? def.effects : [];
	if (list.length > 128) throw new Error('A plugin may define at most 128 effects.');
	const effects: PluginEffect[] = [];
	const skipped: string[] = [];
	const seen = new Set<string>();
	for (const entry of list) {
		const e = object(entry, 'An effect');
		const effectId = id(e.id, 'An effect id');
		if (seen.has(effectId)) throw new Error(`Effect ${effectId} is defined twice.`);
		seen.add(effectId);
		const name = text(e.name, `The name of effect ${effectId}`, 80);
		// Built around its own window (runs page code): not available here.
		if (e.ownWindow === true) {
			skipped.push(`${name} (needs its own window)`);
			continue;
		}
		const raws = Array.isArray(e.controls) ? e.controls : [];
		if (raws.length > 32) throw new Error(`${name} has more than 32 controls.`);
		const controls = raws.map((c: unknown) => checkControl(c, name));
		if (new Set(controls.map((c) => c.key)).size !== controls.length) throw new Error(`${name} uses a control key twice.`);
		const passes = Array.isArray(e.shader) ? e.shader : [];
		if (passes.length > 8) throw new Error(`${name} has more than 8 shader passes.`);
		const shader = passes.map((s: unknown) => text(s, `The shader of ${name}`, MAX_SHADER));
		const cpu = e.cpu === true;
		if (!cpu && !shader.length) throw new Error(`${name} has neither render(), renderPixel() nor a shader.`);
		effects.push({
			id: effectId,
			name,
			menu: e.menu === 'Adjustments' ? 'Adjustments' : 'Effects',
			category: text(e.category, `The category of ${name}`, 48, 'Plugins') || 'Plugins',
			icon: checkIcon(e.icon),
			controls,
			cpu,
			shader
		});
	}
	if (Number(def.fileTypes) > 0) skipped.push('file formats');
	if (!effects.length)
		throw new Error(skipped.length ? `Nothing in this plugin works here: ${skipped.join(', ')}.` : 'This plugin contains no effects.');
	return { effects, skipped };
}
