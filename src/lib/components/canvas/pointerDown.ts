// Layer: components -> pointer-down routing. The canvas routes a pointer-down
// to exactly one tool/gesture (pan, zoom, selection, move, paint, ...). Pure
// over a caller-supplied API object; the armed-state checks are computed here
// from the active tool + open document instead of mirroring component flags.
import { m } from '../../i18n';
import { get } from 'svelte/store';
import type { Point } from '../../core/geometry';
import { rgbaToHex, rgbaToHexA, type RGBA } from '../../core/color';
import { documentRegistry } from '../../core/document/registry';
import type { ImageDocument } from '../../core/document/ImageDocument';
import { getEditorRenderer } from '../../render/EditorRenderer';
import { zoomBy } from '../../render/Viewport';
import { logTransformDebug } from '../../render/transformDebug';
import { sampleCompositeColorAt, sampleLayerColorAt } from '../../render/eyedropper';
import type { MoveEngine, TransformHandle } from '../../render/MoveEngine';
import type { MoveSelectionEngine } from '../../render/MoveSelectionEngine';
import type { BrushEngine } from '../../render/BrushEngine';
import type { ToneWarpEngine } from '../../render/ToneWarpEngine';
import type { CloneEngine } from '../../render/CloneEngine';
import type { RecolorEngine } from '../../render/RecolorEngine';
import { finishFloatingMove } from '../../state/moveTransform';
import {
	activeToolId,
	antiAliasMode,
	backgroundColor,
	brushHardness,
	brushOpacity,
	brushSize,
	brushSpacing,
	foregroundColor,
	moveToolMode,
	selectionMode,
	showNotice,
	showToast,
	brushMode,
	brushExposure,
	brushWarpStrength,
	brushExposureShadows,
	brushExposureMidtones,
	brushExposureHighlights,
	brushExposureBlend,
	brushWarpMode
} from '../../state/ui';
import { cloneHardness, cloneMode, cloneOpacity, cloneSize, cloneSource, cloneStrokeOffset } from '../../state/clone';
import { eraserMode, eraserTolerance } from '../../state/eraser';
import type { SmartEraserEngine } from '../../render/SmartEraserEngine';
import { recolorHardness, recolorOpacity, recolorSize, recolorTolerance } from '../../state/recolor';
import { eyedropperCopyHex, eyedropperIncludeAlpha, eyedropperSampleMode } from '../../state/eyedropper';
import { toolCodeOrLoad } from './toolEngines';
import { deselect, selectAll } from '../../services/selectionService';
import { convertTextToRaster } from '../../services/textService';
import { openDialog } from '../../services/dialogService';
import { pluginHandles } from '../../state/pluginHandles';
import { isTextTarget } from './keyboard';
import { selectionToolKind, type PointerApi } from './pointerRelease';
import { EYEDROPPER, KIND, PAINT_TOOLS, SELECT_TOOLS } from './tools';

export interface ShapeDraftState {
	startX: number;
	startY: number;
	curX: number;
	curY: number;
	swap: boolean;
}
export interface LineDraftState {
	p0: Point;
	p1: Point;
	p2: Point;
	p3: Point;
	swap: boolean;
	drawing: boolean;
}
export interface GradientDraftState {
	x0: number;
	y0: number;
	x1: number;
	y1: number;
	swap: boolean;
	drawing: boolean;
}

