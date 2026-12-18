// Layer: state (Svelte adapter). Presentational UI state: active tool, colors,
// transient notices and the status bar read-out. No services imported here.

import { writable, get } from 'svelte/store';
import { clamp } from '../core/geometry';
import type { RGBA } from '../core/color';
import { BRUSH_TIPS, type BrushTip } from '../core/brushTip';
import type { MoveToolMode } from '../core/toolMode';

export const activeToolId = writable<string>('brush');

/** Which lasso the Lasso button picks: the freehand lasso or the polygon
 * lasso. Follows the Freehand / Polygon switch and survives a restart. */
export type LassoVariant = 'lasso' | 'select-poly';
export const lassoVariant = writable<LassoVariant>('lasso');
if (typeof window !== 'undefined') {
	const LASSO_KEY = 'paint.svelte.lassoVariant.v1';
	try {
		const v = localStorage.getItem(LASSO_KEY);
		if (v === 'lasso' || v === 'select-poly') lassoVariant.set(v);
	} catch {
		/* storage unavailable */
	}
	activeToolId.subscribe((id) => {
		if ((id === 'lasso' || id === 'select-poly') && get(lassoVariant) !== id) lassoVariant.set(id);
	});
	lassoVariant.subscribe((v) => {
		try {
			localStorage.setItem(LASSO_KEY, v);
		} catch {
			/* ignore */
		}
	});
}

/** Foreground/background colours with alpha (0..255). */
export const foregroundColor = writable<RGBA>({ r: 0, g: 0, b: 0, a: 255 });
export const backgroundColor = writable<RGBA>({ r: 255, g: 255, b: 255, a: 255 });

export function swapColors(): void {
	const fg = get(foregroundColor);
	const bg = get(backgroundColor);
	foregroundColor.set(bg);
	backgroundColor.set(fg);
}
export function resetColors(): void {
	foregroundColor.set({ r: 0, g: 0, b: 0, a: 255 });
	backgroundColor.set({ r: 255, g: 255, b: 255, a: 255 });
}

/** "Colour picker mode": when open, the main area shows the picker instead of
 * the canvas/panels. `target` is the colour slot being edited. */
export type ColorTarget = 'fg' | 'bg';
export const colorPicker = writable<{ target: ColorTarget } | null>(null);

/** Docked layer-effects panel: closed by default, openable via the per-layer
 * "fx" badge in the Layers panel and closable via its ✕ button. */
export const layerEffectsPanelOpen = writable<boolean>(false);

export function toggleLayerEffectsPanel(): void {
	layerEffectsPanelOpen.update((v) => !v);
}
export function closeLayerEffectsPanel(): void {
	layerEffectsPanelOpen.set(false);
}

export function openColorPicker(target: ColorTarget): void {
	colorPicker.set({ target });
}
/** Toggles the picker for `target` (clicking the active swatch closes it). */
export function toggleColorPicker(target: ColorTarget): void {
	const cur = get(colorPicker);
	if (cur && cur.target === target) colorPicker.set(null);
	else colorPicker.set({ target });
}
export function closeColorPicker(): void {
	colorPicker.set(null);
}

export const statusBar = writable<{
	zoomPct: number | null;
	imageW: number | null;
	imageH: number | null;
	cursorX: number | null;
	cursorY: number | null;
	/** Live W×H of an in-progress selection drag (null outside a drag). */
	selW: number | null;
	selH: number | null;
}>({ zoomPct: null, imageW: null, imageH: null, cursorX: null, cursorY: null, selW: null, selH: null });

export type NoticeKind = 'info' | 'error';

// --- transient notices (shown in the status bar) -------------------------

export const notice = writable<{ text: string; kind: NoticeKind } | null>(null);

let noticeTimer: ReturnType<typeof setTimeout> | null = null;

export function showNotice(text: string, kind: NoticeKind = 'info'): void {
	notice.set({ text, kind });
	if (noticeTimer) clearTimeout(noticeTimer);
	noticeTimer = setTimeout(() => notice.set(null), 4000);
}

