// Layer: effects. Core types for the auto-registered effect system.
//
// User-facing convention: each effect lives in its own file underneath
// `src/lib/effects/<menu>/` and exports a single EffectDefinition as the
// DEFAULT export. The folder name becomes the menu submenu label, the file
// name becomes the effect id, and the params/settings JSON-schema the dialog
// is built from. Registering a new effect = adding a new file.

import type { Filter } from 'pixi.js';
import type { PluginDefinition } from '../plugins/definition';
import type { EditorRenderer } from '../render/EditorRenderer';

/** A single slider/parameter in the generic effect dialog. */
export interface EffectParam {
	/** An effect is "no-op" (Apply disabled) at its default value by default */
	key: string;
	label: string;
	/** Required for 'slider' / 'angle' kinds; ignored by 'color'/'checkbox'/'xy'
	 * (the latter uses minX/minY). Kept optional so those kinds stay terse. */
	min?: number;
	max?: number;
	step?: number;
	default: number;
	/** Optional CSS background painted on the slider track */
	gradient?: string;
	/** Opt-in center tick (range middle — 0 on symmetric ranges) on the
	 * slider track. Explicit per param, never automatic. */
	centerTick?: boolean;
	/**
	 * UI kind: 'slider' (default) renders a FilterSlider bound to
	 * `settings[key]`; 'color' renders a foreground/background color-picker
	 * row instead, storing the chosen color in `settings[key]` as packed
	 * 0xRRGGBB; 'checkbox' renders a checkbox storing 1/0 in `settings[key]`;
	 * 'xy' renders an XYPicker (FL Studio style pad) writing `settings[keyX]` /
	 * `settings[keyY]`; 'angle' renders an AnglePicker (dial) bound to
	 * `settings[key]`; 'select' renders a dropdown over `options`, storing the
	 * chosen option's numeric value in `settings[key]`; 'tabs' is the same over a
	 * row of tab buttons (for a mode switch at the top of the window). min/max/
	 * step are ignored for 'color', 'checkbox', 'select' and 'tabs'.
	 */
	kind?: 'slider' | 'color' | 'checkbox' | 'xy' | 'angle' | 'select' | 'tabs';
	/**
	 * (select only) The choices, in order. `value` is what lands in
	 * `settings[key]`; `label` is what the dropdown shows. Use a select for a
	 * genuine enumeration — a slider whose label has to spell out its own
	 * options ("Edge Behavior (0:Clamp, 1:Wrap, ...)") is the smell it replaces.
	 */
	options?: { value: number; label: string; title?: string }[];
	/**
	 * Show this param only while `settings[showWhen.key]` is one of
	 * `showWhen.values` — e.g. the per-method sliders under a 'tabs' method
	 * switch. Hidden params keep their values.
	 */
	showWhen?: { key: string; values: number[] };
	/** (xy only) horizontal range; defaults to -100..100 */
	minX?: number;
	maxX?: number;
	/** (xy only) vertical range; defaults to -100..100 (top = maxY) */
	minY?: number;
	maxY?: number;
	/** (xy only) default Y value (falls back to `default` if omitted) */
	defaultY?: number;
	/** (xy only) step for the Y axis (falls back to `step` if omitted) */
	stepY?: number;
	/**
	 * (xy only) Makes the pad's Y axis grow DOWNWARD (top = minY) instead of the
	 * default maths-graph convention (top = maxY). Use it whenever the pair is a
	 * position in image space — a blur centre, a focal point — so dragging the
	 * dot up moves it towards the TOP of the picture rather than away from it.
	 */
	yDown?: boolean;
	/**
	 * (color only) Starts as the current primary ('foreground') or secondary
	 * ('background') colour each time the effect is opened or added, as
	 * Paint.NET's Clouds does; `default` is only the fallback.
	 */
	fromPalette?: 'foreground' | 'background';
}

export type EffectSettings = Record<string, number>;

/** Whether `def` runs its CPU `compute` (not its shader) for `settings`. */
export function runsCompute(
	def: { compute?: unknown; usesCompute?: (s: EffectSettings) => boolean },
	settings: EffectSettings
): boolean {
	return !!def.compute && (def.usesCompute?.(settings) ?? true);
}

/** Whether `def` has to be given the layer's pixels: to compute the result, or
 * to `prepare` its shader. */
export function needsPixels(
	def: { compute?: unknown; usesCompute?: (s: EffectSettings) => boolean; prepare?: unknown },
	settings: EffectSettings
): boolean {
	return !!def.prepare || runsCompute(def, settings);
}