export interface PointerDownApi extends PointerApi {
	// engine accessors widened to the full engine surface this router drives
	// (PointerApi narrows them to just what the release handlers need).
	cloneEngine(): CloneEngine | null;
	recolorEngine(): RecolorEngine | null;
	brushEngine(): BrushEngine | null;
	moveEngine(): MoveEngine | null;
	moveSelEngine(): MoveSelectionEngine | null;
	// reads
	spaceHeld(): boolean;
	textDraft(): boolean;
	getLastTransformClick(): { handle: TransformHandle | null; time: number };
	// writes
	setPanStart(v: Point): void;
	setPanStartView(v: { panX: number; panY: number }): void;
	setSelDownClient(v: Point): void;
	setDragMode(v: 'replace' | 'add' | 'subtract'): void;
	setTransformHandle(v: TransformHandle | null): void;
	setLastTransformClick(v: { handle: TransformHandle | null; time: number }): void;
	setShapeDraft(v: ShapeDraftState | null): void;
	setShapePointerId(v: number): void;
	setLineDraft(v: LineDraftState | null): void;
	setLinePointerId(v: number): void;
	setGradientDraft(v: GradientDraftState | null): void;
	setGradientPointerId(v: number): void;
	setCloneEngine(v: CloneEngine | null): void;
	setRecolorEngine(v: RecolorEngine | null): void;
	setBrushEngine(v: BrushEngine | null): void;
	setMoveEngine(v: MoveEngine | null): void;
	setMoveSelEngine(v: MoveSelectionEngine | null): void;
	// conversions / capture
	toScreen(e: { clientX: number; clientY: number }): Point;
	capture(e: PointerEvent): void;
	// actions delegated to the host
	movePointer(sp: Point): void;
	updateStatus(doc?: ImageDocument, cursor?: Point): void;
	refreshRing(): void;
	commitTextDraft(): void;
	openTextDraft(e: PointerEvent): void;
	polyClick(e: PointerEvent): void;
	transformHandleAt(img: Point): TransformHandle | null;
	beginTransformDrag(e: PointerEvent, img: Point, handle: TransformHandle): void;
	resetPivotToCenter(): void;
	startMoveDrag(e: PointerEvent, img: Point): void;
	lineNubPoint(i: number): Point;
	gradientEndPoint(i: number): Point;
	finishLineDraft(): void;
	finishGradientDraft(): void;
}

