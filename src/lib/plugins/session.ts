// Layer: plugins. A script plugin while its window is open.
//
// The script runs in a page of its own inside the window: a frame with
// `sandbox="allow-scripts"`, so it has an origin of its own and no access to
// this page, its storage (the saved images!) or the desktop app's commands.
// Its content policy blocks network requests, and app.html's `frame-src` stops
// it from leaving for another address. Everything it can do goes through the
// messages below; each is checked here, because the script is not trusted.
//
// What the script asks for (its shader, a list of effects, or pixels) is
// offered to the effect window as an ordinary effect, see `effect`.

import { getLocale } from '../i18n';
import { documentRegistry } from '../core/document/registry';
import { renderFilterChain } from '../effects/apply';
import { pixelsToSurface, readActiveLayerPixels } from '../effects/cpu/layerIo';
import { effectById, getEffectCatalog, menuName } from '../effects/registry';
import { asFilterChain, needsPixels, runsCompute, type CpuImage, type EffectParam, type EffectSettings, type ResolvedEffect } from '../effects/types';
import { getEditorRenderer } from '../render/EditorRenderer';
import { extractStraightBytes } from '../render/readback';
import { createSurfaceTexture } from '../render/surfaceTexture';
import { getSettings, saveSettings } from '../services/settingsService';
import { pluginHandles } from '../state/pluginHandles';
import type { PluginDefinition } from './definition';
import frameCss from './frame.css?raw';
import frameJs from './frame.js?raw';
import { shaderFilters, type ShaderData } from './shader';

const CSP =
	"default-src 'none'; script-src 'unsafe-inline' blob:; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; media-src data: blob:; worker-src blob:; webrtc 'block'; require-trusted-types-for 'script'; trusted-types default";

const FRAME = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${CSP}"><meta http-equiv="x-dns-prefetch-control" content="off"><style>${frameCss}</style><script>${frameJs}</${'script'}></head><body></body></html>`;

const MAX_STEPS = 50;
const MAX_HANDLES = 1024;
const MAX_SAVED = 200_000;
const MAX_DATA = 1024;

type Json = Record<string, unknown>;
type Move = { index: number; x: number; y: number; done: boolean; answered: () => void };
type Step = { effect: ResolvedEffect; settings: EffectSettings };
type Result =
	| { kind: 'none' }
	| { kind: 'shader'; data: ShaderData | null }
	| { kind: 'effects'; steps: Step[] }
	| { kind: 'pixels'; pixels: Uint8ClampedArray; width: number; height: number };

export interface SessionEvents {
	/** The result changed: preview it. */
	onUpdate: () => void;
	/** The script set one of the window's own controls. */
	onSet: (key: string, value: number) => void;
	onSize: (height: number) => void;
	onKey: (key: 'Enter' | 'Escape') => void;
	onError: (message: string) => void;
}

const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const hex = (v: number) => `#${(v & 0xffffff).toString(16).padStart(6, '0')}`;

// --- Settings <-> the values scripts see ------------------------------------
// Colours are "#rrggbb" and checkboxes true/false there; the rest are numbers.

function toValue(param: EffectParam, v: number): unknown {
	return param.kind === 'color' ? hex(v) : param.kind === 'checkbox' ? v !== 0 : v;
}

/** The setting for a script's value, or undefined when it makes no sense. */
function toSetting(param: EffectParam, v: unknown): number | undefined {
	if (param.kind === 'color') return typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? parseInt(v.slice(1), 16) : undefined;
	if (param.kind === 'checkbox') return v ? 1 : 0;
	if (!finite(v)) return undefined;
	if (param.options) return param.options.some((o) => o.value === v) ? v : undefined;
	return Math.max(param.min ?? -Infinity, Math.min(param.max ?? Infinity, v));
}

/** An `xy` param is two settings; scripts get it as two ranges. */
function split(param: EffectParam): EffectParam[] {
	if (param.kind !== 'xy') return [param];
	const { key, label, step, showWhen } = param;
	return [
		{ key: `${key}X`, label: `${label} X`, min: param.minX ?? -100, max: param.maxX ?? 100, step, default: param.default, showWhen },
		{ key: `${key}Y`, label: `${label} Y`, min: param.minY ?? -100, max: param.maxY ?? 100, step: param.stepY ?? step, default: param.defaultY ?? param.default, showWhen }
	];
}

