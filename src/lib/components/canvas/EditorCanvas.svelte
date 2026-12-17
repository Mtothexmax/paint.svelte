<script lang="ts">
	// Layer: components -> hosts <canvas>, routes pointers to viewport pan/zoom and
	// to the active paint tool. No pixi symbols imported here.
	import { m } from '../../i18n';
	import { onMount } from 'svelte';
	import { get } from 'svelte/store';
	import { documentRegistry, RegistryEvents } from '../../core/document/registry';
	import type { Point, Rect } from '../../core/geometry';
	import { pointInPolygon, rectFromCorners, squareCornerFromDrag, framePointsFromLoops, framePointsFromRect, type FramePoints } from '../../core/geometry';
	import { screenToImage, imageToScreen, zoomBy, viewAfterResize } from '../../render/Viewport';
	import { getEditorRenderer, initEditorRenderer, rendererReady } from '../../render/EditorRenderer';
	// Engines are types only here: the code loads lazily (toolEngines.ts).
	import type { BrushEngine } from '../../render/BrushEngine';
	import type { CloneEngine } from '../../render/CloneEngine';
	import type { RecolorEngine } from '../../render/RecolorEngine';
	import { loadToolCode, toolCodeOrLoad } from './toolEngines';
	import { affinePoint } from '../../render/affine';
	import type { MoveEngine, TransformHandle } from '../../render/MoveEngine';
	import type { MoveSelectionEngine } from '../../render/MoveSelectionEngine';
	import { AXIS_COLORS, gizmoRadiusFor, pickRing, rotateRingsFor, type Axis3 } from '../../render/move/gizmo3d';
	import { netFromQuad } from '../../render/move/warpMesh';
	import { logTransformDebug } from '../../render/transformDebug';
	import rotateClockwiseCursor from '../../assets/rotate-clockwise.svg';
	import rotateCounterclockwiseCursor from '../../assets/rotate-counterclockwise.svg';
	import eyedropperCursor from '../../assets/eyedropper-cursor.svg';
	import { selectionOutlinePoints, ellipsePixelOutline } from '../../render/selection';
	import { openFiles } from '../../services/fileService';
	import {
		pasteBitmapAsLayer,
		decodeClipboardImageBlob,
		hasClipboardImage,
		systemClipboardHasImage
	} from '../../services/clipboardService';
	import { isDesktopApp, readClipboardImage } from '../../platform/desktopFiles';
	import {
		clearPasteCatcher,
		focusPasteCatcher,
		registerPasteCatcher
	} from './pasteCatcher';
	import { moveTransformAction, moveTransformFloating, registerPasteFloat } from '../../state/moveTransform';
	import { dialog } from '../../services/dialogService';
	import { applyCheckerTheme } from '../../services/commands';
	import { restoreSession, startSessionPersistence, type SessionPersistence } from '../../services/sessionService';
	import { applySelectionMode, selectAll } from '../../services/selectionService';
	import {
		activeToolId,
		statusBar,
		brushSize,
		foregroundColor,
		backgroundColor,
		moveToolMode,
		selectionMode,
		selectionRatio,
		showNotice,
		layerEffectsPanelOpen,
		closeLayerEffectsPanel
	} from '../../state/ui';
	import { isMobile, mobileSheet, closeMobileSheet } from '../../state/mobile';
	import { polygonAction } from '../../state/polygon';
	import { eyedropperSampleMode } from '../../state/eyedropper';
	import { commitTextDraft as persistTextDraft } from '../../services/textService';
	import type { TextContent } from '../../core/layers/Layer';
	import { cloneMode, cloneSize, cloneSource, cloneStrokeOffset } from '../../state/clone';
	import { recolorSize } from '../../state/recolor';
	import { eraserMode } from '../../state/eraser';
	import {
		textFontFamily,
		textFontSize,
		textBold,
		textItalic,
		textUnderline,
		textStrike,
		textAlign,
		textAction
	} from '../../state/text';
	import { commitShapeToLayer } from '../../render/shapes';
	import { commitLineToLayer, straightLineControls } from '../../render/lines';
	import { commitGradientToLayer, buildGradientSurface } from '../../render/gradients';
	import {
		shapeKind,
		shapeWidth,
		shapeLineStyle,
		shapeDrawStyle
	} from '../../state/shapes';
	import { lineWidth, lineStyle, lineArrowStart, lineArrowEnd, lineAction } from '../../state/lines';
	import { gradientMode, gradientRepeat, gradientAction } from '../../state/gradients';
	import { ensureSystemFontLoaded, withTimeout } from '../../services/fonts';
	import { fontsVersion, syntheticBoldStroke } from '../../render/syntheticBold';
	import { rgbaToCss, type RGBA } from '../../core/color';
	import {
		EYEDROPPER,
		PAINT_TOOLS,
		SELECT_TOOLS
	} from './tools';
	import { sampleCompositeColorAt, sampleLayerColorAt } from '../../render/eyedropper';
	import ColorProbeHud from './ColorProbeHud.svelte';
	import ShapePreview from './ShapePreview.svelte';
	import LinePreview from './LinePreview.svelte';
	import PluginHandles from './PluginHandles.svelte';
	import PixelGrid from './PixelGrid.svelte';
	import { pixelGrid } from '../../state/view';
	import { pluginHandles } from '../../state/pluginHandles';
	import { commandForEvent } from '../../services/keymap';
	import { handleKeyDown, handleKeyUp, isTextTarget, type KeyApi } from './keyboard';
	import {
		handleEndPointer,
		handleCancelPointer,
		clampSelectionPoint,
		constrainRectCorner,
		fixedRectAt,
		selectionToolKind
	} from './pointerRelease';
	import type { PointerApi } from './pointerRelease';
	import {
		handlePointerDown,
		type PointerDownApi,
		type ShapeDraftState,
		type LineDraftState,
		type GradientDraftState
	} from './pointerDown';
	/** Polygon-lasso tool (click to place vertices). */
	const isPolyTool = () => get(activeToolId) === 'select-poly';
	// debug: last tool id that was logged (avoid console spam)
	let lastLoggedTool: string | null = null;
	let lastTransformCursorDebug = '';

let host: HTMLDivElement;
let canvasEl: HTMLCanvasElement;
let pasteCatcherEl: HTMLTextAreaElement;
let ready = false;

// UI interaction state
/** Space is held: temporary pan (and the grab cursor shows right away). */
let spaceHeld = $state(false);
const onWindowBlur = () => {
	spaceHeld = false;
};
let panning = $state(false);
let panPointerId = -1;
let panStart = { x: 0, y: 0 };
let panStartView = { panX: 0, panY: 0 };

// Pointer arm state
let panArmed = $state(false);
let zoomArmed = $state(false);
let zoomRightHeld = $state(false);