export function handlePointerDown(e: PointerEvent, a: PointerDownApi): void {
	if (!a.ready()) return;
	// Clicks inside the text-draft editor belong to the textarea.
	if (isTextTarget(e.target)) return;
	// A plugin's points are dragged by their own element.
	if (e.button === 0 && !a.spaceHeld() && e.target instanceof Element && e.target.closest('.plugin-handle')) return;
	a.movePointer(a.toScreen(e));
	const tool = get(activeToolId);
	const hasDoc = !!documentRegistry.active;
	const wantsPan = e.button === 1 || (e.button === 0 && (a.spaceHeld() || (tool === 'pan' && hasDoc)));
	if (wantsPan) {
		// Panning would orphan the text-draft overlay — commit it first.
		if (a.textDraft()) void a.commitTextDraft();
		if (a.shapeDraft()) a.cancelShapeDraft();
		if (a.lineDraft()) a.cancelLineDraft();
		if (a.gradientDraft()) a.cancelGradientDraft();
		e.preventDefault();
		const doc = documentRegistry.active;
		if (!doc) return;
		a.setPanning(true);
		a.setPanPointerId(e.pointerId);
		a.setPanStart({ x: e.clientX, y: e.clientY });
		a.setPanStartView({ panX: doc.view.panX, panY: doc.view.panY });
		a.capture(e);
		return;
	}
	// Zoom tool: left click zooms in (×1.5), right click zooms out (÷1.5),
	// anchored at the pointer so the image pixel under the cursor stays put.
	if (tool === 'zoom' && hasDoc && (e.button === 0 || e.button === 2)) {
		e.preventDefault();
		if (e.button === 2) a.setZoomRightHeld(true);
		const doc = documentRegistry.active;
		if (!doc || !a.ready()) return;
		const anchor = a.toScreen(e);
		const factor = e.button === 0 ? 1.5 : 1 / 1.5;
		doc.view = zoomBy(doc.view, anchor, factor);
		getEditorRenderer().refreshActiveView();
		a.syncTransformUi();
		a.updateStatus(doc);
		a.refreshRing();
		return;
	}
	// While a plugin shows points, a click next to one must not draw.
	if (get(pluginHandles)) return;
	// Text tool: a click places the editing nub (committing any open draft
	// first, Paint.NET behaviour). Space-pan and the zoom tool above still
	// take precedence. The draft's own drag nub is handled separately.
	if (tool === 'text' && (e.button === 0 || e.button === 2)) {
		if (e.target instanceof HTMLElement && e.target.closest('.text-nub')) return;
		e.preventDefault();
		a.openTextDraft(e);
		return;
	}
	// Polygon lasso: clicks place vertices (left = chosen mode with
	// Ctrl/Shift = add, Alt = subtract; right button always subtracts);
	// a double-click finishes the polygon.
	if ((e.button === 0 || e.button === 2) && SELECT_TOOLS.has(tool) && hasDoc && tool === 'select-poly') {
		e.preventDefault();
		a.polyClick(e);
		return;
	}
	// Selection tools: a LEFT drag selects with the chosen mode (Ctrl or
	// Shift = add, Alt = subtract, else the options-strip mode); a RIGHT-button
	// drag always subtracts. The draft outline is shown live and committed on
	// pointer-up.
	if ((e.button === 0 || e.button === 2) && SELECT_TOOLS.has(tool) && hasDoc && selectionToolKind()) {
		// A new marquee replaces the selection — a floating transform cannot
		// survive that (reset rule: only Apply keeps it).
		finishFloatingMove();
		a.setDragMode(e.button === 2 || e.altKey ? 'subtract' : e.ctrlKey || e.shiftKey ? 'add' : get(selectionMode));
		console.log('[editor] pointerdown: selection tool', tool, 'kind', selectionToolKind(), 'mode', get(selectionMode));
		e.preventDefault();
		a.setSelecting(true);
		a.setSelectPointerId(e.pointerId);
		a.setSelDownClient({ x: e.clientX, y: e.clientY });
		a.setSelStart(clampImage(a.toImage(e)));
		// The lasso keeps its real start point (off-canvas too); the selection
		// service cuts the finished shape at the canvas edge.
		a.setLassoPts([a.toImage(e)]);
		a.capture(e);
		getEditorRenderer().previewSelectionOutline(null, false);
		return;
	}
	// Move tool, Paint.NET style: the first press lifts the selection content
	// into a floating preview; every further press — inside or outside the
	// selection — drags it on. The float is only committed by deselect /
	// Enter / Escape / another action (a press outside used to commit it, and
	// the next drag then cut a hole where it had been stamped).
	if (e.button === 0 && tool === 'move-pixels' && hasDoc) {
		e.preventDefault();
		const img = a.toImage(e);
		let moveEngine = a.moveEngine();
		if (!moveEngine) {
			const code = toolCodeOrLoad();
			if (!code) return;
			moveEngine = new code.MoveEngine(getEditorRenderer());
			moveEngine.setMode(get(moveToolMode));
			a.setMoveEngine(moveEngine);
		}
		// Refresh the handle geometry before hit-testing. The engine is
		// authoritative while a floating selection is being transformed.
		a.syncTransformUi();
		const handle = a.transformHandleAt(img);
		logTransformDebug('canvas.pointerdown', {
			pointer: img,
			handle,
			floating: moveEngine.floating,
			transform: moveEngine.transformState
		});
		const now = performance.now();
		if (handle === 'pivot' && a.getLastTransformClick().handle === 'pivot' && now - a.getLastTransformClick().time < 400) {
			a.resetPivotToCenter();
			a.setLastTransformClick({ handle: null, time: 0 });
			return;
		}
		a.setLastTransformClick({ handle, time: now });
		if (moveEngine.floating) {
			if (handle) a.beginTransformDrag(e, img, handle);
			else a.startMoveDrag(e, img);
			return;
		}
		const mdoc = documentRegistry.active;
		if (!mdoc) return;
		// Nothing selected: move the whole layer (Paint.NET) — select all, lift.
		if (!mdoc.selection.active && !selectAll()) return;
		if (moveEngine.begin() === 'ok') a.beginTransformDrag(e, img, handle ?? 'move');
		return;
	}
	// Move-Selection tool: drags the SELECTION (mask + outline), NOT the
	// pixels. Click outside a live selection drops the selection (Paint.NET
	// behaviour). Click inside arms a drag — release commits the move.
	if (e.button === 0 && tool === 'move-selection' && hasDoc) {
		e.preventDefault();
		const doc = documentRegistry.active;
		if (!doc) return;
		if (!doc.selection.active) {
			showNotice(m.draw_a_selection_first());
			return;
		}
		if (!a.moveSelEngine()) {
			const code = toolCodeOrLoad();
			if (!code) return;
			a.setMoveSelEngine(new code.MoveSelectionEngine(getEditorRenderer()));
		}
		const moveSelEngine = a.moveSelEngine()!;
		const img = a.toImage(e);
		// A pixels float cannot survive a selection drag — reset it first.
		finishFloatingMove();
		if (moveSelEngine.begin(img)) {
			a.syncTransformUi();
			const handle = a.transformHandleAt(img);
			logTransformDebug('canvas.selectionPointerdown', {
				pointer: img,
				handle,
				transform: moveSelEngine.transformState
			});
			a.setTransformHandle(handle);
			if (handle) moveSelEngine.beginTransform(handle, img);
			a.setMovingSelection(true);
			a.setMoveSelPointerId(e.pointerId);
			a.capture(e);
		} else {
			// No usable selection (e.g. mask surface is missing): drop it.
			deselect();
		}
		return;
	}
	// Any other tool/action first drops a floating selection (Paint.NET
	// behaviour): the content is stamped at its current position.
	if (a.moveEngine()?.floating) a.moveEngine()!.drop();
	// Paint with the LEFT button in the foreground colour and with the RIGHT
	// button in the background colour (Paint.NET behaviour). Right-button
	// painting also suppresses the context menu (preventDefault + the
	// App-level oncontextmenu guard), so it never interrupts a stroke.
	if (tool === EYEDROPPER) {
		// Eyedropper stays active (Paint.NET behaviour): left click samples
		// into the foreground slot, right click into the background slot.
		if (e.button !== 0 && e.button !== 2) return;
		e.preventDefault();
		const img = a.toImage(e);
		const doc = documentRegistry.active;
		if (!doc || img.x < 0 || img.y < 0 || img.x >= doc.width || img.y >= doc.height) {
			showNotice(m.outside_canvas());
			return;
		}
		const sampled =
			get(eyedropperSampleMode) === 'layer' && doc.activeLayer
				? sampleLayerColorAt(getEditorRenderer(), doc, doc.activeLayer, img.x, img.y)
				: sampleCompositeColorAt(getEditorRenderer(), doc, img.x, img.y);
		if (!sampled) {
			showNotice(m.could_not_sample_colour(), 'error');
			return;
		}
		// Hex carries the alpha byte only when the eyedropper's include-alpha
		// toggle is on (#RRGGBBAA vs #RRGGBB).
		const hexOf = (c: RGBA) =>
			get(eyedropperIncludeAlpha) ? rgbaToHexA(c) : rgbaToHex(c);
		if (e.button === 2) {
			backgroundColor.set(sampled);
			showNotice(m.background({ sampled: hexOf(sampled) }));
		} else {
			foregroundColor.set(sampled);
			showNotice(m.foreground({ sampled: hexOf(sampled) }));
		}
		if (get(eyedropperCopyHex)) {
			const hex = hexOf(sampled);
			if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
				navigator.clipboard
					.writeText(hex)
					.catch(() => showNotice(m.could_not_copy_to_clipboard(), 'error'));
			}
		}
		return;
	}
	// Paint bucket: left click fills with the foreground colour, right click
	// with the background colour (Paint.NET behaviour). The tool stays active;
	// tolerance + contiguous/global come from the options strip.
	if (tool === 'bucket' && (e.button === 0 || e.button === 2)) {
		e.preventDefault();
		const code = toolCodeOrLoad();
		if (!code) return;
		const img = a.toImage(e);
		const result = code.applyFill(img.x, img.y, e.button === 2 ? get(backgroundColor) : get(foregroundColor));
		if (result === 'out-of-bounds') showNotice(m.outside_canvas());
		else if (result === 'outside-selection') showNotice(m.outside_the_selection(), 'error');
		else if (result === 'transparent') showNotice(m.fill_colour_is_fully_transparent(), 'error');
		else if (result === 'failed') showNotice(m.nothing_to_fill(), 'error');
		return;
	}
	// Magic wand: same flood region as the bucket (tolerance + contiguous/global
	// from the options strip), committed as a selection. Modifier behaviour
	// mirrors the other selection tools (Ctrl/Shift = add, Alt = subtract, right
	// button always subtracts).
	if (tool === 'wand' && (e.button === 0 || e.button === 2)) {
		e.preventDefault();
		const img = a.toImage(e);
		const selMode = e.button === 2 || e.altKey ? 'subtract' : e.ctrlKey || e.shiftKey ? 'add' : get(selectionMode);
		const code = toolCodeOrLoad();
		if (!code) return;
		const result = code.applyWandSelection(img.x, img.y, selMode);
		if (result === 'out-of-bounds') showNotice(m.outside_canvas());
		else if (result === 'empty') showNotice(m.no_matching_pixels(), 'error');
		else if (result === 'no-selection') showNotice(m.nothing_to_subtract_from(), 'error');
		else if (result === 'failed') showNotice(m.could_not_select(), 'error');
		return;
	}
	// Shapes tool: drag defines the bounding box (any direction); release
	// rasterises. Right-button drag swaps outline/fill colours.
	if (tool === 'shape' && (e.button === 0 || e.button === 2)) {
		e.preventDefault();
		const img = a.toImage(e);
		a.setShapeDraft({ startX: img.x, startY: img.y, curX: img.x, curY: img.y, swap: e.button === 2 });
		a.setShapePointerId(e.pointerId);
		a.capture(e);
		return;
	}
	// Line tool: a drag draws straight (controls follow); release keeps 4
	// editable nubs. A click elsewhere commits the open line first.
	if (tool === 'line' && (e.button === 0 || e.button === 2)) {
		if (e.target instanceof HTMLElement && e.target.closest('.line-nub')) return;
		e.preventDefault();
		const doc = documentRegistry.active;
		if (!doc) return;
		const sp = a.toScreen(e);
		// Forgiving grab: landing near a nub drags it instead of committing +
		// restarting (easy to miss the 1xpx nub).
		if (a.lineDraft() && !a.lineDrawing()) {
			const pts = [0, 1, 2, 3].map((i) => a.lineNubPoint(i));
			let best = -1;
			let bestDist = 14;
			for (let idx = 0; idx < pts.length; idx++) {
				const d = Math.hypot(sp.x - pts[idx].x, sp.y - pts[idx].y);
				if (d <= bestDist) {
					bestDist = d;
					best = idx;
				}
			}
			if (best >= 0) {
				a.setLineNubDrag(best as 0 | 1 | 2 | 3);
				a.setLinePointerId(e.pointerId);
				a.capture(e);
				console.info('[line]', `grab nub ${best} near canvas`);
				return;
			}
		}
		if (a.lineDraft()) a.finishLineDraft();
		const img = a.toImage(e);
		const pt = { x: img.x, y: img.y };
		a.setLineDraft({ p0: pt, p1: { ...pt }, p2: { ...pt }, p3: { ...pt }, swap: e.button === 2, drawing: true });
		a.setLinePointerId(e.pointerId);
		a.capture(e);
		return;
	}
	// Clone stamp: Alt+click sets the source anchor, otherwise a stroke stamps
	// the source with an aligned offset.
	if (tool === 'clone-stamp' && (e.button === 0 || e.button === 2)) {
		e.preventDefault();
		if (!a.cloneEngine()) {
			const code = toolCodeOrLoad();
			if (!code) return;
			a.setCloneEngine(new code.CloneEngine(getEditorRenderer()));
		}
		const cloneEngine = a.cloneEngine()!;
		const img = a.toImage(e);
		const mode = get(cloneMode);
		const touch = e.pointerType === 'touch' || e.pointerType === 'pen';
		const setSourceAt = (p: Point) => {
			cloneEngine.setSource(p);
			const doc = documentRegistry.active;
			if (doc) cloneSource.set({ docId: doc.id, x: Math.round(p.x), y: Math.round(p.y) });
			showToast(m.source_set_now_paint_where_it_should_be(), 2500);
		};
		if (e.altKey) {
			if (mode === 'spot') {
				showToast(m.spot_heal_needs_no_source_just_paint_over());
				return;
			}
			setSourceAt(img);
			return;
		}
		if (mode !== 'spot' && !cloneEngine.hasSource) {
			if (touch) {
				// Phone / tablet: a long press sets the source.
				armLongPress(
					e,
					() => setSourceAt(img),
					() => showToast(m.long_press_on_the_image_first_to_set_where())
				);
			} else {
				showToast(m.alt_click_on_the_image_first_to_set_where_to());
			}
			return;
		}
		const started = cloneEngine.begin(
			{
				size: get(cloneSize),
				opacity: get(cloneOpacity) / 100,
				hardness: get(cloneHardness) / 100,
				spacingRatio: get(brushSpacing) / 100,
				mode
			},
			img
		);
		if (started === 'no-source') {
			showToast(m.alt_click_on_the_image_first_to_set_where_to());
			return;
		}
		if (started === 'busy') {
			showNotice(m.still_healing_the_last_stroke());
			return;
		}
		if (started === 'none') return;
		cloneStrokeOffset.set(cloneEngine.strokeOffset);
		if (touch && mode !== 'spot') {
			// Holding still on a touch screen re-sets the source instead of
			// painting (the dab already placed is discarded).
			const pointerId = e.pointerId;
			armLongPress(e, () => {
				cloneEngine.cancel();
				cloneStrokeOffset.set(null);
				a.setCloning(false);
				a.setClonePointerId(-1);
				a.release(pointerId);
				setSourceAt(img);
			});
		}
		a.setCloning(true);
		a.setClonePointerId(e.pointerId);
		a.capture(e);
		return;
	}
	// Recolor brush (Paint.NET): left button turns the background colour into
	// the foreground colour, right button the other way round; alpha kept.
	if (tool === 'recolor' && (e.button === 0 || e.button === 2)) {
		e.preventDefault();
		if (!a.recolorEngine()) {
			const code = toolCodeOrLoad();
			if (!code) return;
			a.setRecolorEngine(new code.RecolorEngine(getEditorRenderer()));
		}
		const recolorEngine = a.recolorEngine()!;
		const img = a.toImage(e);
		const started = recolorEngine.begin(
			{
				size: get(recolorSize),
				opacity: get(recolorOpacity) / 100,
				hardness: get(recolorHardness) / 100,
				spacingRatio: get(brushSpacing) / 100,
				tolerance: get(recolorTolerance) / 100,
				from: e.button === 2 ? get(foregroundColor) : get(backgroundColor),
				color: e.button === 2 ? get(backgroundColor) : get(foregroundColor)
			},
			img
		);
		if (!started) return;
		a.setRecoloring(true);
		a.setRecolorPointerId(e.pointerId);
		a.capture(e);
		return;
	}
	// Gradient tool: a drag draws the gradient line; release keeps 2 draggable
	// end nubs (the line itself is not drawn). A click elsewhere commits the
	// open gradient first.
	if (tool === 'gradient' && (e.button === 0 || e.button === 2)) {
		if (e.target instanceof HTMLElement && e.target.closest('.gradient-nub')) return;
		e.preventDefault();
		const doc = documentRegistry.active;
		if (!doc) return;
		const sp = a.toScreen(e);
		// Forgiving grab: landing near an end drags it instead of committing +
		// restarting (easy to miss the 1xpx nub).
		if (a.gradientDraft() && !a.gradientDrawing()) {
			const p0 = a.gradientEndPoint(0);
			const p1 = a.gradientEndPoint(1);
			const d0 = Math.hypot(sp.x - p0.x, sp.y - p0.y);
			const d1 = Math.hypot(sp.x - p1.x, sp.y - p1.y);
			if (Math.min(d0, d1) <= 14) {
				a.setGradientNubDrag(d0 <= d1 ? 0 : 1);
				a.setGradientPointerId(e.pointerId);
				a.capture(e);
				console.info('[gradient]', `grab end ${d0 <= d1 ? 0 : 1} near canvas`);
				return;
			}
		}
		if (a.gradientDraft()) a.finishGradientDraft();
		const img = a.toImage(e);
		a.setGradientDraft({ x0: img.x, y0: img.y, x1: img.x, y1: img.y, swap: e.button === 2, drawing: true });
		a.setGradientPointerId(e.pointerId);
		a.capture(e);
		return;
	}
	if ((e.button === 0 || e.button === 2) && PAINT_TOOLS.has(tool) && hasDoc) {
		e.preventDefault();
		const paintDoc = documentRegistry.active;
		const activeLayer = paintDoc?.layers.find((l) => l.id === paintDoc.activeLayerId);
		if (activeLayer?.kind === 'text') {
			// Text layers only accept paint once they are rasterised. Ask first
			// (the confirmation resumes this exact stroke afterwards).
			openDialog('rasterizeConfirm', {
				onConfirm: () => {
					convertTextToRaster(activeLayer.id);
					startPaintStroke(a, e, tool);
				}
			});
			return;
		}
		startPaintStroke(a, e, tool);
	}
}