function describe(param: EffectParam): Json {
	const { key, label, min, max, step, options, showWhen } = param;
	const type = param.kind === 'tabs' ? 'select' : !param.kind || param.kind === 'slider' || param.kind === 'xy' ? 'range' : param.kind;
	return {
		key,
		label,
		type,
		default: toValue(param, param.default),
		...(options ? { options: options.map(({ value, label: text }) => ({ value, label: text })) } : type === 'range' || type === 'angle' ? { min, max, step } : {}),
		...(showWhen && { showWhen: { key: showWhen.key, values: [...showWhen.values] } })
	};
}

/** Effects a script may run: all but those with a window or a place of their own. */
const usable = (e: ResolvedEffect | undefined): e is ResolvedEffect => !!e && !e.dialog && !e.apply && !e.script && !e.unlisted;

const valuesOf = (params: EffectParam[], settings: EffectSettings): Json =>
	Object.fromEntries(params.map((p) => [p.key, toValue(p, settings[p.key] ?? p.default)]));

// --- Running the result -----------------------------------------------------

const active = (steps: Step[]) => steps.filter(({ effect, settings }) => !effect.isNoop?.(settings));

async function runSteps(steps: Step[], input: CpuImage, signal: AbortSignal): Promise<Uint8ClampedArray> {
	const { width, height } = input;
	let { pixels } = input;
	const todo = active(steps);
	for (let i = 0; i < todo.length; ) {
		signal.throwIfAborted();
		const { effect, settings } = todo[i];
		if (runsCompute(effect, settings)) {
			pixels = await effect.compute!({ ...input, pixels }, settings, signal);
			i++;
			continue;
		}
		// Shaders that follow each other run without leaving the graphics card.
		const prepared = await effect.prepare?.({ ...input, pixels }, settings, signal);
		const filters = asFilterChain(effect.filter(settings, false, prepared));
		for (i++; i < todo.length && !needsPixels(todo[i].effect, todo[i].settings); i++)
			filters.push(...asFilterChain(todo[i].effect.filter(todo[i].settings)));
		const renderer = getEditorRenderer();
		const from = await pixelsToSurface(renderer, pixels, width, height);
		const target = createSurfaceTexture(width, height);
		renderFilterChain(renderer, renderer.surfaces.getTexture(from), target, filters);
		pixels = extractStraightBytes(renderer, target, width, height).pixels;
		target.destroy(true);
		renderer.surfaces.dispose(from);
	}
	return pixels;
}

/** `base` doing what `result()` says at the time. */
function effectOf(base: ResolvedEffect, plugin: PluginDefinition, result: () => Result): ResolvedEffect {
	return {
		...base,
		isNoop: () => {
			const r = result();
			return r.kind === 'none' || (r.kind === 'effects' && !active(r.steps).length);
		},
		filter: (settings) => {
			const r = result();
			if (r.kind === 'shader') return shaderFilters(plugin, { ...base.defaults, ...settings }, false, r.data);
			if (r.kind === 'effects') return active(r.steps).flatMap((s) => asFilterChain(s.effect.filter(s.settings)));
			return [];
		},
		usesCompute: () => {
			const r = result();
			return r.kind === 'pixels' || (r.kind === 'effects' && active(r.steps).some((s) => needsPixels(s.effect, s.settings)));
		},
		compute: async (input, _settings, signal) => {
			const r = result();
			if (r.kind === 'effects') return runSteps(r.steps, input, signal);
			if (r.kind !== 'pixels') return input.pixels;
			if (r.width !== input.width || r.height !== input.height)
				throw new Error(`the plugin returned ${r.width} × ${r.height} pixels instead of ${input.width} × ${input.height}.`);
			return r.pixels;
		}
	};
}

export class PluginSession {
	/** The plugin as it is set up right now. */
	readonly effect: ResolvedEffect;
	/** Nothing until the script asks for something. */
	private result: Result = { kind: 'none' };
	private port: MessagePort | null = null;
	private readonly params: EffectParam[];
	private timer = 0;
	/** Moves of points for the script; the first one is with it right now. */
	private moves: Move[] = [];