// Painting state
// (see engine, painting, paintPointerId declarations below)
	let engine: BrushEngine | null = null;
	let painting = $state(false);
	let paintPointerId = -1;

	// clone-stamp state (Alt+click sets the source, strokes stamp it)
	let cloneEngine: CloneEngine | null = null;
	let cloning = $state(false);
	let clonePointerId = -1;

	// recolor state (paints foreground, preserves destination alpha)
	let recolorEngine: RecolorEngine | null = null;
	let recoloring = $state(false);
	let recolorPointerId = -1;

	// move-tool state (drag the selection content; commits on pointer-up)
	let moveEngine: MoveEngine | null = null;
	let moveArmed = $state(false);
	let moving = $state(false);
	let movePointerId = -1;
	let transformHandle: TransformHandle | null = null;
	let lastTransformClick = { handle: null as TransformHandle | null, time: 0 };
	interface TransformUiState {
		bounds: Rect;
		pivot: Point;
		offset: Point;
		scaleX: number;
		scaleY: number;
		rotation: number;
		skewX?: number;
		skewY?: number;
	}
	let transformUi = $state<TransformUiState | null>(null);
	let transformRevision = $state(0);
	let handleBounds = $state<Rect | null>(null);

	const transformPoints = $derived.by(() => {
		transformRevision;
		const screen = documentRegistry.active?.view ?? { zoom: 1, panX: 0, panY: 0 };
		const pts = frameHandlePoints();
		const t = transformUi;
		const out = pts.map((p) => ({ handle: p.handle, sx: screen.panX + p.x * screen.zoom, sy: screen.panY + p.y * screen.zoom }));
		if (t) {
			const state = {
				pivot: t.pivot,
				offset: t.offset,
				scaleX: t.scaleX,
				scaleY: t.scaleY,
				rotation: t.rotation,
				skewX: t.skewX ?? 0,
				skewY: t.skewY ?? 0
			};
			const pivot = affinePoint(state, { x: t.pivot.x, y: t.pivot.y });
			out.push({ handle: 'pivot' as TransformHandle, sx: screen.panX + pivot.x * screen.zoom, sy: screen.panY + pivot.y * screen.zoom });
		}
		return out;
	});

	/** Doc-space positions of the eight scale handles: the engine's frozen
	 * gesture frame while a drag is armed, else a refit from the committed
	 * selection geometry — the same points the ants outline shows, so
	 * draggers sit on the visible shape (rotated outlines included) instead
	 * of a detached bounding box. For plain rects this is exactly the
	 * classic bounds frame. Shared by drawing, hit-testing and cursors. */
	function frameHandlePoints(): Array<{ handle: TransformHandle; x: number; y: number }> {
		const t = moveEngine?.transformState ?? transformUi;
		if (!t) return [];
		const state = {
			pivot: t.pivot,
			offset: t.offset,
			scaleX: t.scaleX,
			scaleY: t.scaleY,
			rotation: t.rotation,
			skewX: (t as { skewX?: number }).skewX ?? 0,
			skewY: (t as { skewY?: number }).skewY ?? 0
		};
		let frame: FramePoints | null = moveEngine?.dragFrame ?? null;
		if (!frame) {
			const doc = documentRegistry.active;
			if (doc && ready) {
				const loops = getEditorRenderer().committedShapeLoops(doc);
				if (loops?.length) frame = framePointsFromLoops(loops);
			}
		}
		const f = frame ?? framePointsFromRect(t.bounds);
		const at = (p: Point): Point => affinePoint(state, p);
		const put = (handle: TransformHandle, p: Point) => ({ handle, ...at(p) });
		return [put('nw', f.nw), put('n', f.n), put('ne', f.ne), put('e', f.e), put('se', f.se), put('s', f.s), put('sw', f.sw), put('w', f.w)];
	}

	function syncTransformUi(): void {
		transformRevision++;
		// Published before the early returns below: the options strip needs to
		// know about a floating transform even when no selection bounds exist.
		moveTransformFloating.set(!!moveEngine?.floating);
		const doc = documentRegistry.active;
		// No selection (Escape, Deselect) → no grips. The selection keeps its
		// last geometry after a deselect, so it must not be read below.
		if (doc && !doc.selection.active && !moveEngine?.floating) {
			transformUi = null;
			handleBounds = null;
			return;
		}
		const selectionBounds =
			(ready ? getEditorRenderer().getActiveSelectionBounds() : null) ??
			doc?.selection.bounds ??
			doc?.selection.rect ??
			(doc?.selection.points?.length
				? (() => {
						const xs = doc.selection.points.map((p) => p.x);
						const ys = doc.selection.points.map((p) => p.y);
						return {
							x: Math.min(...xs),
							y: Math.min(...ys),
							width: Math.max(...xs) - Math.min(...xs),
							height: Math.max(...ys) - Math.min(...ys)
						};
					})()
				: null) ??
			(doc?.selection.outlineLoops?.length
				? (() => {
						const points = doc.selection.outlineLoops.flat();
						const xs = points.map((p) => p.x);
						const ys = points.map((p) => p.y);
						return {
							x: Math.min(...xs),
							y: Math.min(...ys),
							width: Math.max(...xs) - Math.min(...xs),
							height: Math.max(...ys) - Math.min(...ys)
						};
					})()
				: null);
		if (!doc || !selectionBounds) {
			transformUi = null;
			handleBounds = null;
			return;
		}
		handleBounds = { ...selectionBounds };

		const state = get(activeToolId) === 'move-selection'
			? moveSelEngine?.transformState
			: moveEngine?.transformState;
		if (state) {
			transformUi = {
				bounds: state.bounds,
				pivot: state.pivot,
				offset: state.offset,
				scaleX: state.scaleX,
				scaleY: state.scaleY,
				rotation: state.rotation,
				skewX: (state as { skewX?: number }).skewX ?? 0,
				skewY: (state as { skewY?: number }).skewY ?? 0
			};
		} else {
			const bounds = { ...selectionBounds };
			transformUi = {
				bounds,
				pivot: { x: bounds.x + bounds.width / 2, y: bounds.y + bounds.height / 2 },
				offset: { x: 0, y: 0 },
				scaleX: 1,
				scaleY: 1,
				rotation: 0,
				skewX: 0,
				skewY: 0
			};
		}
		if (get(activeToolId) === 'move-selection' && moveSelEngine?.dragging) {
			moveSelEngine.refreshPreview();
		}
	}

	function visibleTransformPoints(): Array<{ handle: TransformHandle; sx: number; sy: number }> {
		transformRevision;
		const doc = documentRegistry.active;
		if (get(activeToolId) !== 'move-pixels' && get(activeToolId) !== 'move-selection') return [];
		if (!doc || (!transformUi && !handleBounds)) return [];
		// Rotate sub-mode: the affine grips are replaced by the flat rotation
		// handles (drawn as SVG below). Distort sub-mode: only the four corners.
		if (get(activeToolId) === 'move-pixels') {
			const mode = get(moveToolMode);
			if (mode === 'rotate') return [];
			if (mode === 'distort') return distortCornerPoints();
			if (mode === 'warp') return warpNetHandlePoints();
		}
		if (transformUi) {
			return transformPoints;
		}
		const bounds = handleBounds;
		if (!bounds) return [];
		const zoom = doc.view.zoom;
		const points: Array<[TransformHandle, number, number]> = [
			['nw', bounds.x, bounds.y], ['n', bounds.x + bounds.width / 2, bounds.y],
			['ne', bounds.x + bounds.width, bounds.y], ['e', bounds.x + bounds.width, bounds.y + bounds.height / 2],
			['se', bounds.x + bounds.width, bounds.y + bounds.height], ['s', bounds.x + bounds.width / 2, bounds.y + bounds.height],
			['sw', bounds.x, bounds.y + bounds.height], ['w', bounds.x, bounds.y + bounds.height / 2],
			['pivot', bounds.x + bounds.width / 2, bounds.y + bounds.height / 2]
		];
		return points.map(([handle, x, y]) => ({ handle, sx: doc.view.panX + x * zoom, sy: doc.view.panY + y * zoom }));
	}

	/** Move Selected Pixels in Rotate / Distort / Warp with nothing selected:
	 * select everything, so the handles appear right away and the whole layer
	 * turns (a press already lifted the whole layer, but without a selection
	 * there were no handles to press). */
	function selectAllForHandleMode(): void {
		if (get(activeToolId) !== 'move-pixels' || get(moveToolMode) === 'move') return;
		const doc = documentRegistry.active;
		if (!doc || doc.selection.active || moveEngine?.floating) return;
		selectAll();
	}

	// --- Rotate sub-mode: flat rotation handles (SVG overlay) --------
	/** The handles the overlay draws AND the handle hit test uses.
	 *
	 * The engine only exists (and only reports rings) once the pixels have been
	 * lifted, so before the first click we build them from the selection bounds
	 * instead — otherwise the gizmo stayed invisible until you had already
	 * clicked, and the rotate mode looked like it had no handles at all. Same
	 * fallback the Distort sub-mode's corners use. */
	function activeRotateRings(): Array<{ axis: Axis3; points: Point[] }> {
		transformRevision;
		const engineRings = moveEngine?.rotateRings ?? [];
		if (engineRings.length) return engineRings;
		const b = handleBounds;
		if (!b) return [];
		return rotateRingsFor(
			{ x: b.x + b.width / 2, y: b.y + b.height / 2 },
			gizmoRadiusFor(b)
		);
	}

	const rotateRingPaths = $derived.by(() => {
		transformRevision;
		if (get(activeToolId) !== 'move-pixels' || get(moveToolMode) !== 'rotate') return [];
		const view = documentRegistry.active?.view ?? { zoom: 1, panX: 0, panY: 0 };
		return activeRotateRings().map((ring) => {
			const d = ring.points
				.map((p, i) => {
					const s = imageToScreen(view, p.x, p.y);
					return `${i === 0 ? 'M' : 'L'}${s.x.toFixed(1)},${s.y.toFixed(1)}`;
				})
				.join(' ');
			return { axis: ring.axis, d: `${d} Z` };
		});
	});

	function ringHandleAt(img: Point): TransformHandle | null {
		if (get(activeToolId) !== 'move-pixels' || get(moveToolMode) !== 'rotate') return null;
		const rings = activeRotateRings();
		const doc = documentRegistry.active;
		if (!rings.length || !doc) return null;
		const threshold = 10 / Math.max(doc.view.zoom, 0.01);
		const hit = pickRing(rings, img, threshold);
		if (!hit) return null;
		return hit.axis === 'x' ? 'ringX' : hit.axis === 'y' ? 'ringY' : 'ringZ';
	}

	// --- Distort sub-mode: four independently draggable corners ------------
	/** The quad the draggers sit on: the live warp while a session floats,
	 * otherwise the SELECTION bounds. Without the fallback the four corners
	 * only appeared after the first click lifted the pixels. */
	function distortQuadPoints(): [Point, Point, Point, Point] | null {
		transformRevision;
		const corners = moveEngine?.warpCorners;
		if (corners) return corners;
		const b = handleBounds;
		if (!b) return null;
		return [
			{ x: b.x, y: b.y },
			{ x: b.x + b.width, y: b.y },
			{ x: b.x + b.width, y: b.y + b.height },
			{ x: b.x, y: b.y + b.height }
		];
	}

	/** Warp sub-mode: the 16 control points (image space). Before the pixels
	 * are lifted they sit as a flat grid over the selection bounds. */
	function warpNetPoints(): Point[] | null {
		transformRevision;
		const net = moveEngine?.netPoints;
		if (net) return net;
		const b = handleBounds;
		if (!b) return null;
		return netFromQuad([
			{ x: b.x, y: b.y },
			{ x: b.x + b.width, y: b.y },
			{ x: b.x + b.width, y: b.y + b.height },
			{ x: b.x, y: b.y + b.height }
		]);
	}

	function warpNetHandlePoints(): Array<{ handle: TransformHandle; sx: number; sy: number }> {
		const net = warpNetPoints();
		const doc = documentRegistry.active;
		if (!net || !doc) return [];
		return net.map((p, i) => {
			const s = imageToScreen(doc.view, p.x, p.y);
			return { handle: `net${i}` as TransformHandle, sx: s.x, sy: s.y };
		});
	}

	/** Warp sub-mode: the control net drawn as a 4×4 grid (screen px). */
	const warpNetLines = $derived.by(() => {
		transformRevision;
		if (get(activeToolId) !== 'move-pixels' || get(moveToolMode) !== 'warp') return '';
		const net = warpNetPoints();
		const doc = documentRegistry.active;
		if (!net || !doc) return '';
		const s = net.map((p) => imageToScreen(doc.view, p.x, p.y));
		const parts: string[] = [];
		for (let r = 0; r < 4; r++)
			parts.push(s.slice(r * 4, r * 4 + 4).map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' '));
		for (let c = 0; c < 4; c++)
			parts.push([0, 1, 2, 3].map((r, i) => `${i ? 'L' : 'M'}${s[r * 4 + c].x.toFixed(1)},${s[r * 4 + c].y.toFixed(1)}`).join(' '));
		return parts.join(' ');
	});

	function distortCornerPoints(): Array<{ handle: TransformHandle; sx: number; sy: number }> {
		const corners = distortQuadPoints();
		const doc = documentRegistry.active;
		if (!corners || !doc) return [];
		const view = doc.view;
		const order: Array<[TransformHandle, number]> = [
			['nw', 0],
			['ne', 1],
			['se', 2],
			['sw', 3]
		];
		return order.map(([handle, index]) => {
			const s = imageToScreen(view, corners[index].x, corners[index].y);
			return { handle, sx: s.x, sy: s.y };
		});
	}

	// move-selection-tool state (drag the SELECTION border, not the pixels)
	let moveSelEngine: MoveSelectionEngine | null = null;
	let moveSelArmed = $state(false);
	let movingSelection = $state(false);
	let moveSelPointerId = -1;

	// eyedropper state: armed flag + the live hover readout
	let eyedropperArmed = $state(false);

	// selection-tool state (rect / ellipse / lasso drags)
	let selectionArmed = $state(false);
	let selecting = $state(false);
	let selectPointerId = -1;
	let selDownClient = { x: 0, y: 0 }; // screen px (click vs drag threshold)
	let dragMode: 'replace' | 'add' | 'subtract' = 'replace'; // mode for the current drag
	let selStart: Point | null = null; // image px
	let lassoPts: Point[] = [];
	/** Last raw (unconstrained) selection pointer, so pressing/releasing
	 * Shift mid-drag re-constrains without waiting for the next mouse move. */
	let selLastRaw: Point | null = null;

	// polygon-lasso state (click to place vertices)
	let polyPts: Point[] = [];
	let polyBuilding = false;
	let polyLastClick: { pt: Point; time: number } | null = null;
	/** The polygon is being placed with a finger: bigger vertex dots and a
	 * bigger hit area for the "tap the first point to close" target. */
	let polyTouch = false;
	/** Selection mode captured from the FIRST click of the polygon being built
	 * (ctrl/shift = add, alt / right button = subtract, else options strip). */
	let polyMode: 'replace' | 'add' | 'subtract' = 'replace';
	/** Last pointer position (client px) while polygon-building, for the
	 * edge auto-pan below. Cleared when the pointer leaves the host. */
	let polyLastClient: { x: number; y: number } | null = null;
	/** Interval handle for the polygon edge auto-pan (null when inactive). */
	let polyEdgeTimer: number | null = null;

	// Paint.NET-style brush preview: an outline circle of the brush size (scaled
	// with the current zoom) follows the pointer. While it is shown the OS
	// pointer is hidden — also while painting, exactly like Paint.NET.
	let pointerX = $state(-1000);
	let pointerY = $state(-1000);
	let pointerInside = $state(false);
	let paintArmed = $state(false);
	let cloneArmed = $state(false);
	let recolorArmed = $state(false);
	let ringR = $state(0);

	const isPencil = () => get(activeToolId) === 'pencil' && !!documentRegistry.active;
	const showRing = $derived(
		!$pluginHandles && (paintArmed || cloneArmed || recolorArmed) && !panning && !isPencil() && (pointerInside || painting || cloning || recoloring)
	);

	// Clone / healing source marker: a ring + crosshair where the pixels are
	// copied from — at the Alt+click anchor between strokes, travelling with
	// the brush (at the stroke's offset) while painting.
	const sourceMarker = $derived.by(() => {
		if (!cloneArmed || $cloneMode === 'spot' || panning) return null;
		const src = $cloneSource;
		const doc = documentRegistry.active;
		if (!src || !doc || src.docId !== doc.id) return null;
		if (!pointerInside && !cloning) return null;
		void ringR; // re-evaluate on zoom (refreshRing)
		const off = $cloneStrokeOffset;
		if (cloning && off) {
			return { x: pointerX - off.x * doc.view.zoom, y: pointerY - off.y * doc.view.zoom, r: Math.max(ringR, 6) };
		}
		const p = imageToScreen(doc.view, src.x, src.y);
		return { x: p.x, y: p.y, r: Math.max(ringR, 6) };
	});

	// text-tool draft: click places an anchor, the overlay textarea edits.
	// Clicking a text layer's box reopens it for editing (style controls
	// sync); anywhere else starts a fresh draft. Commit renders into a text
	// layer that stays editable.
	let textDraft = $state<{
		imgX: number;
		imgY: number;
		sx: number;
		sy: number;
		zoom: number;
		layerId: string | null;
		/** Layer that was active when the draft opened. Selecting a different
		 * layer while the draft is open commits it (see the registry listener). */
		ownerLayerId: string | null;
	} | null>(null);
	let textValue = $state('');
	let textAreaEl: HTMLTextAreaElement | undefined = $state();

	// The canvas frames the active text layer — only while the TEXT TOOL is
	// selected, and hidden while the editor overlay sits on top of it.
	$effect(() => {
		const hide = !!textDraft || $activeToolId !== 'text';
		// The renderer may not exist yet on first run — apply once it does.
		void rendererReady.then((r) => r.setTextBoxSuppressed(hide));
	});

	/** Syncs the text style controls (and fg colour) from stored content. */
	function applyTextStyle(t: TextContent): void {
		textFontFamily.set(t.family || 'Arial');
		textFontSize.set(Math.max(8, Math.min(200, Math.round(t.size) || 24)));
		textBold.set(t.bold);
		textItalic.set(t.italic);
		textUnderline.set(t.underline);
		textStrike.set(t.strike);
		textAlign.set(t.align);
		foregroundColor.set({ ...t.color });
	}

	function openTextDraft(e: PointerEvent): void {
		const doc = documentRegistry.active;
		if (!doc) return;
		if (textDraft) void commitTextDraft();
		const sp = screenPoint(e);
		const img = imageFromScreen(sp);
		// Edit the active text layer when the click lands inside its text
		// box, otherwise start a fresh draft (new text layer on commit).
		let layerId: string | null = null;
		let ax = Math.round(img.x);
		let ay = Math.round(img.y);
		const active = doc.activeLayer;
		const t = active?.kind === 'text' ? active.text : undefined;
		if (active && t) {
			const tol = 8 / Math.max(doc.view.zoom, 0.01);
			if (img.x >= t.x - tol && img.y >= t.y - tol && img.x <= t.x + t.width + tol && img.y <= t.y + t.height + tol) {
				layerId = active.id;
				applyTextStyle(t);
				textValue = t.text;
				ax = t.x;
				ay = t.y;
			}
		}
		if (!layerId) textValue = '';
		const snapped = imageToScreen(doc.view, ax, ay);
		textDraft = {
			imgX: ax,
			imgY: ay,
			sx: snapped.x,
			sy: snapped.y,
			zoom: doc.view.zoom,
			layerId,
			ownerLayerId: doc.activeLayerId ?? null
		};
		// focus after the overlay mounts
		requestAnimationFrame(() => textAreaEl?.focus());
	}

	// Activate the family in the background so the overlay renders in it, also
	// when the family or B / I changes while typing.
	$effect(() => {
		if (textDraft) void ensureSystemFontLoaded($textFontFamily, { bold: $textBold, italic: $textItalic });
	});
	/** Outline that makes Bold visible in fonts without a bolder face. */
	const textBoldStroke = $derived.by(() => {
		void $fontsVersion;
		return syntheticBoldStroke($textFontFamily, $textFontSize, $textBold, $textItalic);
	});

	/** Texts being committed right now. The commit awaits font loading (up to
	 * several seconds for a font that is not active yet); without this the
	 * typed text vanished the moment the editor closed and only reappeared
	 * once the layer was rendered — or looked lost when the user had already
	 * clicked on to start the next text. Shown read-only at the same spot. */
	let pendingTexts = $state<{ id: number; text: string; style: string }[]>([]);
	let pendingTextSeq = 0;
	/** > 0 while a text commit is writing its layer (see persistCommittedText). */
	let committingText = 0;

	/** `activate` false keeps the active layer as it is (used when the user
	 * selected another layer while the draft was open). */
	async function commitTextDraft(activate = true): Promise<void> {
		const draft = textDraft;
		// Capture synchronously — the commit awaits font loading, during which
		// a new draft may already reset these.
		const text = textValue;
		const layerId = draft?.layerId ?? null;
		const ghostStyle = textAreaEl?.getAttribute('style') ?? '';
		textDraft = null;
		textValue = '';
		if (!draft) return;
		if (!text.trim()) return;
		const pendingId = ++pendingTextSeq;
		pendingTexts = [...pendingTexts, { id: pendingId, text, style: ghostStyle }];
		try {
			await persistCommittedText(draft, text, layerId, activate);
		} finally {
			pendingTexts = pendingTexts.filter((p) => p.id !== pendingId);
		}
	}

	async function persistCommittedText(
		draft: { imgX: number; imgY: number },
		text: string,
		layerId: string | null,
		activate: boolean
	): Promise<void> {
		const family = get(textFontFamily);
		const size = get(textFontSize);
		const bold = get(textBold);
		const italic = get(textItalic);
		try {
			// Wait (bounded) for the real font — otherwise canvas falls back.
			await withTimeout(ensureSystemFontLoaded(family, { bold, italic }), 5000, false);
			try {
				await withTimeout(
					document.fonts.load(`${italic ? 'italic ' : ''}${bold ? 'bold ' : ''}${size}px "${family}"`, text),
					3000,
					[]
				);
			} catch {
				/* fall back to whatever is available */
			}
			// The commit itself may activate its new layer; that is not the user
			// picking another layer, so the listener must not close a draft that
			// was opened meanwhile — it adopts the new active layer instead.
			committingText++;
			let ok = false;
			try {
				ok = persistTextDraft(
				{
					x: draft.imgX,
					y: draft.imgY,
					text,
					family,
					size,
					bold,
					italic,
					underline: get(textUnderline),
					strike: get(textStrike),
					align: get(textAlign),
					color: get(foregroundColor)
				},
				layerId,
				activate
			);
			} finally {
				committingText--;
			}
			if (textDraft) textDraft.ownerLayerId = documentRegistry.active?.activeLayerId ?? null;
			if (!ok) showNotice(m.could_not_commit_text(), 'error');
		} catch (err) {
			console.error('[text] commit failed', err);
			showNotice(m.could_not_commit_text(), 'error');
		}
	}

	function cancelTextDraft(): void {
		textDraft = null;
		textValue = '';
	}

	// shapes-tool draft (Paint.NET nub): drag defines the bounding box, the
	// overlay previews, release rasterises into the active layer (no live
	// object). Right-button drag swaps the outline/fill colours.
	let shapeDraft = $state<{
		startX: number;
		startY: number;
		curX: number;
		curY: number;
		swap: boolean;
	} | null>(null);
	let shapePointerId = -1;
	/** Last raw (unconstrained) shape pointer, so pressing/releasing Shift
	 * mid-drag re-constrains without waiting for the next mouse move. */
	let shapeLastRaw: Point | null = null;

	/** Applies the Shift-square constraint (or clears it) to the live draft. */
	function applyShapeSquare(square: boolean): void {
		if (!shapeDraft || !shapeLastRaw) return;
		const start = { x: shapeDraft.startX, y: shapeDraft.startY };
		const cur = square ? squareCornerFromDrag(start, shapeLastRaw) : shapeLastRaw;
		shapeDraft.curX = cur.x;
		shapeDraft.curY = cur.y;
	}

	function cancelShapeDraft(): void {
		shapeDraft = null;
		shapePointerId = -1;
		shapeLastRaw = null;
	}

	// line/curve-tool draft: the first drag draws straight (controls follow
	// at 1/3 and 2/3); after release 4 draggable nubs bend the cubic Bézier.
	// A click elsewhere commits the open line first. Right button swaps colour
	// (single fg colour for lines — swap is a no-op kept for symmetry).
	let lineDraft = $state<{
		p0: Point;
		p1: Point;
		p2: Point;
		p3: Point;
		swap: boolean;
		drawing: boolean;
	} | null>(null);
	let linePointerId = -1;
	/** Nub index currently dragged via the forgiving canvas grab (or div). */
	let lineNubDrag: 0 | 1 | 2 | 3 | null = null;

	function cancelLineDraft(): void {
		lineDraft = null;
		linePointerId = -1;
		lineNubDrag = null;
	}

	function finishLineDraft(): void {
		const draft = lineDraft;
		lineDraft = null;
		linePointerId = -1;
		lineNubDrag = null;
		if (!draft) return;
		const doc = documentRegistry.active;
		if (!doc) return;
		const fg = get(foregroundColor);
		const bg = get(backgroundColor);
		const startArrow = get(lineArrowStart);
		const endArrow = get(lineArrowEnd);
		const ok = commitLineToLayer(getEditorRenderer(), doc, {
			p0: draft.p0,
			p1: draft.p1,
			p2: draft.p2,
			p3: draft.p3,
			lineWidth: get(lineWidth),
			lineStyle: get(lineStyle),
			arrow: startArrow ? (endArrow ? 'both' : 'start') : endArrow ? 'end' : 'none',
			color: draft.swap ? bg : fg
		});
		if (!ok) showNotice(m.could_not_draw_line(), 'error');
	}

	/** Drags one of the 4 spline nubs (same capture pattern as the text nub). */
	function onLineNubDown(e: PointerEvent, i: 0 | 1 | 2 | 3): void {
		if (!lineDraft) return;
		e.preventDefault();
		e.stopPropagation();
		const nub = e.currentTarget as HTMLElement;
		capturePointer(e, nub);
		// The host pointer handlers perform the move (same as a near-canvas
		// grab) — no element listeners, so nothing can leak.
		lineNubDrag = i;
		linePointerId = e.pointerId;
		console.info('[line]', `grab nub ${i}`);
	}

	function finishShapeDraft(): void {
		const draft = shapeDraft;
		shapeDraft = null;
		shapePointerId = -1;
		shapeLastRaw = null;
		if (!draft) return;
		const doc = documentRegistry.active;
		if (!doc) return;
		const r = rectFromCorners({ x: draft.startX, y: draft.startY }, { x: draft.curX, y: draft.curY });
		if (r.width < 2 || r.height < 2) return; // click without drag paints nothing
		const fg = get(foregroundColor);
		const bg = get(backgroundColor);
		const ok = commitShapeToLayer(getEditorRenderer(), doc, {
			x: r.x,
			y: r.y,
			width: r.width,
			height: r.height,
			kind: get(shapeKind),
			lineWidth: get(shapeWidth),
			lineStyle: get(shapeLineStyle),
			drawStyle: get(shapeDrawStyle),
			outline: draft.swap ? bg : fg,
			fill: draft.swap ? fg : bg
		});
		if (!ok) showNotice(m.could_not_draw_shape(), 'error');
	}

	/** Drags the uncommitted text draft by its nub (Paint.NET behaviour). */
	function onTextNubDown(e: PointerEvent): void {
		if (!textDraft) return;
		e.preventDefault();
		e.stopPropagation();
		const nub = e.currentTarget as HTMLElement;
		capturePointer(e, nub);
		const move = (ev: PointerEvent) => {
			if (!textDraft) return;
			const rect = host.getBoundingClientRect();
			const doc = documentRegistry.active;
			// Same 1px snap as on placement: free dragging, pixel-exact land.
			const imgX = doc ? Math.round((ev.clientX - rect.left - doc.view.panX) / doc.view.zoom) : textDraft.imgX;
			const imgY = doc ? Math.round((ev.clientY - rect.top - doc.view.panY) / doc.view.zoom) : textDraft.imgY;
			textDraft.imgX = imgX;
			textDraft.imgY = imgY;
			if (doc) {
				const snapped = imageToScreen(doc.view, imgX, imgY);
				textDraft.sx = snapped.x;
				textDraft.sy = snapped.y;
			}
		};
		const up = () => {
			nub.removeEventListener('pointermove', move as EventListener);
			nub.removeEventListener('pointerup', up);
			nub.removeEventListener('pointercancel', up);
			// refocus so typing can continue right away
			requestAnimationFrame(() => textAreaEl?.focus());
		};
		nub.addEventListener('pointermove', move as EventListener);
		nub.addEventListener('pointerup', up);
		nub.addEventListener('pointercancel', up);
	}

	// gradient-fill draft: the first drag draws the gradient line; after
	// release only the 2 end nubs stay (the line itself is not drawn).
	// A click elsewhere commits the open gradient first. Right-button drag
	// swaps foreground/background.
	let gradientDraft = $state<{
		x0: number;
		y0: number;
		x1: number;
		y1: number;
		swap: boolean;
		drawing: boolean;
	} | null>(null);
	let gradientPointerId = -1;
	/** End index currently dragged via the forgiving canvas grab (or div). */
	let gradientNubDrag: 0 | 1 | null = null;

	function cancelGradientDraft(): void {
		clearGradientPreview();
		gradientDraft = null;
		gradientPointerId = -1;
		gradientNubDrag = null;
	}

	// Live gradient preview (Paint.NET shows the gradient while editing):
	// rebuilt rAF-throttled into a preview surface instead of the layer.
	let gradientPreviewId: string | null = $state(null);
	let gradientPreviewQueued = false;

	function clearGradientPreview(): void {
		gradientPreviewQueued = false;
		if (!gradientPreviewId) return;
		const id = gradientPreviewId;
		gradientPreviewId = null;
		if (!ready) return;
		try {
			const renderer = getEditorRenderer();
			// Detach first: the overlay must never reference a freed surface.
			renderer.setActiveFloating(null);
			if (renderer.surfaces.has(id)) renderer.surfaces.dispose(id);
		} catch {
			/* ignore */
		}
	}

	function queueGradientPreview(): void {
		if (!gradientDraft || !ready || !documentRegistry.active) return;
		if (gradientPreviewQueued) return;
		gradientPreviewQueued = true;
		const docId = documentRegistry.active.id;
		requestAnimationFrame(() => {
			gradientPreviewQueued = false;
			// The document may have closed/switched while queued — never
			// render a preview onto a stale scene.
			if (documentRegistry.active?.id !== docId) {
				clearGradientPreview();
				return;
			}
			renderGradientPreview();
		});
	}

	function renderGradientPreview(): void {
		const draft = gradientDraft;
		const doc = documentRegistry.active;
		if (!draft || !doc || !ready) {
			clearGradientPreview();
			return;
		}
		try {
			const renderer = getEditorRenderer();
			const fg = get(foregroundColor);
			const bg = get(backgroundColor);
			const layer = doc.activeLayer;
			if (!layer || !renderer.surfaces.has(layer.surfaceId)) {
				clearGradientPreview();
				return;
			}
			const id = buildGradientSurface(renderer, doc, layer.surfaceId, {
				x0: draft.x0,
				y0: draft.y0,
				x1: draft.x1,
				y1: draft.y1,
				mode: get(gradientMode),
				repeat: get(gradientRepeat),
				from: draft.swap ? bg : fg,
				to: draft.swap ? fg : bg
			});
			const old = gradientPreviewId;
			gradientPreviewId = id;
			// Dedicated overlay sprite (above layers, below ants) — the layer
			// sprites are never touched, so a freed preview can never dangle.
			if (id) renderer.setActiveFloating(renderer.surfaces.getTexture(id), 0, 0);
			else renderer.setActiveFloating(null);
			if (old && renderer.surfaces.has(old)) renderer.surfaces.dispose(old);
		} catch {
			clearGradientPreview();
		}
	}

	// Live-update the preview when gradient inputs change mid-edit.
	// NOTE: plain get() does NOT subscribe (one-shot read) — the real
	// subscriptions live in attach() below.

	function finishGradientDraft(): void {
		const draft = gradientDraft;
		gradientDraft = null;
		gradientPointerId = -1;
		gradientNubDrag = null;
		clearGradientPreview();
		if (!draft) return;
		const doc = documentRegistry.active;
		if (!doc) return;
		const fg = get(foregroundColor);
		const bg = get(backgroundColor);
		if (Math.round(fg.a) <= 0 && Math.round(bg.a) <= 0) {
			showNotice(m.gradient_colours_are_fully_transparent(), 'error');
			return;
		}
		try {
			console.info(
				'[gradient]',
				`line=(${Math.round(draft.x0)},${Math.round(draft.y0)})→(${Math.round(draft.x1)},${Math.round(draft.y1)})`,
				`mode=${get(gradientMode)} repeat=${get(gradientRepeat)} swap=${draft.swap}`,
				`from=(${fg.r},${fg.g},${fg.b},${fg.a}) to=(${bg.r},${bg.g},${bg.b},${bg.a})`
			);
			const ok = commitGradientToLayer(getEditorRenderer(), doc, {
				x0: draft.x0,
				y0: draft.y0,
				x1: draft.x1,
				y1: draft.y1,
				mode: get(gradientMode),
				repeat: get(gradientRepeat),
				from: draft.swap ? bg : fg,
				to: draft.swap ? fg : bg
			});
			if (!ok) showNotice(m.could_not_draw_gradient(), 'error');
		} catch (err) {
			console.error('[gradient] commit failed', err);
			showNotice(m.could_not_draw_gradient(), 'error');
		}
	}

	/** Drags one of the 2 gradient-line ends (same capture pattern as nubs). */
	function onGradientNubDown(e: PointerEvent, i: 0 | 1): void {
		if (!gradientDraft) return;
		e.preventDefault();
		e.stopPropagation();
		const nub = e.currentTarget as HTMLElement;
		capturePointer(e, nub);
		// The host pointer handlers perform the move (same as a near-canvas
		// grab) — no element listeners, so nothing can leak.
		gradientNubDrag = i;
		gradientPointerId = e.pointerId;
		console.info('[gradient]', `grab end ${i}`);
	}

	// OS pointer over the canvas: crosshair (the system "plus" cursor) while a
	// paint tool OR a selection tool is armed and NOT painting; fully hidden
	// while painting (only the preview ring + painted stroke are visible, like
	// Paint.NET). The brush preview ring itself only ever shows for paint tools.
	const cursorCss = $derived.by(() => {
		if (panning) return 'cursor: grabbing;';
		if (panArmed || (spaceHeld && !!documentRegistry.active)) return pointerInside ? 'cursor: grab;' : '';
		if (zoomArmed) {
			if (!pointerInside) return '';
			return zoomRightHeld ? 'cursor: zoom-out;' : 'cursor: zoom-in;';
		}
		if (painting && !isPencil()) return 'cursor: none;';
		if ((cloning || recoloring) && pointerInside) return 'cursor: none;';
		if (eyedropperArmed) return pointerInside ? EYEDROPPER_CURSOR : '';
		if (get(activeToolId) === 'text') return pointerInside ? 'cursor: text;' : '';
		if (moving) return 'cursor: move;';
		if (moveArmed) {
			if (!pointerInside) return '';
			const img = imageFromScreen({ x: pointerX, y: pointerY });
			if (transformHandleAt(img) === 'rotate') {
				return rotateCursor(moveEngine?.transformState?.pivot ?? transformUi?.pivot, img);
			}
			// A press anywhere moves the selection (see pointerDown).
			return 'cursor: move;';
		}
		if (moveSelArmed) {
			if (!pointerInside) return '';
			const img = imageFromScreen({ x: pointerX, y: pointerY });
			const handle = transformHandleAt(img);
			if (handle === 'rotate') {
				return rotateCursor(moveSelEngine?.transformState?.pivot ?? transformUi?.pivot, img);
			}
			if (handle === 'nw' || handle === 'se') return 'cursor: nwse-resize;';
			if (handle === 'ne' || handle === 'sw') return 'cursor: nesw-resize;';
			if (handle === 'n' || handle === 's') return 'cursor: ns-resize;';
			if (handle === 'e' || handle === 'w') return 'cursor: ew-resize;';
			if (handle === 'pivot') return 'cursor: crosshair;';
			return pointInTransformSelection(img, moveSelEngine?.transformState ?? transformUi) ? 'cursor: move;' : 'cursor: default;';
		}
		if (!(paintArmed || cloneArmed || recolorArmed || selectionArmed || get(activeToolId) === 'bucket' || get(activeToolId) === 'wand' || get(activeToolId) === 'shape' || get(activeToolId) === 'line' || get(activeToolId) === 'gradient'))
			return '';
		return pointerInside ? 'cursor: crosshair;' : '';
	});

	function screenPoint(e: { clientX: number; clientY: number }) {
		const rect = host.getBoundingClientRect();
		return { x: e.clientX - rect.left, y: e.clientY - rect.top };
	}

	function capturePointer(e: PointerEvent, element: HTMLElement = host): void {
		try {
			element.setPointerCapture(e.pointerId);
		} catch {
			/* ignore */
		}
	}

	function rotateCursor(pivot: Point | undefined, img: Point): string {
		const cursor = pivot && img.x < pivot.x ? rotateCounterclockwiseCursor : rotateClockwiseCursor;
		return `cursor: url("${cursor}") 12 12, grab;`;
	}

	/** Pipette pointer for the Color Picker; hotspot is its sampling tip, so
	 * the tip lands exactly on the pixel the readout reports. */
	const EYEDROPPER_CURSOR = `cursor: url("${eyedropperCursor}") 2 22, crosshair;`;

	function updateStatus(doc = documentRegistry.active, cursor?: { x: number; y: number }) {
		if (!doc) {
			statusBar.update((s) => ({ ...s, zoomPct: null, imageW: null, imageH: null, cursorX: null, cursorY: null }));
			return;
		}
		statusBar.update((s) => ({
			...s,
			zoomPct: Math.round(doc.view.zoom * 100),
			imageW: doc.width,
			imageH: doc.height,
			cursorX: cursor ? Math.floor(cursor.x) : s.cursorX,
			cursorY: cursor ? Math.floor(cursor.y) : s.cursorY
		}));
	}

	/** Re-evaluates whether a paint tool is armed (tool + open document). */
	function updateArmed(): void {
		const hasDoc = !!documentRegistry.active;
		panArmed = get(activeToolId) === 'pan' && hasDoc;
		const wasZoomArmed = zoomArmed;
		zoomArmed = get(activeToolId) === 'zoom' && hasDoc;
		if (!zoomArmed && wasZoomArmed) zoomRightHeld = false;
		paintArmed = PAINT_TOOLS.has(get(activeToolId)) && hasDoc;
		cloneArmed = get(activeToolId) === 'clone-stamp' && hasDoc;
		recolorArmed = get(activeToolId) === 'recolor' && hasDoc;
		selectionArmed = SELECT_TOOLS.has(get(activeToolId)) && hasDoc;
		moveArmed = get(activeToolId) === 'move-pixels' && hasDoc;
		moveSelArmed = get(activeToolId) === 'move-selection' && hasDoc;
		eyedropperArmed = get(activeToolId) === EYEDROPPER && hasDoc;
		// Dropping the readout on a tool switch keeps a stale swatch from
		// lingering over the canvas.
		if (!eyedropperArmed) clearProbe();
		syncTransformUi();
		if (ready) getEditorRenderer().setTransformHandlesVisible(moveArmed);
		refreshRing();
		// Switching away from the text tool commits the open draft (Paint.NET).
		if (get(activeToolId) !== 'text' && textDraft) commitTextDraft();
		// Switching away from the shapes tool cancels the open draft (Paint.NET
		// paints nothing until release).
		if (get(activeToolId) !== 'shape' && shapeDraft) cancelShapeDraft();
		// Same for the line tool's editable draft.
		if (get(activeToolId) !== 'line' && lineDraft) cancelLineDraft();
		// Same for the gradient line draft.
		if (get(activeToolId) !== 'gradient' && gradientDraft) cancelGradientDraft();
		// An interrupted clone/recolor stroke is discarded on tool switch.
		if (cloning && get(activeToolId) !== 'clone-stamp') {
			cloneEngine?.cancel();
			cloning = false;
			clonePointerId = -1;
		}
		if (recoloring && get(activeToolId) !== 'recolor') {
			recolorEngine?.cancel();
			recoloring = false;
			recolorPointerId = -1;
		}
		// Switching away from the move tool APPLIES the floating transform
		// (move / rotate / scale / distort), like Paint.NET finishing the move.
		// Throwing it away here lost every rotation the moment the user picked
		// the select tool again. Undo is the way to throw it away.
		if (moveEngine?.floating && !moveArmed) dropMoveTransform();
		// Switching away from the move-selection tool cancels an in-progress drag.
		if (moveSelEngine?.dragging && !moveSelArmed) moveSelEngine.cancel();
		// Debug: only log when the ACTIVE TOOL actually changed (not on every
		// pointer event), so we can see why switching tools misbehaves.
		if (lastLoggedTool !== get(activeToolId)) {
			lastLoggedTool = get(activeToolId);
			console.log(
				'[tool] active=',
				get(activeToolId),
				'paintArmed=',
				paintArmed,
				'selectionArmed=',
				selectionArmed,
				'doc=',
				hasDoc
			);
		}
		// Leaving the polygon tool mid-edit cancels the in-progress polygon.
		if (polyBuilding && get(activeToolId) !== 'select-poly') cancelPolygon();
	}

	/** Recomputes the ring radius from the active dab size and the current zoom
	 * (zooming changes the on-screen size of the brush preview). */
	function refreshRing(): void {
		const doc = documentRegistry.active;
		const tool = get(activeToolId);
		const size = tool === 'clone-stamp' ? get(cloneSize) : tool === 'recolor' ? get(recolorSize) : get(brushSize);
		ringR = (paintArmed || cloneArmed || recolorArmed) && doc ? (size / 2) * doc.view.zoom : 0;
	}

	/** Moves the brush preview to the pointer position. */
	function movePointer(sp: { x: number; y: number }): void {
		pointerX = sp.x;
		pointerY = sp.y;
		refreshRing();
	}

	// --- eyedropper live readout -----------------------------------------
	// `sampleCompositeColorAt` is a GPU readback, so it is only run when the
	// hovered IMAGE pixel actually changed, and at most every PROBE_MS. Moving
	// within one pixel (or at high pointer rates) reuses the last sample.
	const PROBE_MS = 40;
	let probeColor = $state<RGBA | null>(null);
	let probeAt = { x: Number.NaN, y: Number.NaN };
	let probeTime = 0;
	let probeTimer: ReturnType<typeof setTimeout> | null = null;

	/** Samples the composited colour under the pointer for the HUD. */
	function updateProbe(): void {
		const doc = documentRegistry.active;
		if (!eyedropperArmed || !doc || !ready || !pointerInside || panning) return;
		const img = imageFromScreen({ x: pointerX, y: pointerY });
		const px = Math.floor(img.x);
		const py = Math.floor(img.y);
		if (px === probeAt.x && py === probeAt.y) return;
		const wait = PROBE_MS - (performance.now() - probeTime);
		if (wait > 0) {
			// Inside the readback budget. Retry when it expires, otherwise a
			// pointer that comes to rest on a new pixel would keep showing the
			// previous pixel's colour (no further move event would arrive).
			if (!probeTimer) {
				probeTimer = setTimeout(() => {
					probeTimer = null;
					updateProbe();
				}, wait);
			}
			return;
		}
		probeAt = { x: px, y: py };
		probeTime = performance.now();
		probeColor =
			get(eyedropperSampleMode) === 'layer' && doc.activeLayer
				? sampleLayerColorAt(getEditorRenderer(), doc, doc.activeLayer, img.x, img.y)
				: sampleCompositeColorAt(getEditorRenderer(), doc, img.x, img.y);
	}

	function clearProbe(): void {
		if (probeTimer) {
			clearTimeout(probeTimer);
			probeTimer = null;
		}
		probeColor = null;
		probeAt = { x: Number.NaN, y: Number.NaN };
	}

	/** Commits the floating Move-Selected-Pixels transform into the layer.
	 * Shared by Enter, Escape, Deselect and every other finishing action. */
	function dropMoveTransform(): void {
		moveEngine?.drop();
		moving = false;
		movePointerId = -1;
		syncTransformUi();
	}

	/** Throws the floating transform away — the pixels go back to the layer
	 * they were lifted from (undo past the float, history travel). */
	function cancelMoveTransform(): void {
		moveEngine?.cancel();
		moving = false;
		movePointerId = -1;
		syncTransformUi();
	}

	const canvasInput: KeyApi & PointerApi & PointerDownApi = {
		// gesture flags
		gradientDraft: () => !!gradientDraft,
		gradientDrawing: () => !!gradientDraft?.drawing,
		setGradientDrawing: (v: boolean) => {
			if (gradientDraft) gradientDraft.drawing = v;
		},
		lineDraft: () => !!lineDraft,
		lineDrawing: () => !!lineDraft?.drawing,
		setLineDrawing: (v: boolean) => {
			if (lineDraft) lineDraft.drawing = v;
		},
		shapeDraft: () => !!shapeDraft,
		selecting: () => selecting,
		setSelecting: (v: boolean) => {
			selecting = v;
		},
		polyBuilding: () => polyBuilding,
		moveFloating: () => !!moveEngine?.floating,
		moveSelDragging: () => !!moveSelEngine?.dragging,
		spaceHeld: () => spaceHeld,
		setSpaceHeld: (v: boolean) => {
			spaceHeld = v;
		},
		// pointer-gesture flags + ids
		zoomRightHeld: () => zoomRightHeld,
		setZoomRightHeld: (v: boolean) => {
			zoomRightHeld = v;
		},
		cloning: () => cloning,
		setCloning: (v: boolean) => {
			cloning = v;
		},
		clonePointerId: () => clonePointerId,
		setClonePointerId: (v: number) => {
			clonePointerId = v;
		},
		recoloring: () => recoloring,
		setRecoloring: (v: boolean) => {
			recoloring = v;
		},
		recolorPointerId: () => recolorPointerId,
		setRecolorPointerId: (v: number) => {
			recolorPointerId = v;
		},
		linePointerId: () => linePointerId,
		lineNubDrag: () => lineNubDrag,
		setLineNubDrag: (v: 0 | 1 | 2 | 3 | null) => {
			lineNubDrag = v;
		},
		gradientPointerId: () => gradientPointerId,
		gradientNubDrag: () => gradientNubDrag,
		setGradientNubDrag: (v: 0 | 1 | null) => {
			gradientNubDrag = v;
		},
		shapePointerId: () => shapePointerId,
		painting: () => painting,
		setPainting: (v: boolean) => {
			painting = v;
		},
		paintPointerId: () => paintPointerId,
		setPaintPointerId: (v: number) => {
			paintPointerId = v;
		},
		moving: () => moving,
		setMoving: (v: boolean) => {
			moving = v;
		},
		movePointerId: () => movePointerId,
		setMovePointerId: (v: number) => {
			movePointerId = v;
		},
		movingSelection: () => movingSelection,
		setMovingSelection: (v: boolean) => {
			movingSelection = v;
		},
		moveSelPointerId: () => moveSelPointerId,
		setMoveSelPointerId: (v: number) => {
			moveSelPointerId = v;
		},
		clearTransformHandle: () => {
			transformHandle = null;
		},
		panning: () => panning,
		setPanning: (v: boolean) => {
			panning = v;
		},
		panPointerId: () => panPointerId,
		setPanPointerId: (v: number) => {
			panPointerId = v;
		},
		selectPointerId: () => selectPointerId,
		setSelectPointerId: (v: number) => {
			selectPointerId = v;
		},
		selStart: () => selStart,
		setSelStart: (v: Point | null) => {
			selStart = v;
			if (v === null) selLastRaw = null;
		},
		lassoPts: () => lassoPts,
		setLassoPts: (v: Point[]) => {
			lassoPts = v;
		},
		selDownClient: () => selDownClient,
		dragMode: () => dragMode,
		ready: () => ready,
		textDraft: () => !!textDraft,
		getLastTransformClick: () => lastTransformClick,
		setPanStart: (v: Point) => {
			panStart = v;
		},
		setPanStartView: (v: { panX: number; panY: number }) => {
			panStartView = v;
		},
		setSelDownClient: (v: Point) => {
			selDownClient = v;
		},
		setDragMode: (v: 'replace' | 'add' | 'subtract') => {
			dragMode = v;
		},
		setTransformHandle: (v: TransformHandle | null) => {
			transformHandle = v;
		},
		setLastTransformClick: (v: { handle: TransformHandle | null; time: number }) => {
			lastTransformClick = v;
		},
		setShapeDraft: (v: ShapeDraftState | null) => {
			shapeDraft = v;
			shapeLastRaw = v ? { x: v.startX, y: v.startY } : null;
		},
		setShapePointerId: (v: number) => {
			shapePointerId = v;
		},
		setLineDraft: (v: LineDraftState | null) => {
			lineDraft = v;
		},
		setLinePointerId: (v: number) => {
			linePointerId = v;
		},
		setGradientDraft: (v: GradientDraftState | null) => {
			gradientDraft = v;
		},
		setGradientPointerId: (v: number) => {
			gradientPointerId = v;
		},
		// engines
		cloneEngine: () => cloneEngine,
		recolorEngine: () => recolorEngine,
		brushEngine: () => engine,
		moveEngine: () => moveEngine,
		moveSelEngine: () => moveSelEngine,
		setCloneEngine: (v: CloneEngine | null) => {
			cloneEngine = v;
		},
		setRecolorEngine: (v: RecolorEngine | null) => {
			recolorEngine = v;
		},
		setBrushEngine: (v: BrushEngine | null) => {
			engine = v;
		},
		setMoveEngine: (v: MoveEngine | null) => {
			moveEngine = v;
		},
		setMoveSelEngine: (v: MoveSelectionEngine | null) => {
			moveSelEngine = v;
		},
		// conversion / capture / actions
		toImage: (pe: PointerEvent) => pointerToImage(pe),
		toScreen: (pe: { clientX: number; clientY: number }) => screenPoint(pe),
		capture: (e: PointerEvent) => capturePointer(e),
		release: (id: number) => {
			try {
				host.releasePointerCapture(id);
			} catch {
				/* ignore */
			}
		},
		movePointer,
		updateStatus,
		refreshRing,
		commitTextDraft,
		openTextDraft,
		polyClick,
		transformHandleAt,
		beginTransformDrag,
		resetPivotToCenter,
		startMoveDrag,
		lineNubPoint: (i: number) => {
			const doc = documentRegistry.active;
			if (!doc || !lineDraft) return { x: 0, y: 0 };
			const p = [lineDraft.p0, lineDraft.p1, lineDraft.p2, lineDraft.p3][i];
			return imageToScreen(doc.view, p.x, p.y);
		},
		gradientEndPoint: (i: number) => {
			const doc = documentRegistry.active;
			if (!doc || !gradientDraft) return { x: 0, y: 0 };
			return i === 0
				? imageToScreen(doc.view, gradientDraft.x0, gradientDraft.y0)
				: imageToScreen(doc.view, gradientDraft.x1, gradientDraft.y1);
		},
		finishShapeDraft,
		cancelShapeDraft,
		cancelLineDraft,
		cancelGradientDraft,
		cancelSelectDrag,
		syncTransformUi,
		cancelPolygon,
		finishPolygon,
		finishLineDraft,
		finishGradientDraft,
		dropMove: dropMoveTransform,
		cancelMoveSelection: () => {
			moveSelEngine?.cancel();
			movingSelection = false;
			moveSelPointerId = -1;
		},
		// Arrow keys: nudge a floating selection first (whatever lifted it),
		// else the selection itself when a move tool is active.
		nudgeSelection: (dx: number, dy: number) => {
			const doc = documentRegistry.active;
			if (!doc || !ready || !doc.selection.active) return;
			if (moveEngine?.floating) {
				moveEngine.nudge(dx, dy);
				syncTransformUi();
				return;
			}
			const tool = get(activeToolId);
			if (tool === 'move-pixels') {
				if (!moveEngine) {
					const code = toolCodeOrLoad();
					if (!code) return;
					moveEngine = new code.MoveEngine(getEditorRenderer());
					moveEngine.setMode(get(moveToolMode));
				}
				moveEngine.nudge(dx, dy);
				syncTransformUi();
				return;
			}
			if (tool === 'move-selection') {
				if (!moveSelEngine) {
					const code = toolCodeOrLoad();
					if (!code) return;
					moveSelEngine = new code.MoveSelectionEngine(getEditorRenderer());
				}
				moveSelEngine.nudge(dx, dy);
				syncTransformUi();
			}
		}
	};

	if (import.meta.env.DEV) {
		// Dev-only hook for headless probes (same convention as __REGISTRY__):
		// live access to the move engine + overlay hit-testing.
		(
			window as unknown as {
				__MOVE__?: {
					engine: () => MoveEngine | null;
					transformHandleAt: (img: Point) => TransformHandle | null;
				};
			}
		).__MOVE__ = { engine: () => moveEngine, transformHandleAt };
	}

	function onKeyDown(e: KeyboardEvent) {
		handleKeyDown(e, canvasInput);
		watchNativePaste(e);
		// Shift pressed mid-drag constrains the live shape/selection to a square.
		if (e.key === 'Shift' && !e.repeat) {
			applyShapeSquare(true);
			if (selecting && selLastRaw) showSelectDraft(selLastRaw, true);
		}
	}
	function onKeyUp(e: KeyboardEvent) {
		handleKeyUp(e, canvasInput);
		// Shift released mid-drag returns live shape/selection to free proportions.
		if (e.key === 'Shift') {
			applyShapeSquare(false);
			if (selecting && selLastRaw) showSelectDraft(selLastRaw, false);
		}
	}

	function onWheel(e: WheelEvent) {
		e.preventDefault();
		// Zooming would orphan the text-draft overlay — commit it first.
		if (textDraft) commitTextDraft();
		// A shape draft is view-dependent too — cancel it (nothing painted yet).
		if (shapeDraft) cancelShapeDraft();
		if (lineDraft) cancelLineDraft();
		if (gradientDraft) cancelGradientDraft();
		const doc = documentRegistry.active;
		if (!doc || !ready) return;
		const renderer = getEditorRenderer();
		const anchor = screenPoint(e);
		const factor = Math.exp(-e.deltaY * 0.0015);
		doc.view = zoomBy(doc.view, anchor, factor);
		renderer.refreshActiveView();
		syncTransformUi();
		updateStatus(doc);
		refreshRing(); // zoom changed the on-screen brush size
	}

	// --- touch: two-finger pinch zoom + pan ---------------------------------
	// One finger is a normal pointer for the active tool. As soon as a second
	// finger lands, the first finger's tool action is cancelled (a started
	// brush stroke is discarded, a selection drag dropped …) and both fingers
	// only zoom/pan until ALL of them are lifted — a leftover finger never
	// turns back into a paint stroke mid-gesture.
	const touchPoints = new Map<number, { x: number; y: number }>();
	let touchGestureActive = false;
	let firstTouchEvent: PointerEvent | null = null;
	let gestureLast: { mid: { x: number; y: number }; dist: number } | null = null;

	function gestureSnapshot(): { mid: { x: number; y: number }; dist: number } | null {
		const pts = [...touchPoints.values()];
		if (pts.length < 2) return null;
		const [a, b] = pts;
		return { mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, dist: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)) };
	}

	// Phone layout with a bottom sheet open: the canvas stays live for the
	// view (no scrim). One finger pans instead of painting, two fingers
	// pinch as usual, and a plain tap closes the sheet.
	let sheetPan: { id: number; last: { x: number; y: number }; start: { x: number; y: number }; moved: boolean } | null =
		null;

	function mobileSheetOpen(): boolean {
		return get(isMobile) && (get(mobileSheet) !== null || get(layerEffectsPanelOpen));
	}
	function closeMobileSheets(): void {
		closeMobileSheet();
		if (get(layerEffectsPanelOpen)) closeLayerEffectsPanel();
	}

	function applyViewChange(view: ReturnType<typeof zoomBy>): void {
		const doc = documentRegistry.active;
		if (!doc) return;
		doc.view = view;
		getEditorRenderer().refreshActiveView();
		syncTransformUi();
		updateStatus(doc);
		refreshRing();
	}

	function onTouchDownCapture(e: PointerEvent): void {
		if (e.pointerType !== 'touch') {
			// Mouse/pen on a phone-sized window: a click outside the sheet closes it.
			if (mobileSheetOpen()) {
				e.stopImmediatePropagation();
				e.preventDefault();
				closeMobileSheets();
			}
			return;
		}
		// A plugin's point takes the finger itself.
		if (e.isPrimary && (e.target as Element).closest?.('.plugin-handle')) return;
		// The primary touch is the first finger of a fresh contact — no other
		// finger is on the screen. Anything still tracked is stale (an up/cancel
		// that never reached the host, e.g. released over another element after
		// capture was dropped); left in place it would turn every later
		// one-finger touch into a "second finger" and the tools would never
		// see a touch again.
		if (e.isPrimary) {
			// A stale first finger may still own a tool action: finish it.
			if (firstTouchEvent && firstTouchEvent.pointerId !== e.pointerId) endPointer(firstTouchEvent);
			touchPoints.clear();
			touchGestureActive = false;
			gestureLast = null;
			sheetPan = null;
			firstTouchEvent = null;
		}
		touchPoints.set(e.pointerId, screenPoint(e));
		// Same view-only finger while an effect dialog shows its live preview:
		// a tool action would swap the layer texture back and the preview
		// would vanish (e.g. the first finger of a pinch starting a stroke).
		const previewing = ready && getEditorRenderer().hasActiveLayerFilterPreview();
		if (touchPoints.size === 1 && !touchGestureActive && (mobileSheetOpen() || previewing)) {
			e.stopImmediatePropagation();
			e.preventDefault();
			const p = screenPoint(e);
			sheetPan = { id: e.pointerId, last: p, start: p, moved: false };
			firstTouchEvent = null;
			try {
				host.setPointerCapture(e.pointerId);
			} catch {
				/* ignore */
			}
			return;
		}
		if (sheetPan) sheetPan.moved = true; // a pinch is not a tap
		if (touchPoints.size === 1 && !touchGestureActive) {
			firstTouchEvent = e; // let the tool handle the first finger
			return;
		}
		// Second (or later) finger: this is a view gesture.
		e.stopImmediatePropagation();
		e.preventDefault();
		if (!touchGestureActive) {
			touchGestureActive = true;
			if (firstTouchEvent) cancelPointer(firstTouchEvent);
			// View-dependent drafts would be orphaned by the zoom (same as the wheel).
			if (textDraft) void commitTextDraft();
			if (shapeDraft) cancelShapeDraft();
			if (lineDraft?.drawing) cancelLineDraft();
			if (gradientDraft?.drawing) cancelGradientDraft();
		}
		try {
			host.setPointerCapture(e.pointerId);
		} catch {
			/* ignore */
		}
		gestureLast = gestureSnapshot();
	}

	function onTouchMoveCapture(e: PointerEvent): void {
		if (e.pointerType !== 'touch' || !touchPoints.has(e.pointerId)) return;
		const p = screenPoint(e);
		touchPoints.set(e.pointerId, p);
		if (!touchGestureActive) {
			if (sheetPan?.id !== e.pointerId) return;
			e.stopImmediatePropagation();
			if (Math.hypot(p.x - sheetPan.start.x, p.y - sheetPan.start.y) > 8) sheetPan.moved = true;
			const doc = documentRegistry.active;
			if (sheetPan.moved && doc && ready) {
				applyViewChange({
					...doc.view,
					panX: doc.view.panX + p.x - sheetPan.last.x,
					panY: doc.view.panY + p.y - sheetPan.last.y
				});
			}
			sheetPan.last = p;
			return;
		}
		e.stopImmediatePropagation();
		const now = gestureSnapshot();
		const doc = documentRegistry.active;
		if (!now || !gestureLast || !doc || !ready) {
			gestureLast = now;
			return;
		}
		let view = zoomBy(doc.view, now.mid, now.dist / gestureLast.dist);
		view = { ...view, panX: view.panX + now.mid.x - gestureLast.mid.x, panY: view.panY + now.mid.y - gestureLast.mid.y };
		gestureLast = now;
		applyViewChange(view);
	}

	function onTouchEndCapture(e: PointerEvent): void {
		if (e.pointerType !== 'touch') return;
		touchPoints.delete(e.pointerId);
		if (firstTouchEvent?.pointerId === e.pointerId) firstTouchEvent = null;
		if (sheetPan?.id === e.pointerId) {
			const tap = !sheetPan.moved && e.type === 'pointerup';
			sheetPan = null;
			if (!touchGestureActive) {
				e.stopImmediatePropagation();
				if (tap) closeMobileSheets();
				return;
			}
		}
		if (!touchGestureActive) return;
		e.stopImmediatePropagation();
		gestureLast = gestureSnapshot();
		if (touchPoints.size === 0) touchGestureActive = false;
	}

	function imageFromScreen(sp: { x: number; y: number }): { x: number; y: number } {
		const doc = documentRegistry.active!;
		return screenToImage(doc.view, sp.x, sp.y);
	}

	/** Pointer event → image-pixel coordinates (host-relative client point). */
	function pointerToImage(e: PointerEvent): { x: number; y: number } {
		return imageFromScreen(screenPoint(e));
	}

	// --- selection tools (rect / ellipse / lasso) -------------------------

	/** Live draft outline (solid) for the drag in progress. `cur` is the
	 * current pointer position in image px; `square` (Shift) constrains
	 * rect/ellipse drags to square proportions. */
	function showSelectDraft(cur: Point, square = false): void {
		if (!ready) return;
		const kind = selectionToolKind();
		const start = selStart ? clampSelectionPoint(selStart) : null;
		const boundedCur = clampSelectionPoint(cur);
		if (!kind || !start) return;
		if (kind === 'lasso') {
			// Shown as drawn (also off the canvas): the committed selection is
			// this shape cut at the canvas edge, not points pushed onto it.
			const boundedPoints = lassoPts.slice();
			if (boundedPoints.length >= 2) {
				const xs = boundedPoints.map((p) => p.x);
				const ys = boundedPoints.map((p) => p.y);
				statusBar.update((s) => ({
					...s,
					selW: Math.round(Math.max(...xs) - Math.min(...xs)),
					selH: Math.round(Math.max(...ys) - Math.min(...ys))
				}));
				getEditorRenderer().previewSelectionOutline([boundedPoints], false);
			} else {
				statusBar.update((s) => ({ ...s, selW: 0, selH: 0 }));
				getEditorRenderer().previewSelectionOutline(null, false);
			}
			return;
		}
		// rect/ellipse: outline follows the current pointer position (rectangle
		// tool honours the Free/Fixed-Ratio/Fixed-Size mode; Fixed Size moves a
		// free-floating box with its top-left under the pointer). Shift forces
		// square proportions on top (except Fixed Size).
		let rect: Rect;
		if (kind === 'rect' && get(selectionRatio) === 'fixedSize') {
			rect = fixedRectAt(boundedCur);
		} else {
			const base = kind === 'rect' ? constrainRectCorner(start, boundedCur) : boundedCur;
			const eff = square ? squareCornerFromDrag(start, base) : base;
			rect = {
				x: Math.min(start.x, eff.x),
				y: Math.min(start.y, eff.y),
				width: Math.abs(eff.x - start.x),
				height: Math.abs(eff.y - start.y)
			};
		}
		// Whole image pixels, like the committed selection (normalizedRect):
		// zoomed in, the draft already shows exactly the pixels it covers.
		const x1 = Math.round(rect.x + rect.width);
		const y1 = Math.round(rect.y + rect.height);
		rect = { x: Math.round(rect.x), y: Math.round(rect.y), width: 0, height: 0 };
		rect.width = x1 - rect.x;
		rect.height = y1 - rect.y;
		statusBar.update((s) => ({ ...s, selW: rect.width, selH: rect.height }));
		const loop = kind === 'ellipse' ? ellipsePixelOutline(rect) : selectionOutlinePoints(kind, rect, null);
		getEditorRenderer().previewSelectionOutline(loop.length ? [loop] : null, false);
	}

	/** Aborts a selection drag and restores the committed ants (if any). */
	function cancelSelectDrag(): void {
		selecting = false;
		selectPointerId = -1;
		selStart = null;
		selLastRaw = null;
		lassoPts = [];
		statusBar.update((s) => ({ ...s, selW: null, selH: null }));
		if (ready) getEditorRenderer().refreshActiveSelection();
	}

	// --- polygon lasso (click to place vertices) ---------------------------

	/** Live draft preview of the polygon built so far (plus the current pointer). */
	function showPolyOutline(cur?: Point): void {
		if (!ready || !polyBuilding || polyPts.length === 0) return;
		const pts = cur ? [...polyPts, cur] : polyPts;
		const renderer = getEditorRenderer();
		renderer.previewSelectionOutline(pts.length >= 2 ? [pts] : null, false);
		// Placed vertices as dots; the first one becomes the "close" target
		// once the polygon has an area.
		renderer.previewPolygonVertices(polyPts, polyTouch ? 7 : 4, polyPts.length >= 3);
	}

	/** True when `img` hits the first vertex (screen-px radius, touch-sized). */
	function hitsFirstVertex(img: Point): boolean {
		if (polyPts.length < 3) return false;
		const zoom = Math.max(documentRegistry.active?.view.zoom ?? 1, 1e-4);
		const first = polyPts[0];
		return Math.hypot(img.x - first.x, img.y - first.y) * zoom <= (polyTouch ? 24 : 10);
	}

	// --- polygon edge auto-pan (select-poly ONLY, never freehand) ---------
	// While a polygon is being built, holding the pointer near a viewport
	// edge wanders the view toward that edge so vertices can be placed
	// beyond the current view. Timer-driven (not move-driven) so the view
	// keeps wandering while the pointer is held still at the edge. The
	// committed vertices are image-space, so panning never invalidates them.
	/** Edge zone width in screen px. */
	const POLY_EDGE_MARGIN = 28;
	/** Pan step per tick in screen px (tick = 50 ms → ~160 px/s). */
	const POLY_EDGE_STEP = 8;
	const POLY_EDGE_TICK_MS = 50;

	function startPolyEdgePan(): void {
		if (polyEdgeTimer !== null) return;
		polyEdgeTimer = window.setInterval(polyEdgeTick, POLY_EDGE_TICK_MS);
	}

	function stopPolyEdgePan(): void {
		if (polyEdgeTimer !== null) {
			window.clearInterval(polyEdgeTimer);
			polyEdgeTimer = null;
		}
		polyLastClient = null;
	}

	function polyEdgeTick(): void {
		const doc = documentRegistry.active;
		if (!polyBuilding || !isPolyTool() || panning || !polyLastClient || !doc || !ready) {
			if (!polyBuilding) stopPolyEdgePan();
			if (panning) polyLastClient = null;
			return;
		}
		const rect = host.getBoundingClientRect();
		const { x, y } = polyLastClient;
		let dx = 0;
		let dy = 0;
		if (x >= rect.left && x < rect.right) {
			if (x - rect.left < POLY_EDGE_MARGIN) dx = POLY_EDGE_STEP;
			else if (rect.right - x < POLY_EDGE_MARGIN) dx = -POLY_EDGE_STEP;
		}
		if (y >= rect.top && y < rect.bottom) {
			if (y - rect.top < POLY_EDGE_MARGIN) dy = POLY_EDGE_STEP;
			else if (rect.bottom - y < POLY_EDGE_MARGIN) dy = -POLY_EDGE_STEP;
		}
		if (dx === 0 && dy === 0) return;
		// Near the right/bottom edge the view wanders right/down (the image
		// shifts left/up under the fixed pointer, revealing new territory).
		doc.view.panX += dx;
		doc.view.panY += dy;
		getEditorRenderer().refreshActiveView();
		syncTransformUi();
		// The pointer didn't move, but the image under it did — refresh the
		// rubber-band preview and the cursor readout for the new position.
		const sp = screenPoint({ clientX: polyLastClient.x, clientY: polyLastClient.y });
		showPolyOutline(imageFromScreen(sp));
		const image = screenToImage(doc.view, sp.x, sp.y);
		if (image.x >= 0 && image.y >= 0 && image.x < doc.width && image.y < doc.height) {
			updateStatus(doc, { x: image.x, y: image.y });
		} else {
			updateStatus(doc);
		}
	}

	/** Adds a vertex on a (single) click. A double-click (two quick clicks at
	 * ~the same point) finishes the polygon. `e.detail` is deliberately NOT
	 * used — pointer events do not carry a reliable click count in all
	 * browsers, so the double-click is detected by time + distance instead. */
	function polyClick(e: PointerEvent): void {
		const doc = documentRegistry.active;
		const img = pointerToImage(e);
		const now = performance.now();
		const nearLast = !!polyLastClick && Math.hypot(img.x - polyLastClick.pt.x, img.y - polyLastClick.pt.y) < 8 / Math.max(doc?.view.zoom ?? 1, 1e-4);
		if (polyBuilding && polyPts.length >= 2 && polyLastClick && nearLast && now - polyLastClick.time < 500) {
			finishPolygon();
			return;
		}
		if (polyBuilding) polyTouch = e.pointerType === 'touch';
		// Tapping the first vertex closes the polygon (touch-friendly; no
		// double-tap needed).
		if (polyBuilding && hitsFirstVertex(img)) {
			finishPolygon();
			return;
		}
		polyLastClick = { pt: img, time: now };
		if (!polyBuilding) {
			polyPts = [];
			polyBuilding = true;
			polyTouch = e.pointerType === 'touch';
			startPolyEdgePan();
			// the mode of the FIRST click applies to the whole polygon gesture
			polyMode = e.button === 2 || e.altKey ? 'subtract' : e.ctrlKey || e.shiftKey ? 'add' : get(selectionMode);
			getEditorRenderer().previewSelectionOutline(null, false);
		}
		polyPts.push(img);
		showPolyOutline();
	}

	/** Commits the polygon as a lasso selection (honouring the captured mode —
	 * add/subtract build a composite selection) and clears the draft. */
	function finishPolygon(): void {
		// the finishing double-click re-clicked the last vertex — drop that
		// duplicate so the polygon has no zero-length closing edge
		while (polyPts.length >= 2) {
			const a = polyPts[polyPts.length - 1];
			const b = polyPts[polyPts.length - 2];
			if (Math.hypot(a.x - b.x, a.y - b.y) < 1) polyPts.pop();
			else break;
		}
		const pts = polyPts;
		const mode = polyMode;
		polyPts = [];
		polyBuilding = false;
		stopPolyEdgePan();
		if (ready) getEditorRenderer().previewPolygonVertices(null);
		if (pts.length >= 2) applySelectionMode(mode, 'lasso', pts[0], pts[0], pts);
		if (ready) getEditorRenderer().refreshActiveSelection();
	}

	/** Cancels the in-progress polygon (the committed selection, if any, stays). */
	function cancelPolygon(): void {
		polyPts = [];
		polyBuilding = false;
		stopPolyEdgePan();
		if (ready) {
			getEditorRenderer().previewPolygonVertices(null);
			getEditorRenderer().refreshActiveSelection();
		}
	}

	/** Starts (or continues) a floating-selection drag gesture. */
	function startMoveDrag(e: PointerEvent, img: Point): void {
		moveEngine?.beginTransform('move', img);
		moving = true;
		movePointerId = e.pointerId;
		capturePointer(e);
	}

	function transformHandleAt(img: Point): TransformHandle | null {
		const activeTool = get(activeToolId);
		// The projective sub-modes have their own hit-testing: handles (rotate)
		// and the four corner draggers (distort). Everything inside the
		// selection is a plain translation, handled by pointerDown.
		if (activeTool === 'move-pixels') {
			const mode = get(moveToolMode);
			if (mode === 'rotate') return ringHandleAt(img);
			if (mode === 'warp') {
				const doc = documentRegistry.active;
				const net = warpNetPoints();
				if (!doc || !net) return null;
				const threshold = 10 / Math.max(doc.view.zoom, 0.01);
				let best = -1;
				let bestD = Infinity;
				net.forEach((p, i) => {
					const d = Math.hypot(img.x - p.x, img.y - p.y);
					if (d <= threshold && d < bestD) {
						best = i;
						bestD = d;
					}
				});
				return best >= 0 ? (`net${best}` as TransformHandle) : null;
			}
			if (mode === 'distort') {
				const doc = documentRegistry.active;
				// Same fallback as the overlay: before the pixels are lifted the
				// draggers sit on the SELECTION bounds, so they can be grabbed on
				// the very first click instead of only after one lift.
				const corners = distortQuadPoints();
				if (!doc || !corners) return null;
				const threshold = 10 / Math.max(doc.view.zoom, 0.01);
				const order: Array<[TransformHandle, number]> = [
					['nw', 0],
					['ne', 1],
					['se', 2],
					['sw', 3]
				];
				for (const [handle, index] of order)
					if (Math.hypot(img.x - corners[index].x, img.y - corners[index].y) <= threshold) return handle;
				return null;
			}
		}
		const t = activeTool === 'move-selection'
			? moveSelEngine?.transformState ?? transformUi
			: moveEngine?.transformState ?? transformUi;
		const doc = documentRegistry.active;
		if (!t || !doc) return null;
		const b = t.bounds;
		const threshold = 10 / Math.max(doc.view.zoom, 0.01);
		const state = {
			pivot: t.pivot,
			offset: t.offset,
			scaleX: t.scaleX,
			scaleY: t.scaleY,
			rotation: t.rotation,
			skewX: (t as { skewX?: number }).skewX ?? 0,
			skewY: (t as { skewY?: number }).skewY ?? 0
		};
		const transformed = (x: number, y: number): Point => affinePoint(state, { x, y });
		const pivot = { x: t.pivot.x + t.offset.x, y: t.pivot.y + t.offset.y };
		if (Math.hypot(img.x - pivot.x, img.y - pivot.y) <= threshold) return 'pivot';
		// Same frame the overlay draws (move-pixels engine), so a grab always
		// lands on a visible dragger. move-selection keeps its bounds frame.
		const framePts =
			activeTool === 'move-pixels'
				? frameHandlePoints().map((p) => [p.handle, { x: p.x, y: p.y }] as [TransformHandle, Point])
				: (
						[
							['nw', transformed(b.x, b.y)],
							['n', transformed(b.x + b.width / 2, b.y)],
							['ne', transformed(b.x + b.width, b.y)],
							['e', transformed(b.x + b.width, b.y + b.height / 2)],
							['se', transformed(b.x + b.width, b.y + b.height)],
							['s', transformed(b.x + b.width / 2, b.y + b.height)],
							['sw', transformed(b.x, b.y + b.height)],
							['w', transformed(b.x, b.y + b.height / 2)]
						] as Array<[TransformHandle, Point]>
					);
		const points = framePts;
		for (const [handle, p] of points) if (Math.hypot(img.x - p.x, img.y - p.y) <= threshold) return handle;
		const outside = Math.hypot(img.x - pivot.x, img.y - pivot.y) > Math.min(b.width, b.height) / 2;
		const nearHandle = points.some(([, p]) => Math.hypot(img.x - p.x, img.y - p.y) <= 24 / Math.max(doc.view.zoom, 0.01));
		if (outside && nearHandle) return 'rotate';
		return null;
	}

	function pointInTransformSelection(img: Point, t: TransformUiState | null): boolean {
		if (!t) return false;
		const b = t.bounds;
		const corners = [
			affinePoint(
				{ pivot: t.pivot, offset: t.offset, scaleX: t.scaleX, scaleY: t.scaleY, rotation: t.rotation, skewX: t.skewX ?? 0, skewY: t.skewY ?? 0 },
				{ x: b.x, y: b.y }
			),
			affinePoint(
				{ pivot: t.pivot, offset: t.offset, scaleX: t.scaleX, scaleY: t.scaleY, rotation: t.rotation, skewX: t.skewX ?? 0, skewY: t.skewY ?? 0 },
				{ x: b.x + b.width, y: b.y }
			),
			affinePoint(
				{ pivot: t.pivot, offset: t.offset, scaleX: t.scaleX, scaleY: t.scaleY, rotation: t.rotation, skewX: t.skewX ?? 0, skewY: t.skewY ?? 0 },
				{ x: b.x + b.width, y: b.y + b.height }
			),
			affinePoint(
				{ pivot: t.pivot, offset: t.offset, scaleX: t.scaleX, scaleY: t.scaleY, rotation: t.rotation, skewX: t.skewX ?? 0, skewY: t.skewY ?? 0 },
				{ x: b.x, y: b.y + b.height }
			)
		];
		return pointInPolygon(img, corners);
	}

	function logTransformCursor(img: Point): void {
		const t = moveEngine?.transformState ?? transformUi;
		const doc = documentRegistry.active;
		if (!t || !doc || (get(activeToolId) !== 'move-pixels' && get(activeToolId) !== 'move-selection')) return;
		const b = t.bounds;
		const state = {
			pivot: t.pivot,
			offset: t.offset,
			scaleX: t.scaleX,
			scaleY: t.scaleY,
			rotation: t.rotation,
			skewX: (t as { skewX?: number }).skewX ?? 0,
			skewY: (t as { skewY?: number }).skewY ?? 0
		};
		const point = (x: number, y: number): Point => affinePoint(state, { x, y });
		const pivot = { x: t.pivot.x + t.offset.x, y: t.pivot.y + t.offset.y };
		// Frame quad for move-pixels (same points the draggers draw), plain
		// bounds corners otherwise — debug only.
		const framePts =
			get(activeToolId) === 'move-pixels'
				? (() => {
						const byHandle = new Map(frameHandlePoints().map((p) => [p.handle, { x: p.x, y: p.y }] as [TransformHandle, Point]));
						const q = (h: TransformHandle): Point => byHandle.get(h) ?? point(b.x, b.y);
						return [q('nw'), q('ne'), q('se'), q('sw')];
					})()
				: [point(b.x, b.y), point(b.x + b.width, b.y), point(b.x + b.width, b.y + b.height), point(b.x, b.y + b.height)];
		const corners = framePts;
		const outside = !pointInPolygon(img, corners);
		const debugEntry = {
			mouse: img,
			selection: { bounds: b, pivot, offset: t.offset, scaleX: t.scaleX, scaleY: t.scaleY, rotation: t.rotation },
			corners,
			outside,
			handle: transformHandleAt(img)
		};
		console.log('[transform-cursor]', debugEntry);
		const signature = JSON.stringify({
			handle: debugEntry.handle,
			outside: debugEntry.outside,
			mouse: { x: Math.round(img.x), y: Math.round(img.y) }
		});
		if (signature !== lastTransformCursorDebug) {
			lastTransformCursorDebug = signature;
			logTransformDebug('cursor', debugEntry);
		}
	}

	function beginTransformDrag(e: PointerEvent, img: Point, handle: TransformHandle): void {
		if (get(activeToolId) === 'move-selection') {
			if (!moveSelEngine) return;
			moveSelEngine.beginTransform(handle, img);
		} else {
			if (!moveEngine) return;
			moveEngine.beginTransform(handle, img);
		}
		transformHandle = handle;
		moving = true;
		movePointerId = e.pointerId;
		capturePointer(e);
	}

	function resetPivotToCenter(): void {
		const state = moveEngine?.transformState;
		if (!state || !moveEngine) return;
		moveEngine.setPivot({
			x: state.bounds.x + state.bounds.width / 2,
			y: state.bounds.y + state.bounds.height / 2
		});
		syncTransformUi();
	}