/** The brush's paint engine and its exposure / warp engine; the canvas
 * drives whichever one the current stroke uses (same begin / lineTo /
 * finish / cancel surface). */
let paintEngine: BrushEngine | null = null;
let toneWarpEngine: ToneWarpEngine | null = null;
let smartEraserEngine: SmartEraserEngine | null = null;

function startPaintStroke(a: PointerDownApi, e: PointerEvent, tool: string): void {
	const code = toolCodeOrLoad();
	if (!code) return;
	// Smart eraser (background eraser with a Random Walker at the edges): a
	// CPU stroke engine driven through the same begin / lineTo / finish /
	// cancel surface as the brush.
	if (tool === 'eraser' && get(eraserMode) === 'smart') {
		smartEraserEngine ??= new code.SmartEraserEngine(getEditorRenderer());
		const started = smartEraserEngine.begin(
			{
				size: get(brushSize),
				opacity: get(brushOpacity) / 100,
				hardness: get(brushHardness) / 100,
				spacingRatio: get(brushSpacing) / 100,
				tolerance: get(eraserTolerance)
			},
			a.toImage(e)
		);
		if (!started) return;
		a.setBrushEngine(smartEraserEngine as unknown as BrushEngine);
		a.setPainting(true);
		a.setPaintPointerId(e.pointerId);
		a.capture(e);
		return;
	}
	const mode = tool === 'brush' ? get(brushMode) : 'paint';
	if (mode !== 'paint') {
		toneWarpEngine ??= new code.ToneWarpEngine(getEditorRenderer());
		a.setBrushEngine(toneWarpEngine as unknown as BrushEngine);
		a.setPainting(true);
		a.setPaintPointerId(e.pointerId);
		a.capture(e);
		const exposure = get(brushExposure);
		toneWarpEngine.begin(
			{
				mode,
				size: get(brushSize),
				opacity: get(brushOpacity) / 100,
				hardness: get(brushHardness) / 100,
				// Right button: the opposite direction (darken ↔ brighten).
				exposure: e.button === 2 ? -exposure : exposure,
				strength: get(brushWarpStrength),
				shadows: get(brushExposureShadows) / 100,
				midtones: get(brushExposureMidtones) / 100,
				highlights: get(brushExposureHighlights) / 100,
				blend: get(brushExposureBlend),
				warpMode: get(brushWarpMode)
			},
			a.toImage(e)
		);
		return;
	}
	if (!a.brushEngine() || a.brushEngine() !== paintEngine) {
		paintEngine ??= new code.BrushEngine(getEditorRenderer());
		a.setBrushEngine(paintEngine);
	}
	a.setPainting(true);
	a.setPaintPointerId(e.pointerId);
	a.capture(e);
	const engine = a.brushEngine()!;
	const img = a.toImage(e);
	const isPencilStroke = tool === 'pencil';
	const kind = KIND[tool] ?? 'brush';
	const color = e.button === 2 ? get(backgroundColor) : get(foregroundColor);
	engine.begin(
		isPencilStroke
			? {
					kind: 'pencil',
					size: 1,
					opacity: 1,
					hardness: 1,
					spacingRatio: 0,
					antiAlias: false,
					color
				}
			: {
					kind,
					size: get(brushSize),
					opacity: get(brushOpacity) / 100,
					hardness: get(brushHardness) / 100,
					spacingRatio: get(brushSpacing) / 100,
					antiAlias: get(antiAliasMode) === 'smooth',
					color
				},
		img
	);
}