// --- toasts (floating hint over the canvas) ----------------------------------
// For hints the user must not miss (the status bar is easy to overlook).
// Non-blocking: no buttons, click-through, gone after `ms`.

export const toast = writable<{ id: number; text: string } | null>(null);

let toastTimer: ReturnType<typeof setTimeout> | null = null;
let toastSeq = 0;

export function showToast(text: string, ms = 3500): void {
	toast.set({ id: ++toastSeq, text });
	if (toastTimer) clearTimeout(toastTimer);
	toastTimer = setTimeout(() => toast.set(null), ms);
}

// --- brush defaults (used by Slice 2 paint tools) --------------------------

export const brushSize = writable(24);
export const brushOpacity = writable(100); // percent 0..100
export const brushHardness = writable(60); // percent 0..100
export const brushSpacing = writable(15); // percent of brush size (Paint.NET style)

/** Brush tool mode: paint colour, change exposure (dodge / burn) or warp
 * (push pixels along the stroke). */
export type BrushMode = 'paint' | 'exposure' | 'warp';
export const brushMode = writable<BrushMode>('paint');
/** The paint brush's tip (round, pencil, ink …; see render/brushTips.ts). */
export const brushTip = writable<BrushTip>('round');
/** Pen pressure and finger size change the brush strokes (switchable). */
export const brushPressure = writable(false);
/** Smoothing: the stroke trails the pointer on a short string (switchable). */
export const brushSmoothing = writable(false);
/** Exposure brush: −100 (darker) … 100 (brighter). */
export const brushExposure = writable(30);
/** Warp brush: how far pixels follow the stroke, 0…100. */
export const brushWarpStrength = writable(50);
/** Warp brush: push (distort), blur, bulge or pinch. */
export const WARP_MODES = ['push', 'blur', 'bulge', 'pinch'] as const;
export type WarpModeName = (typeof WARP_MODES)[number];
export const brushWarpMode = writable<WarpModeName>('push');
/** Exposure brush: how strongly shadows / midtones / highlights are
 * affected, 0…100 each. */
export const brushExposureShadows = writable(100);
export const brushExposureMidtones = writable(100);
export const brushExposureHighlights = writable(100);
/** Exposure brush blend mode (see ToneWarpEngine's ExposureBlend). */
export const EXPOSURE_BLENDS = ['exposure', 'add', 'screen', 'softLight', 'overlay', 'colorDodge'] as const;
export type ExposureBlendName = (typeof EXPOSURE_BLENDS)[number];
export const brushExposureBlend = writable<ExposureBlendName>('exposure');