/** Whether `param` is shown for the current settings (see `showWhen`). */
export function paramVisible(param: EffectParam, settings: EffectSettings): boolean {
	return !param.showWhen || param.showWhen.values.includes(settings[param.showWhen.key]);
}

/** Runtime context handed to effects that need a custom apply pipeline. */
export interface EffectContext {
	renderer: EditorRenderer;
	/** The standard off-screen filter-swap apply (undoable surface swap).
	 * A returned chain is rendered pass by pass. */
	applyFilterSwap: (label: string, makeFilter: () => EffectFilterChain) => boolean;
}

/**
 * What `EffectDefinition.filter` may return: a single pass, or a chain that is
 * rendered back-to-back (ping-pong). Multi-pass effects — e.g. the separable
 * median, which needs one horizontal and one vertical pass — return an array.
 */
export type EffectFilterChain = Filter | Filter[];

/** Normalises a filter factory result into a chain (never empty-safe: an
 * empty array stays empty, callers must check). */
export function asFilterChain(f: EffectFilterChain): Filter[] {
	return Array.isArray(f) ? f : [f];
}

/**
 * Declarative effect definition. `params` fully drive both the settings
 * object and the generated dialog; `filter(settings)` must return a NEW
 * filter (or chain of filters) per call — the preview and the apply each own
 * one.
 */
export interface EffectDefinition {
	/** Menu label of the effect (e.g. "Gaussian Blur"). */
	label: string;
	/** Overrides the default menu derived from the file's folder name. */
	menu?: string;
	/** Has its own place in the app instead of the effect menus (Edit ▸ Paste
	 * Alpha), and script plugins may not run it. */
	unlisted?: boolean;
	/** Emoji shown next to the effect in the menu. */
	icon?: string;
	/** Sliders shown in the dialog, in order. */
	params: EffectParam[];
	/** Builds a NEW filter (or filter chain) for the current settings. `live`:
	 * for a live layer effect, which the current selection must not change.
	 * `prepared`: what `prepare` found, for effects that have it. */
	filter: (settings: EffectSettings, live?: boolean, prepared?: unknown) => EffectFilterChain;
	/**
	 * For a shader that first needs something counted over the whole picture
	 * (histograms): looks at the layer's pixels, and `filter` gets the result.
	 * Called again for every change of the settings, so keep what stays valid.
	 * Such an effect cannot stay live on a layer.
	 */
	prepare?: (input: CpuImage, settings: EffectSettings, signal: AbortSignal) => Promise<unknown>;
	/** True when the settings cause no visible change (disables Apply). */
	isNoop?: (settings: EffectSettings) => boolean;
	/**
	 * Optional custom dialog id (registered in DialogHost) that replaces the
	 * generated slider sheet — for adjustments whose UI is not just sliders
	 * (Curves). The dialog receives the standard `EffectDialogPayload`.
	 */
	dialog?: string;
	/** Optional custom apply pipeline; defaults to a generic filter swap. */
	apply?: (ctx: EffectContext, settings: EffectSettings) => boolean;
	/**
	 * CPU effect (graph/cluster algorithms that do not map onto a shader).
	 * Receives the active layer as STRAIGHT RGBA8 at document size and resolves
	 * to new pixels of the same size; it runs in a Web Worker and must honour
	 * `signal`. When set, `filter` is unused: the dialog previews and applies
	 * the computed pixels (still scoped to the selection like any effect).
	 */
	compute?: (input: CpuImage, settings: EffectSettings, signal: AbortSignal) => Promise<Uint8ClampedArray>;
	/**
	 * For effects with BOTH a shader `filter` and a `compute`: which one the
	 * current settings use (e.g. a method switch mixing shader and CPU
	 * methods). Omitted → `compute` whenever it exists.
	 */
	usesCompute?: (settings: EffectSettings) => boolean;
}

/** Straight-alpha RGBA8 pixels plus their size. */
export interface CpuImage {
	pixels: Uint8ClampedArray;
	width: number;
	height: number;
	/** Selection coverage 0..255 per pixel (doc size) when a selection is
	 * active; absent otherwise. Effects that need to know WHERE to work
	 * (Content-Aware Fill) read it — the app still blends through the mask. */
	mask?: Uint8Array;
}

/** An EffectDefinition resolved by the registry with derived fields filled in. */
export interface ResolvedEffect extends EffectDefinition {
	/** Stable unique id, defaults to the file name. */
	id: string;
	/** Menu submenu label, defaults to the folder name title-cased. */
	menu: string;
	/** Settings object where every param is at its default. */
	defaults: EffectSettings;
	/** Script plugins: what the effect window starts (plugins/session.ts).
	 * They work only in that window, not as live layer effects. */
	script?: PluginDefinition;
}