function clampImage(p: Point): Point {
	const doc = documentRegistry.active;
	if (!doc) return p;
	return {
		x: Math.max(0, Math.min(doc.width, p.x)),
		y: Math.max(0, Math.min(doc.height, p.y))
	};
}
/** Long press (touch): `onHold` after 500 ms without moving more than a
 * few px; `onShort` (optional) when the finger lifts before that. */
function armLongPress(e: PointerEvent, onHold: () => void, onShort?: () => void): void {
	const id = e.pointerId;
	const x0 = e.clientX;
	const y0 = e.clientY;
	const cleanup = () => {
		clearTimeout(timer);
		window.removeEventListener('pointermove', onMove, true);
		window.removeEventListener('pointerup', onUp, true);
		window.removeEventListener('pointercancel', onCancel, true);
	};
	const timer = setTimeout(() => {
		cleanup();
		onHold();
	}, 500);
	const onMove = (ev: PointerEvent) => {
		if (ev.pointerId === id && Math.hypot(ev.clientX - x0, ev.clientY - y0) > 8) cleanup();
	};
	const onUp = (ev: PointerEvent) => {
		if (ev.pointerId !== id) return;
		cleanup();
		onShort?.();
	};
	const onCancel = (ev: PointerEvent) => {
		if (ev.pointerId === id) cleanup();
	};
	window.addEventListener('pointermove', onMove, true);
	window.addEventListener('pointerup', onUp, true);
	window.addEventListener('pointercancel', onCancel, true);
}