if (typeof window !== 'undefined') {
	const KEY = 'paint.svelte.brushModes.v1';
	try {
		const p = JSON.parse(localStorage.getItem(KEY) ?? 'null') as {
			mode?: BrushMode;
			exposure?: number;
			strength?: number;
			shadows?: number;
			midtones?: number;
			highlights?: number;
		} | null;
		const pct = (v: unknown) => (typeof v === 'number' ? Math.max(0, Math.min(100, Math.round(v))) : null);
		const sh = pct(p?.shadows);
		const mid = pct(p?.midtones);
		const hi = pct(p?.highlights);
		if (sh !== null) brushExposureShadows.set(sh);
		if (mid !== null) brushExposureMidtones.set(mid);
		if (hi !== null) brushExposureHighlights.set(hi);
		const wm = (p as { warpMode?: unknown } | null)?.warpMode;
		if (WARP_MODES.includes(wm as WarpModeName)) brushWarpMode.set(wm as WarpModeName);
		const blend = (p as { blend?: unknown } | null)?.blend;
		if (EXPOSURE_BLENDS.includes(blend as ExposureBlendName)) brushExposureBlend.set(blend as ExposureBlendName);
		if (p?.mode === 'paint' || p?.mode === 'exposure' || p?.mode === 'warp') brushMode.set(p.mode);
		const tip = (p as { tip?: unknown } | null)?.tip;
		if (BRUSH_TIPS.includes(tip as BrushTip)) brushTip.set(tip as BrushTip);
		const pressure = (p as { pressure?: unknown } | null)?.pressure;
		if (typeof pressure === 'boolean') brushPressure.set(pressure);
		const smoothing = (p as { smoothing?: unknown } | null)?.smoothing;
		if (typeof smoothing === 'boolean') brushSmoothing.set(smoothing);
		if (typeof p?.exposure === 'number') brushExposure.set(Math.max(-100, Math.min(100, Math.round(p.exposure))));
		if (typeof p?.strength === 'number') brushWarpStrength.set(Math.max(0, Math.min(100, Math.round(p.strength))));
	} catch {
		/* storage unavailable */
	}
	const save = () => {
		try {
			localStorage.setItem(
				KEY,
				JSON.stringify({
					mode: get(brushMode),
					tip: get(brushTip),
					pressure: get(brushPressure),
					smoothing: get(brushSmoothing),
					exposure: get(brushExposure),
					strength: get(brushWarpStrength),
					shadows: get(brushExposureShadows),
					midtones: get(brushExposureMidtones),
					highlights: get(brushExposureHighlights),
					blend: get(brushExposureBlend),
					warpMode: get(brushWarpMode)
				})
			);
		} catch {
			/* ignore */
		}
	};
	brushMode.subscribe(save);
	brushTip.subscribe(save);
	brushPressure.subscribe(save);
	brushSmoothing.subscribe(save);
	brushExposure.subscribe(save);
	brushWarpStrength.subscribe(save);
	brushExposureShadows.subscribe(save);
	brushExposureMidtones.subscribe(save);
	brushExposureHighlights.subscribe(save);
	brushExposureBlend.subscribe(save);
	brushWarpMode.subscribe(save);
}

/** Brush edge anti-aliasing: 'smooth' (soft, anti-aliased edges — hardness
 * applies) vs 'pixel' (hard, pixel-crisp edges at the full brush size). */
export const antiAliasMode = writable<'pixel' | 'smooth'>('smooth');

/** Selection tool add/subtract mode (Paint.NET): new replaces, add unions,
 * subtract removes from the current selection. The keyboard (Ctrl/Alt) and the
 * right mouse button override it per gesture. */
export type SelectionMode = 'replace' | 'add' | 'subtract';
export const selectionMode = writable<SelectionMode>('replace');

/**
 * Sub-mode of the "Move Selected Pixels" tool (todo3):
 * - 'move'    — translate the floating selection (move/moveLogic.ts)
 * - 'rotate'  — rotate / scale about the pivot (move/rotateLogic.ts, the
 *               former "transform" option renamed to Rotate)
 * - 'distort' — free 4-corner warp (move/distortLogic.ts, placeholder for now;
 *               still performs the legacy shear warp)
 * Session-only; the engine reads it through a subscription.
 */
export const moveToolMode = writable<MoveToolMode>('move');

/** Rectangle-select sizing: normal (free), fixed aspect ratio, or fixed size. */
export type SelectionRatio = 'normal' | 'fixedRatio' | 'fixedSize';
export const selectionRatio = writable<SelectionRatio>('normal');
/** Aspect ratio (width:height) used by the rectangle tool's Fixed Ratio mode. */
export const selectionFixedRatio = writable<{ width: number; height: number }>({ width: 1, height: 1 });
/** Exact size used by the rectangle tool's Fixed Size mode. */
export const selectionFixedSize = writable<{ width: number; height: number }>({ width: 800, height: 600 });

export function cycleBrushSize(delta: number): void {
	brushSize.update((v) => clamp(Math.round(v + delta), 1, 400));
}

// --- brush settings persistence (localStorage) -------------------------------
// The tool options chosen for the paint tools (size, opacity, hardness,
// spacing, anti-alias) survive a reload. Stored in one namespaced key; loaded
// synchronously at startup so the first stroke already uses the saved values.

const BRUSH_KEY = 'paint.svelte.brushSettings.v1';
const COLORS_KEY = 'paint.svelte.colorSettings.v1';