	constructor(
		private readonly base: ResolvedEffect,
		private readonly plugin: PluginDefinition,
		private readonly events: SessionEvents
	) {
		this.params = plugin.params;
		this.effect = effectOf(base, plugin, () => this.result);
	}

	/** The plugin frozen as it is now, for "Repeat". */
	snapshot(): ResolvedEffect {
		const result = this.result;
		return effectOf(this.base, this.plugin, () => result);
	}

	/** Starts the script in `frame` (call once, with the frame in the page). */
	start(frame: HTMLIFrameElement, settings: EffectSettings): void {
		const doc = documentRegistry.active;
		if (!doc) return;
		const bounds = doc.selection.active ? doc.selection.bounds : null;
		let saved: unknown = null;
		try {
			saved = JSON.parse(getSettings(this.storage, { json: 'null' }).json);
		} catch {
			// Unreadable: starts without.
		}
		const init = {
			width: doc.width,
			height: doc.height,
			selection: bounds && { x: bounds.x, y: bounds.y, width: bounds.width, height: bounds.height },
			values: valuesOf(this.params, settings),
			effects: (getEffectCatalog()?.effects ?? []).filter(usable).map((e) => ({ id: e.id, name: e.label, icon: e.icon ?? '', menu: menuName(e.menu), controls: e.params.flatMap(split).map(describe) })),
			saved,
			language: getLocale(),
			texts: this.plugin.texts
		};
		frame.onload = () => {
			frame.onload = null;
			const channel = new MessageChannel();
			this.port = channel.port1;
			channel.port1.onmessage = (e) => this.receive(e.data);
			// '*': a sandboxed frame has no origin that could be named.
			frame.contentWindow?.postMessage({ source: this.plugin.script, init }, '*', [channel.port2]);
		};
		frame.srcdoc = FRAME;
	}

	/** The window's own controls changed. */
	changed(settings: EffectSettings, reset = false): void {
		this.port?.postMessage({ t: reset ? 'reset' : 'values', values: valuesOf(this.params, settings) });
	}

	close(): void {
		clearTimeout(this.timer);
		this.port?.close();
		this.port = null;
		pluginHandles.set(null);
	}

	private get storage(): string {
		return `plugins.${this.plugin.id}`;
	}

	private update(result: Result): void {
		this.result = result;
		// A script may send many results in a row: show the newest.
		clearTimeout(this.timer);
		this.timer = window.setTimeout(() => this.events.onUpdate(), 8);
	}

	private receive(m: Json): void {
		try {
			this.handle(m);
		} catch (err) {
			this.events.onError(err instanceof Error ? err.message : String(err));
		}
	}