function onPointerDown(e: PointerEvent) {
		handlePointerDown(e, canvasInput);
	}

	function onPointerMove(e: PointerEvent) {
		const sp = screenPoint(e);
		const doc = documentRegistry.active;
		if (ready && doc) {
			logTransformCursor(imageFromScreen(sp));
			if (polyBuilding && isPolyTool() && !panning) {
				polyLastClient = { x: e.clientX, y: e.clientY };
				showPolyOutline(imageFromScreen(sp)); // live polygon preview follows the pointer
			}
			if (panning && e.pointerId === panPointerId) {
				doc.view.panX = panStartView.panX + (e.clientX - panStart.x);
				doc.view.panY = panStartView.panY + (e.clientY - panStart.y);
				getEditorRenderer().refreshActiveView();
				syncTransformUi();
				return;
			}
		if (shapeDraft && e.pointerId === shapePointerId) {
			const img = imageFromScreen(sp);
			shapeLastRaw = { x: img.x, y: img.y };
			// Shift constrains to square proportions (Paint.NET behaviour).
			const cur = e.shiftKey
				? squareCornerFromDrag({ x: shapeDraft.startX, y: shapeDraft.startY }, img)
				: img;
			shapeDraft.curX = cur.x;
			shapeDraft.curY = cur.y;
		}
			if (lineDraft?.drawing && e.pointerId === linePointerId) {
				const img = imageFromScreen(sp);
				lineDraft.p3 = { x: img.x, y: img.y };
				const [c1, c2] = straightLineControls(lineDraft.p0, lineDraft.p3);
				lineDraft.p1 = c1;
				lineDraft.p2 = c2;
			}
			if (lineDraft && lineNubDrag !== null && e.pointerId === linePointerId) {
				const img = imageFromScreen(sp);
				const key = (['p0', 'p1', 'p2', 'p3'] as const)[lineNubDrag];
				lineDraft[key] = { x: img.x, y: img.y };
			}
			if (gradientDraft?.drawing && e.pointerId === gradientPointerId) {
				const img = imageFromScreen(sp);
				gradientDraft.x1 = img.x;
				gradientDraft.y1 = img.y;
				queueGradientPreview();
			}
			if (gradientDraft && gradientNubDrag !== null && e.pointerId === gradientPointerId) {
				const img = imageFromScreen(sp);
				if (gradientNubDrag === 0) {
					gradientDraft.x0 = img.x;
					gradientDraft.y0 = img.y;
				} else {
					gradientDraft.x1 = img.x;
					gradientDraft.y1 = img.y;
				}
				queueGradientPreview();
			}
			if (cloning && e.pointerId === clonePointerId && cloneEngine) {
				cloneEngine.lineTo(imageFromScreen(sp));
			}
			if (recoloring && e.pointerId === recolorPointerId && recolorEngine) {
				recolorEngine.lineTo(imageFromScreen(sp));
			}
			if (painting && e.pointerId === paintPointerId && engine) {
				engine.lineTo(imageFromScreen(sp));
			}
			if (moving && e.pointerId === movePointerId && moveEngine) {
				if (transformHandle) moveEngine.transformTo(imageFromScreen(sp), e.shiftKey, e.altKey);
				else moveEngine.moveTo(imageFromScreen(sp));
				syncTransformUi();
			}
			if (movingSelection && e.pointerId === moveSelPointerId && moveSelEngine) {
				if (transformHandle) moveSelEngine.transformTo(imageFromScreen(sp), e.shiftKey);
				else moveSelEngine.moveTo(imageFromScreen(sp));
				syncTransformUi();
			}
		if (selecting && e.pointerId === selectPointerId && selStart) {
			const img = imageFromScreen(sp);
			if (get(activeToolId) === 'lasso') {
				const last = lassoPts[lassoPts.length - 1];
				if (!last || Math.hypot(img.x - last.x, img.y - last.y) >= 1) {
					lassoPts.push(img);
				}
			}
			selLastRaw = { x: img.x, y: img.y };
			showSelectDraft(img, e.shiftKey);
		}
		}
		movePointer(sp);
		// After movePointer, so the HUD samples the pixel under the fresh
		// pointer position.
		if (eyedropperArmed) updateProbe();
		if (!doc || !ready) return;
		const image = screenToImage(doc.view, sp.x, sp.y);
		if (image.x >= 0 && image.y >= 0 && image.x < doc.width && image.y < doc.height) {
			updateStatus(doc, { x: image.x, y: image.y });
		} else {
			updateStatus(doc);
		}
	}

	function endPointer(e: PointerEvent) {
		handleEndPointer(e, canvasInput);
	}

	function cancelPointer(e: PointerEvent) {
		handleCancelPointer(e, canvasInput);
	}

	function onDragOver(e: DragEvent) {
		e.preventDefault();
	}
	function onDrop(e: DragEvent) {
		e.preventDefault();
		if (e.dataTransfer?.files?.length) void openFiles(e.dataTransfer.files);
	}

	/**
	 * Native paste (Ctrl+V, or the browser's Edit > Paste): pastes an OS-
	 * clipboard IMAGE as a new layer of the active document — or, with no
	 * document open, as a new tab. Text pastes are ignored (the catcher is
	 * wiped so nothing accumulates in it).
	 */
	/** When the last paste event arrived (see watchNativePaste). */
	let lastPasteEventAt = 0;

	/**
	 * Desktop app: Ctrl+V with an image on the OS clipboard sometimes fires no
	 * paste event at all in WebView2. If none arrives shortly after the key,
	 * read the clipboard image natively.
	 */
	function watchNativePaste(e: KeyboardEvent): void {
		if (!isDesktopApp() || e.defaultPrevented) return;
		const isPaste =
			((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'v' && commandForEvent(e)?.id === 'edit.paste') ||
			(e.shiftKey && e.key === 'Insert');
		if (!isPaste || isTextTarget(e.target) || get(dialog).kind) return;
		// The keyboard handler pasted the internal clipboard itself.
		if (!systemClipboardHasImage() && hasClipboardImage()) return;
		const at = performance.now();
		setTimeout(() => {
			if (lastPasteEventAt < at) void pasteNativeClipboard();
		}, 250);
	}

	/** One Ctrl+V = one paste: the late paste event and the native fallback
	 * (or a second event) arriving for the same key press are dropped. */
	let pasteClaimedAt = -Infinity;
	function claimPaste(): boolean {
		const now = performance.now();
		if (now - pasteClaimedAt < 700) return false;
		pasteClaimedAt = now;
		return true;
	}

	/** Pastes the OS clipboard image read natively (desktop app). */
	async function pasteNativeClipboard(): Promise<void> {
		if (!claimPaste()) return;
		const bitmap = await readClipboardImage();
		if (!bitmap) return;
		if (documentRegistry.active) {
			pasteBitmapAsLayer(bitmap);
			return;
		}
		// No document: open it as a new one, like a pasted file.
		const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
		canvas.getContext('2d')!.drawImage(bitmap, 0, 0);
		bitmap.close();
		const blob = await canvas.convertToBlob({ type: 'image/png' });
		await openFiles([new File([blob], 'Clipboard.png', { type: 'image/png' })]);
	}

	function onPaste(e: ClipboardEvent) {
		lastPasteEventAt = performance.now();
		clearPasteCatcher();
		if (isTextTarget(e.target) || get(dialog).kind) return;
		const items = e.clipboardData?.items;
		if (!items) return;
		const list = Array.from(items);
		// 1) Anything the browser already labels as an image (PNG from
		//    browsers, screenshots, image files, translated DIBs).
		for (const item of list) {
			if (!item.type.startsWith('image/')) continue;
			const file = item.getAsFile();
			if (!file) continue;
			e.preventDefault();
			void pasteClipboardFile(file);
			return;
		}
		// 2) No image and no text: some clipboard managers (Ditto) expose raw
		//    bytes without a usable MIME type. Try decoding those files.
		if (list.some((item) => item.type.startsWith('text/') || item.kind === 'string')) {
			// Desktop app: WebView2 hands over only the HTML of a picture
			// copied in a browser — read the pixels natively instead.
			if (isDesktopApp()) void pasteNativeClipboard();
			return;
		}
		for (const item of list) {
			if (item.kind !== 'file') continue;
			const file = item.getAsFile();
			if (!file) continue;
			e.preventDefault();
			void pasteClipboardFile(file);
			return;
		}
	}

	async function pasteClipboardFile(file: File): Promise<void> {
		if (!claimPaste()) return;
		if (!documentRegistry.active) {
			await openFiles([file]);
			return;
		}
		try {
			pasteBitmapAsLayer(await decodeClipboardImageBlob(file));
		} catch {
			showNotice(m.could_not_paste_the_clipboard_image(), 'error');
		}
	}

	function measure() {
		if (!ready) return;
		const w = Math.max(1, Math.round(host.clientWidth));
		const h = Math.max(1, Math.round(host.clientHeight));
		const renderer = getEditorRenderer();
		// Views move with the drawing buffer, not with the element: the buffer
		// resize is throttled, and until it lands the old-size canvas stays
		// centred in the host (see the markup), so the picture stays put.
		renderer.resize(w, h, (width, height) => {
			const to = { width, height };
			if (lastSize && (width !== lastSize.width || height !== lastSize.height)) {
				for (const doc of documentRegistry.all) {
					doc.view = viewAfterResize(doc.view, doc.width, doc.height, lastSize, to);
				}
			}
			lastSize = to;
			renderer.refreshActiveView();
		});
	}
	/** Drawing-buffer size at the previous resize — views follow size changes. */
	let lastSize: { width: number; height: number } | null = null;

	onMount(() => {
		let alive = true;
		const disposers: Array<() => void> = [];
		let sessionHandle: SessionPersistence | null = null;

		const attach = () => {
			ready = true;
			measure();

			// Own the focus so image pastes reach us — including via the
			// browser's own Edit > Paste menu item, which targets whatever has
			// focus. Whenever focus falls back to <body> we take it again; a
			// real input (text tool, dialogs) keeps it.
			registerPasteCatcher(pasteCatcherEl);
			focusPasteCatcher();
			// …but NOT while the user is working inside a dialog. Clicking
			// non-focusable dialog content (an error message, a label) drops
			// focus to <body>, and re-taking it moves the caret into the paste
			// catcher — which COLLAPSES the text selection the user is dragging.
			// That is why no text in any dialog could be selected/copied.
			// The origin of the gesture decides: inside `.m-dialog` we stand
			// down for as long as that dialog is open.
			let pointerInDialog = false;
			const notePointerOrigin = (e: PointerEvent) => {
				const el = e.target as Element | null;
				pointerInDialog = !!el?.closest?.('.m-dialog');
			};
			const idle = () =>
				setTimeout(() => {
					if (pointerInDialog && document.querySelector('.m-dialog')) return;
					// Phone font sheet: focusing the draft would open the keyboard over it.
					if (document.querySelector('.fontdrop-sheet .m-sheet.on')) return;
					// With a text draft open, typing belongs to the draft: after
					// clicking e.g. Bold/Italic in the toolbar, focus goes back to
					// it. Real inputs (font size, font search) keep their focus.
					if (textDraft && textAreaEl) {
						const a = document.activeElement as HTMLElement | null;
						const typingElsewhere =
							!!a && a !== textAreaEl && a !== pasteCatcherEl &&
							(a.tagName === 'INPUT' || a.tagName === 'TEXTAREA' || a.tagName === 'SELECT' || a.isContentEditable);
						if (!typingElsewhere && a !== textAreaEl) textAreaEl.focus({ preventScroll: true });
						return;
					}
					focusPasteCatcher();
				}, 0);
			const onWindowFocus = () => {
				if (textDraft) textAreaEl?.focus();
				else focusPasteCatcher();
			};
			// An open text draft owns the keyboard. Font activation for the
			// text tool (Local Font Access) can blur/refocus the window, and the
			// catcher's re-grab then swallowed every typed key — the text
			// "never appeared". Whatever moves focus into the catcher while a
			// draft is open, hand it straight back to the draft.
			const onFocusIn = (e: FocusEvent) => {
				if (textDraft && textAreaEl && e.target === pasteCatcherEl) {
					queueMicrotask(() => textAreaEl?.focus({ preventScroll: true }));
				}
			};
			document.addEventListener('focusin', onFocusIn, true);
			disposers.push(() => document.removeEventListener('focusin', onFocusIn, true));
			document.addEventListener('pointerdown', notePointerOrigin, true);
			document.addEventListener('focusout', idle);
			// Clicks too: closing a dialog removes the focused node, which
			// drops focus to <body> without firing 'focusout'.
			document.addEventListener('click', idle, true);
			window.addEventListener('focus', onWindowFocus);
			disposers.push(() => {
				document.removeEventListener('pointerdown', notePointerOrigin, true);
				document.removeEventListener('focusout', idle);
				document.removeEventListener('click', idle, true);
				window.removeEventListener('focus', onWindowFocus);
				registerPasteCatcher(null);
			});

			const ro = new ResizeObserver(() => measure());
			ro.observe(host);
			disposers.push(() => ro.disconnect());

			disposers.push(
				documentRegistry.events.on(RegistryEvents.active, () => {
					updateStatus(documentRegistry.active);
					// A float belongs to its document — switching docs resets it
					// even when staying on the move tool.
					if (moveEngine?.floating) moveEngine.cancel();
					updateArmed();
				})
			);
			disposers.push(
				documentRegistry.events.on(RegistryEvents.changed, () => {
					updateStatus(documentRegistry.active);
					syncTransformUi();
					// Another layer was selected (layers panel) while a text draft
					// is open: keep the typed text (an empty draft is dropped) and
					// leave the clicked layer selected — its text frame then shows.
					const doc = documentRegistry.active;
					if (textDraft && doc && committingText === 0 && doc.activeLayerId !== textDraft.ownerLayerId) {
						void commitTextDraft(false);
					}
				})
			);
			const unTool = activeToolId.subscribe((tool) => {
				// Pinta / Paint.NET: leaving Move Selected Pixels places
				// the floating pixels (a paste included).
				if (tool !== 'move-pixels' && moveEngine?.floating) dropMoveTransform();
				selectAllForHandleMode();
				updateArmed();
				syncTransformUi();
			});
			const unSize = brushSize.subscribe(() => refreshRing());
			// Polygon-lasso options strip → finish/cancel requests.
			const unPoly = polygonAction.subscribe((a) => {
				if (!a) return;
				if (a === 'finish') finishPolygon();
				else cancelPolygon();
				polygonAction.set(null);
			});
			// Text-tool options strip → commit/cancel requests.
			const unText = textAction.subscribe((a) => {
				if (!a) return;
				if (a === 'commit') void commitTextDraft();
				else cancelTextDraft();
				textAction.set(null);
			});
			// Line-tool options strip → commit/cancel requests.
			const unLine = lineAction.subscribe((a) => {
				if (!a) return;
				if (a === 'commit') finishLineDraft();
				else cancelLineDraft();
				lineAction.set(null);
			});
			// Gradient options strip → commit/cancel requests.
			const unGradient = gradientAction.subscribe((a) => {
				if (!a) return;
				if (a === 'commit') finishGradientDraft();
				else cancelGradientDraft();
				gradientAction.set(null);
			});
			// Gradient inputs (mode, repeat, colours) live-update the preview
			// mid-edit (get() alone would not subscribe).
			const unGradientLive = [gradientMode, gradientRepeat, foregroundColor, backgroundColor].map((store) =>
				store.subscribe(() => {
					if (gradientDraft) queueGradientPreview();
				})
			);
			// Options strip → Apply / Cancel the floating transform.
			// Paint.NET paste: Ctrl+V floats the image over the active layer
			// with Move Selected Pixels (see clipboardService.pasteAt).
			registerPasteFloat((surfaceId, rect, hooks) => {
				const code = toolCodeOrLoad();
				if (!code) {
					getEditorRenderer().surfaces.dispose(surfaceId);
					return false;
				}
				if (moveEngine?.floating) moveEngine.drop();
				if (!moveEngine) moveEngine = new code.MoveEngine(getEditorRenderer());
				activeToolId.set('move-pixels');
				moveEngine.setMode(get(moveToolMode));
				const ok = moveEngine.beginPaste(surfaceId, rect, hooks);
				syncTransformUi();
				return ok;
			});
			disposers.push(() => registerPasteFloat(null));
			// The move engine lives in the lazily loaded tool code — have it
			// ready before the first paste.
			void loadToolCode().catch(() => {});
			const unMoveAction = moveTransformAction.subscribe((a) => {
				if (!a) return;
				if (a === 'apply') dropMoveTransform();
				else cancelMoveTransform();
				moveTransformAction.set(null);
			});
			// Move sub-mode (move / rotate / distort) → move engine (also
			// applied when the engine is created later).
			const unMoveMode = moveToolMode.subscribe((v) => {
			moveEngine?.setMode(v);
			selectAllForHandleMode();
			// The handles (rotate) and the corner draggers (distort) are derived
			// from the sub-mode, so switching it must redraw the overlay even
			// when nothing is floating yet (syncTransformUi bumps the revision).
			syncTransformUi();
		});
			disposers.push(
				unTool,
				unSize,
				unPoly,
				unText,
				unLine,
				unGradient,
				...unGradientLive,
				unMoveMode,
				unMoveAction
			);

			const onEnter = () => {
				pointerInside = true;
				syncTransformUi();
			};
			const onLeave = () => {
				pointerInside = false;
				zoomRightHeld = false;
				polyLastClient = null;
				clearProbe();
				// Drop the stale pointer position, otherwise the "mouse" read-out
				// keeps claiming the pointer sits on the last pixel it touched.
				// Skipped mid-drag: pointer capture keeps feeding moves after the
				// pointer has left the host, and blanking it there would flicker.
				if (!selecting && !moving && !panning) {
					statusBar.update((s) => ({ ...s, cursorX: null, cursorY: null }));
				}
			};

			// Touch gestures run in the CAPTURE phase, before any tool sees
			// the event (registered first, so they also win at-target).
			host.addEventListener('pointerdown', onTouchDownCapture, true);
			host.addEventListener('pointermove', onTouchMoveCapture, true);
			host.addEventListener('pointerup', onTouchEndCapture, true);
			host.addEventListener('pointercancel', onTouchEndCapture, true);
			// A finger lifted outside the canvas (pointer capture lost) never
			// reaches the host: forget it anyway so it cannot linger as a
			// phantom "first finger".
			const forgetTouch = (e: PointerEvent) => {
				if (e.pointerType !== 'touch' || !touchPoints.has(e.pointerId)) return;
				if (host.contains(e.target as Node)) return; // the host handles its own
				touchPoints.delete(e.pointerId);
				if (firstTouchEvent?.pointerId === e.pointerId) firstTouchEvent = null;
				if (sheetPan?.id === e.pointerId) sheetPan = null;
				gestureLast = gestureSnapshot();
				if (touchPoints.size === 0) touchGestureActive = false;
			};
			window.addEventListener('pointerup', forgetTouch, true);
			window.addEventListener('pointercancel', forgetTouch, true);
			disposers.push(() => {
				host.removeEventListener('pointerdown', onTouchDownCapture, true);
				host.removeEventListener('pointermove', onTouchMoveCapture, true);
				host.removeEventListener('pointerup', onTouchEndCapture, true);
				host.removeEventListener('pointercancel', onTouchEndCapture, true);
				window.removeEventListener('pointerup', forgetTouch, true);
				window.removeEventListener('pointercancel', forgetTouch, true);
			});
			host.addEventListener('wheel', onWheel, { passive: false });
			host.addEventListener('pointerdown', onPointerDown);
			host.addEventListener('pointermove', onPointerMove);
			host.addEventListener('pointerup', endPointer);
			host.addEventListener('pointercancel', cancelPointer);
			host.addEventListener('pointerenter', onEnter);
			host.addEventListener('pointerleave', onLeave);
			host.addEventListener('dragover', onDragOver);
			host.addEventListener('drop', onDrop);
			window.addEventListener('keydown', onKeyDown, true);
			window.addEventListener('keyup', onKeyUp);
			// Space released while the window was unfocused never sends keyup.
			window.addEventListener('blur', onWindowBlur);
			window.addEventListener('paste', onPaste);
			disposers.push(() => {
				clearProbe();
				host.removeEventListener('wheel', onWheel);
				host.removeEventListener('pointerdown', onPointerDown);
				host.removeEventListener('pointermove', onPointerMove);
				host.removeEventListener('pointerup', endPointer);
				host.removeEventListener('pointercancel', cancelPointer);
				host.removeEventListener('pointerenter', onEnter);
				host.removeEventListener('pointerleave', onLeave);
				host.removeEventListener('dragover', onDragOver);
				host.removeEventListener('drop', onDrop);
				window.removeEventListener('keydown', onKeyDown, true);
				window.removeEventListener('keyup', onKeyUp);
				window.removeEventListener('blur', onWindowBlur);
				window.removeEventListener('paste', onPaste);
			});

			updateStatus(documentRegistry.active);
			updateArmed();
			applyCheckerTheme();
		};

		void initEditorRenderer(canvasEl).then(() => {
			if (!alive) return;
			// Prefetch the tool code (its own chunk) now that the canvas is up,
			// so it is ready long before the first stroke.
			void loadToolCode().catch((err) => console.error('[tools] failed to load tool code:', err));
			attach();
			sessionHandle = startSessionPersistence();
			void restoreSession();
		});

		return () => {
			alive = false;
			stopPolyEdgePan();
			sessionHandle?.stop();
			for (const d of disposers) d();
		};
	});
</script>

<div
	bind:this={host}
	class="relative h-full w-full overflow-hidden select-none"
	style="touch-action: none; {cursorCss}"
>
	<!-- Centred, not pinned top-left: Pixi gives the canvas a fixed CSS size,
	which lags the host by up to one resize throttle while the window is
	dragged; centred, the picture stays still instead of jumping. -->
	<canvas
		bind:this={canvasEl}
		class="absolute block h-full w-full"
		style="touch-action:none; left:50%; top:50%; transform:translate(-50%, -50%);"
	></canvas>
	<!-- Chrome emits a 'paste' event for IMAGE clipboard content ONLY when an
	editable element holds focus. This offscreen textarea is that element; see
	./pasteCatcher.ts -->
	<textarea
		bind:this={pasteCatcherEl}
		tabindex="-1"
		aria-label={m.paste_target_ctrl_v_pastes_an_image()}
		rows="1"
		spellcheck="false"
		autocomplete="off"
		autocapitalize="off"
		inputmode="none"
		oninput={clearPasteCatcher}
		style="position:absolute;left:0;top:0;width:1px;height:1px;margin:0;padding:0;border:0;outline:none;resize:none;overflow:hidden;opacity:0;z-index:-1;color:transparent;background:transparent;"
	></textarea>
	{#if shapeDraft && documentRegistry.active}
		{@const act = documentRegistry.active}
		<ShapePreview draft={shapeDraft} view={act.view} />
	{/if}
	{#each pendingTexts as pending (pending.id)}
		<!-- Committed text while its layer is still being rendered (font
		     loading); same geometry as the editor it came from. -->
		<div class="text-draft text-pending pointer-events-none absolute z-30" style={pending.style} aria-hidden="true">{pending.text}</div>
	{/each}
	{#if textDraft}
		{@const td = textDraft}
		<div
			class="text-nub absolute z-40"
			style="left:{td.sx - 5}px; top:{td.sy - 5}px;"
			title={m.drag_to_move_the_text()}
			onpointerdown={onTextNubDown}
		></div>
		<textarea
			bind:this={textAreaEl}
			bind:value={textValue}
			class="text-draft select-text absolute z-30"
			style="left:{td.sx}px; top:{td.sy}px; color:{rgbaToCss($foregroundColor)}; font-family:'{$textFontFamily}', sans-serif; font-size:{$textFontSize * td.zoom}px; font-weight:{$textBold ? 'bold' : 'normal'}; -webkit-text-stroke:{textBoldStroke * td.zoom}px currentColor; font-style:{$textItalic ? 'italic' : 'normal'}; text-align:{$textAlign}; text-decoration:{$textUnderline && $textStrike ? 'underline line-through' : $textUnderline ? 'underline' : $textStrike ? 'line-through' : 'none'}; line-height:1;"
			rows={1}
			spellcheck={false}
			placeholder={m.type_here()}
			oninput={(e) => {
				// Free typing: grow with the content instead of jailing it in a
				// fixed box (width follows the longest line, height the lines).
				const el = e.currentTarget as HTMLTextAreaElement;
				el.style.height = 'auto';
				el.style.height = `${el.scrollHeight}px`;
			}}
			onkeydown={(e) => {
				if (e.key === 'Escape') {
					e.preventDefault();
					e.stopPropagation();
					cancelTextDraft();
				} else if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
					e.preventDefault();
					e.stopPropagation();
					commitTextDraft();
				} else {
					e.stopPropagation();
				}
			}}
		></textarea>
	{/if}
	{#if lineDraft && documentRegistry.active}
		{@const act = documentRegistry.active}
		{@const ld = lineDraft}
		{@const lq0 = imageToScreen(act.view, ld.p0.x, ld.p0.y)}
		{@const lq1 = imageToScreen(act.view, ld.p1.x, ld.p1.y)}
		{@const lq2 = imageToScreen(act.view, ld.p2.x, ld.p2.y)}
		{@const lq3 = imageToScreen(act.view, ld.p3.x, ld.p3.y)}
		<LinePreview draft={lineDraft} view={act.view} />
		{#each [lq0, lq1, lq2, lq3] as q, i (i)}
			<div
				class="line-nub absolute z-40"
				class:line-ctrl={i === 1 || i === 2}
				style="left:{q.x - 7}px; top:{q.y - 7}px;"
				title={i === 0 ? m.start_point() : i === 3 ? m.end_point() : m.control_point()}
				onpointerdown={(e) => onLineNubDown(e, i as 0 | 1 | 2 | 3)}
			></div>
		{/each}
	{/if}
	{#if $pixelGrid}<PixelGrid />{/if}
	{#if $pluginHandles}<PluginHandles />{/if}
	{#if gradientDraft && documentRegistry.active}
		{@const gd = gradientDraft}
		{@const gdoc = documentRegistry.active}
		{@const gq0 = imageToScreen(gdoc.view, gd.x0, gd.y0)}
		{@const gq1 = imageToScreen(gdoc.view, gd.x1, gd.y1)}
		{#each [gq0, gq1] as q, i (i)}
			<div
				class="line-nub absolute z-40"
				style="left:{q.x - 7}px; top:{q.y - 7}px;"
				title={i === 0 ? m.gradient_start_foreground() : m.gradient_end_background()}
				onpointerdown={(e) => onGradientNubDown(e, i as 0 | 1)}
			></div>
		{/each}
	{/if}
	{#if showRing}
		<div
			class="brush-preview-ring pointer-events-none absolute z-10"
			style="left:{pointerX - ringR}px; top:{pointerY - ringR}px; width:{ringR * 2}px; height:{ringR * 2}px;"
		></div>
		{#if $activeToolId === 'eraser' && $eraserMode === 'smart'}
			<!-- Smart eraser: the centre is where the colour to remove is sampled
			     (what is surely background), so it is marked with a plus — also
			     while erasing. -->
			<svg
				class="pointer-events-none absolute z-10"
				style="left:{pointerX - 7}px; top:{pointerY - 7}px;"
				width="14"
				height="14"
				viewBox="0 0 14 14"
				aria-hidden="true"
			>
				<path d="M7 1v12M1 7h12" stroke="#000" stroke-opacity="0.7" stroke-width="3" stroke-linecap="square" />
				<path d="M7 1.5v11M1.5 7h11" stroke="#fff" stroke-width="1" />
			</svg>
		{/if}
	{/if}
	{#if sourceMarker}
		<div
			class="clone-source-ring pointer-events-none absolute z-10"
			style="left:{sourceMarker.x - sourceMarker.r}px; top:{sourceMarker.y - sourceMarker.r}px; width:{sourceMarker.r * 2}px; height:{sourceMarker.r * 2}px;"
		></div>
	{/if}
	<!-- Color Picker: live RGB / alpha readout of the pixel under the pointer -->
	{#if eyedropperArmed && pointerInside}
		<ColorProbeHud x={pointerX} y={pointerY} hostW={host.clientWidth} hostH={host.clientHeight} color={probeColor} />
	{/if}
	{#each visibleTransformPoints() as point}
		<div
			class="pointer-events-none absolute z-20 box-border border border-white bg-(--accent) shadow-[0_0_0_1px_var(--accent-lo)]"
			class:rounded-full={point.handle === 'pivot' || point.handle === 'rotate'}
			style="left:{point.sx - (point.handle === 'pivot' || point.handle === 'rotate' ? 5 : 4)}px; top:{point.sy - (point.handle === 'pivot' || point.handle === 'rotate' ? 5 : 4)}px; width:{point.handle === 'pivot' || point.handle === 'rotate' ? 10 : 8}px; height:{point.handle === 'pivot' || point.handle === 'rotate' ? 10 : 8}px;"
		></div>
	{/each}
	<!-- Warp sub-mode: the 4×4 control grid -->
	{#if warpNetLines}
		<svg class="pointer-events-none absolute inset-0 z-20 h-full w-full">
			<path d={warpNetLines} fill="none" stroke="#000" stroke-opacity="0.55" stroke-width="2.5" />
			<path d={warpNetLines} fill="none" stroke="#7cc4ff" stroke-width="1" />
		</svg>
	{/if}
	<!-- Rotate sub-mode: flat rotation handles (green tip line, blue turn
	     line, red spin circle) -->
	{#if rotateRingPaths.length}
		<svg class="pointer-events-none absolute inset-0 z-20 h-full w-full">
			{#each rotateRingPaths as ring (ring.axis)}
				<path
					d={ring.d}
					fill="none"
					stroke={AXIS_COLORS[ring.axis]}
					stroke-width="5"
					stroke-opacity="1"
					stroke-linecap="round"
					stroke-linejoin="round"
				/>
			{/each}
		</svg>
	{/if}
</div>