interface SavedColors {
	fg: RGBA;
	bg: RGBA;
}

interface BrushSettings {
	size: number;
	opacity: number; // 0..100
	hardness: number; // 0..100
	spacing: number; // 1..300 percent of brush size
	antiAlias: 'pixel' | 'smooth';
}

function clampInt(value: unknown, lo: number, hi: number, fallback: number): number {
	const n = typeof value === 'number' && Number.isFinite(value) ? Math.round(value) : fallback;
	return clamp(n, lo, hi);
}

function parseRgba(v: unknown, fallback: RGBA): RGBA {
	if (!v || typeof v !== 'object') return fallback;
	const p = v as Partial<RGBA>;
	return {
		r: clampInt(p.r, 0, 255, fallback.r),
		g: clampInt(p.g, 0, 255, fallback.g),
		b: clampInt(p.b, 0, 255, fallback.b),
		a: clampInt(p.a, 0, 255, fallback.a)
	};
}

function readColorSettings(): SavedColors | null {
	try {
		const raw = localStorage.getItem(COLORS_KEY);
		if (!raw) return null;
		const p = JSON.parse(raw) as Partial<SavedColors>;
		if (!p || typeof p !== 'object') return null;
		return {
			fg: parseRgba(p.fg, { r: 0, g: 0, b: 0, a: 255 }),
			bg: parseRgba(p.bg, { r: 255, g: 255, b: 255, a: 255 })
		};
	} catch {
		return null;
	}
}

function writeColorSettings(): void {
	try {
		localStorage.setItem(
			COLORS_KEY,
			JSON.stringify({
				fg: get(foregroundColor),
				bg: get(backgroundColor)
			})
		);
	} catch {
		/* storage unavailable — ignore */
	}
}

function brushDefaults(): BrushSettings {
	return {
		size: get(brushSize),
		opacity: get(brushOpacity),
		hardness: get(brushHardness),
		spacing: get(brushSpacing),
		antiAlias: get(antiAliasMode)
	};
}

function readBrushSettings(): BrushSettings | null {
	try {
		const raw = localStorage.getItem(BRUSH_KEY);
		if (!raw) return null;
		const p = JSON.parse(raw) as Partial<BrushSettings>;
		if (!p || typeof p !== 'object') return null;
		const d = brushDefaults();
		return {
			size: clampInt(p.size, 1, 400, d.size),
			opacity: clampInt(p.opacity, 0, 100, d.opacity),
			hardness: clampInt(p.hardness, 0, 100, d.hardness),
			spacing: clampInt(p.spacing, 1, 300, d.spacing),
			antiAlias: p.antiAlias === 'pixel' || p.antiAlias === 'smooth' ? p.antiAlias : d.antiAlias
		};
	} catch {
		return null;
	}
}

function writeBrushSettings(): void {
	try {
		localStorage.setItem(
			BRUSH_KEY,
			JSON.stringify({
				size: get(brushSize),
				opacity: get(brushOpacity),
				hardness: get(brushHardness),
				spacing: get(brushSpacing),
				antiAlias: get(antiAliasMode)
			})
		);
	} catch {
		/* storage unavailable — ignore */
	}
}

if (typeof window !== 'undefined') {
	const savedColors = readColorSettings();
	if (savedColors) {
		foregroundColor.set(savedColors.fg);
		backgroundColor.set(savedColors.bg);
	}
	foregroundColor.subscribe(() => writeColorSettings());
	backgroundColor.subscribe(() => writeColorSettings());

	// Restore the saved values once (before any subscription writes back), then
	// persist every later change.
	const saved = readBrushSettings();
	if (saved) {
		brushSize.set(saved.size);
		brushOpacity.set(saved.opacity);
		brushHardness.set(saved.hardness);
		brushSpacing.set(saved.spacing);
		antiAliasMode.set(saved.antiAlias);
	}
	for (const store of [brushSize, brushOpacity, brushHardness, brushSpacing, antiAliasMode]) {
		store.subscribe(() => writeBrushSettings());
	}
}