	private handle(m: Json): void {
		switch (m.t) {
			case 'shader': {
				if (!this.plugin.passes.length) throw new Error('paint.shader: the plugin has no /* shader … */ part.');
				const d = m.data as Json | undefined;
				if (!d) return this.update({ kind: 'shader', data: null });
				const { width, height, values } = d;
				if (!finite(width) || !finite(height) || width < 1 || height < 1 || width > MAX_DATA || height > MAX_DATA || !(values instanceof Float32Array) || values.length !== width * height * 4)
					throw new Error(`paint.shader: the data may be at most ${MAX_DATA} × ${MAX_DATA} cells of 4 numbers.`);
				return this.update({ kind: 'shader', data: { width, height, values } });
			}
			case 'run': {
				const steps = Array.isArray(m.steps) ? (m.steps as Json[]) : [];
				if (steps.length > MAX_STEPS) throw new Error(`paint.run: at most ${MAX_STEPS} effects are possible.`);
				return this.update({
					kind: 'effects',
					steps: steps.map(({ effect: id, values }) => {
						const effect = effectById(String(id));
						if (!usable(effect)) throw new Error(`paint.run: there is no effect "${id}".`);
						const settings = { ...effect.defaults };
						for (const p of effect.params.flatMap(split)) settings[p.key] = toSetting(p, (values as Json)?.[p.key]) ?? settings[p.key];
						return { effect, settings };
					})
				});
			}
			case 'pixels':
				if (!(m.data instanceof Uint8ClampedArray) || !finite(m.width) || !finite(m.height) || m.data.length !== m.width * m.height * 4)
					throw new Error('paint.pixels needs an ImageData.');
				return this.update({ kind: 'pixels', pixels: m.data, width: m.width, height: m.height });
			case 'none':
				return this.update({ kind: 'none' });
			case 'set': {
				const param = this.params.find((p) => p.key === m.key);
				const value = param && toSetting(param, m.value);
				if (param && value !== undefined) this.events.onSet(param.key, value);
				return;
			}
			case 'image':
				return this.sendImage(m.id, finite(m.maxSize) ? m.maxSize : 0);
			case 'handles':
				return this.showHandles(m.points, m.lines);
			case 'moved':
				this.moves.shift()?.answered();
				return this.sendMove();
			case 'save':
				if (typeof m.json !== 'string' || m.json.length > MAX_SAVED) throw new Error('paint.save: that is too much to keep.');
				return saveSettings(this.storage, { json: m.json });
			case 'size':
				return finite(m.height) ? this.events.onSize(Math.max(0, m.height)) : undefined;
			case 'key':
				return m.key === 'Enter' || m.key === 'Escape' ? this.events.onKey(m.key) : undefined;
			case 'error':
				return this.events.onError(String(m.message).slice(0, 2000));
		}
	}

	private sendImage(id: unknown, maxSize: number): void {
		const image = readActiveLayerPixels(getEditorRenderer());
		if (!image) return this.port?.postMessage({ t: 'image', id, error: 'There is no picture.' });
		let { pixels, width, height } = image;
		const scale = maxSize >= 1 ? Math.min(1, maxSize / Math.max(width, height)) : 1;
		if (scale < 1) {
			const full = document.createElement('canvas');
			full.width = width;
			full.height = height;
			full.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(pixels), width, height), 0, 0);
			const small = document.createElement('canvas');
			width = small.width = Math.max(1, Math.round(width * scale));
			height = small.height = Math.max(1, Math.round(height * scale));
			const ctx = small.getContext('2d')!;
			ctx.imageSmoothingQuality = 'high';
			ctx.drawImage(full, 0, 0, width, height);
			pixels = ctx.getImageData(0, 0, width, height).data;
		}
		const copy = new Uint8ClampedArray(pixels);
		this.port?.postMessage({ t: 'image', id, pixels: copy, width, height }, [copy.buffer]);
	}

	private showHandles(rawPoints: unknown, rawLines: unknown): void {
		const points = (Array.isArray(rawPoints) ? rawPoints : []).map((p: unknown) => {
			const [x, y] = Array.isArray(p) ? p : [];
			if (!finite(x) || !finite(y)) throw new Error('paint.handles: every point needs numbers for x and y.');
			return { x, y };
		});
		if (points.length > MAX_HANDLES) throw new Error(`paint.handles: at most ${MAX_HANDLES} points are possible.`);
		const lines = (Array.isArray(rawLines) ? rawLines : [])
			.slice(0, MAX_HANDLES * 4)
			.filter((l: unknown): l is [number, number] => Array.isArray(l) && !!points[l[0]] && !!points[l[1]]);
		pluginHandles.set(
			points.length ? { points, lines, move: (index, x, y, done) => this.move(index, x, y, done) } : null
		);
	}

	/** A mouse reports faster than a script may calculate: one move at a time
	 * goes to it, and of those waiting in a drag only the newest counts. */
	private move(index: number, x: number, y: number, done: boolean): Promise<void> {
		return new Promise((answered) => {
			const move = { index, x, y, done, answered };
			const last = this.moves.length - 1;
			const waiting = this.moves[last];
			if (last > 0 && waiting.index === index && !waiting.done) {
				waiting.answered();
				this.moves[last] = move;
			} else if (this.moves.push(move) === 1) this.sendMove();
		});
	}

	private sendMove(): void {
		if (!this.moves.length) return;
		const { index, x, y, done } = this.moves[0];
		this.port?.postMessage({ t: 'move', index, x, y, done });
	}
}
