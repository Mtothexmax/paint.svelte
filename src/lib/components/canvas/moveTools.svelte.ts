// Layer: components/canvas. Move Selected Pixels and Move Selection: the two
// engines, the handles around the selection (position, hit test, what
// TransformHandles.svelte draws) and the drags on them.
import { get } from 'svelte/store';
import { documentRegistry } from '../../core/document/registry';
import {
	framePointsFromLoops,
	framePointsFromRect,
	pointInPolygon,
	type FramePoints,
	type Point,
	type Rect
} from '../../core/geometry';
import { affinePoint, type AffineState } from '../../render/affine';
import { getEditorRenderer } from '../../render/EditorRenderer';
// Engines are types only here: the code loads lazily (toolEngines.ts).
import type { MoveEngine, TransformHandle } from '../../render/MoveEngine';
import type { MoveSelectionEngine } from '../../render/MoveSelectionEngine';
import { gizmoRadiusFor, pickRing, rotateRingsFor, type Axis3 } from '../../render/move/gizmo3d';
import { netFromQuad } from '../../render/move/warpMesh';
import { selectAll } from '../../services/selectionService';
import { moveTransformFloating } from '../../state/moveTransform';
import { activeToolId, moveToolMode } from '../../state/ui';
import rotateClockwiseCursor from '../../assets/rotate-clockwise.svg';
import rotateCounterclockwiseCursor from '../../assets/rotate-counterclockwise.svg';
import { nearestPoint, type CanvasView } from './canvasView.svelte';
import { toolCodeOrLoad } from './toolEngines';

/** The box the handles belong to and how it is transformed right now. */
type Frame = Omit<AffineState, 'skewX' | 'skewY'> & { bounds: Rect; skewX?: number; skewY?: number };
type Quad = [Point, Point, Point, Point];

const FRAME_HANDLES = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'] as const;
const CORNERS: TransformHandle[] = ['nw', 'ne', 'se', 'sw'];
const RING_HANDLES: Record<Axis3, TransformHandle> = { x: 'ringX', y: 'ringY', z: 'ringZ' };
const RESIZE_CURSORS: Partial<Record<TransformHandle, string>> = {
	nw: 'cursor: nwse-resize;',
	se: 'cursor: nwse-resize;',
	ne: 'cursor: nesw-resize;',
	sw: 'cursor: nesw-resize;',
	n: 'cursor: ns-resize;',
	s: 'cursor: ns-resize;',
	e: 'cursor: ew-resize;',
	w: 'cursor: ew-resize;',
	pivot: 'cursor: crosshair;'
};

const centre = (b: Rect): Point => ({ x: b.x + b.width / 2, y: b.y + b.height / 2 });
const quadOf = (b: Rect): Quad => [
	{ x: b.x, y: b.y },
	{ x: b.x + b.width, y: b.y },
	{ x: b.x + b.width, y: b.y + b.height },
	{ x: b.x, y: b.y + b.height }
];
const boundsOf = (points: Point[]): Rect => {
	const xs = points.map((p) => p.x);
	const ys = points.map((p) => p.y);
	const x = Math.min(...xs);
	const y = Math.min(...ys);
	return { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y };
};
/** Moves a point of the untransformed frame to where it is shown. */
const placed = (f: Frame, p: Point): Point => affinePoint({ ...f, skewX: f.skewX ?? 0, skewY: f.skewY ?? 0 }, p);
/** Grab distance in image px. */
const reach = (px: number, zoom: number) => px / Math.max(zoom, 0.01);
const svgLine = (points: Point[]) =>
	points.map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');

export class MoveTools {
	/** Move Selected Pixels (drags the content; placed on Enter & co.). */
	engine: MoveEngine | null = null;
	dragging = $state(false);
	private pointerId = -1;
	/** Move Selection (drags the SELECTION border, not the pixels). */
	selectionEngine: MoveSelectionEngine | null = null;
	draggingSelection = $state(false);
	private selectionPointerId = -1;
	/** The handle being dragged. */
	private handle: TransformHandle | null = null;
	private lastClick: { handle: TransformHandle | null; time: number } = { handle: null, time: 0 };
	private frame = $state<Frame | null>(null);
	/** Bumped by sync(): the engines are not reactive themselves. */
	private revision = $state(0);
	private readonly view: CanvasView;

	constructor(view: CanvasView) {
		this.view = view;
	}

	get floating(): boolean {
		return !!this.engine?.floating;
	}

	/** The engine of Move Selected Pixels; null while its code still loads. */
	ensureEngine(): MoveEngine | null {
		const code = this.engine ? null : toolCodeOrLoad();
		if (code) {
			this.engine = new code.MoveEngine(getEditorRenderer());
			this.engine.setMode(get(moveToolMode));
		}
		return this.engine;
	}

	/** The same for Move Selection. */
	ensureSelectionEngine(): MoveSelectionEngine | null {
		const code = this.selectionEngine ? null : toolCodeOrLoad();
		if (code) this.selectionEngine = new code.MoveSelectionEngine(getEditorRenderer());
		return this.selectionEngine;
	}

	/** Reads the handles' place again (after a drag, a zoom, an undo …). */
	sync(): void {
		this.revision++;
		// Published before the early returns below: the options strip needs to
		// know about a floating transform even when no selection bounds exist.
		moveTransformFloating.set(this.floating);
		const sel = documentRegistry.active?.selection;
		// No selection (Escape, Deselect) → no grips. The selection keeps its
		// last geometry after a deselect, so it must not be read below.
		if (!sel || (!sel.active && !this.floating)) {
			this.frame = null;
			return;
		}
		const bounds =
			(this.view.ready ? getEditorRenderer().getActiveSelectionBounds() : null) ??
			sel.bounds ??
			sel.rect ??
			(sel.points?.length ? boundsOf(sel.points) : null) ??
			(sel.outlineLoops?.length ? boundsOf(sel.outlineLoops.flat()) : null);
		if (!bounds) {
			this.frame = null;
			return;
		}
		const selecting = get(activeToolId) === 'move-selection';
		const state = selecting ? this.selectionEngine?.transformState : this.engine?.transformState;
		this.frame = state
			? { ...state }
			: {
					bounds: { ...bounds },
					pivot: centre(bounds),
					offset: { x: 0, y: 0 },
					scaleX: 1,
					scaleY: 1,
					rotation: 0
				};
		this.selectionBounds = { ...bounds };
		if (selecting && this.selectionEngine?.dragging) this.selectionEngine.refreshPreview();
	}
	private selectionBounds: Rect | null = null;

	/** Move Selected Pixels in Rotate / Distort / Warp with nothing selected:
	 * select everything, so the handles appear right away and the whole layer
	 * turns (a press already lifted the whole layer, but without a selection
	 * there were no handles to press). */
	selectAllForHandles(): void {
		if (get(activeToolId) !== 'move-pixels' || get(moveToolMode) === 'move') return;
		const doc = documentRegistry.active;
		if (!doc || doc.selection.active || this.floating) return;
		selectAll();
	}

	// --- where the handles are ------------------------------------------------

	/** Doc-space positions of the eight scale handles: the engine's frozen
	 * gesture frame while a drag is armed, else a refit from the committed
	 * selection geometry — the same points the ants outline shows, so
	 * draggers sit on the visible shape (rotated outlines included) instead
	 * of a detached bounding box. For plain rects this is exactly the
	 * classic bounds frame. Shared by drawing, hit-testing and cursors. */
	private frameHandles(): Array<{ handle: TransformHandle; p: Point }> {
		const t = this.engine?.transformState ?? this.frame;
		if (!t) return [];
		let points: FramePoints | null = this.engine?.dragFrame ?? null;
		const doc = documentRegistry.active;
		if (!points && doc && this.view.ready) {
			const loops = getEditorRenderer().committedShapeLoops(doc);
			if (loops?.length) points = framePointsFromLoops(loops);
		}
		const f = points ?? framePointsFromRect(t.bounds);
		return FRAME_HANDLES.map((handle) => ({ handle, p: placed(t, f[handle]) }));
	}

	/** The selection box as long as there are handles; the projective sub-modes
	 * start from it before the first press lifts the pixels (and the engine
	 * knows better) — without it their handles only appeared after a click. */
	private restingBounds(): Rect | null {
		void this.revision;
		return this.frame && this.selectionBounds;
	}

	/** Rotate sub-mode: the rings, as drawn and as hit. */
	private rings(): Array<{ axis: Axis3; points: Point[] }> {
		const b = this.restingBounds();
		const engineRings = this.engine?.rotateRings ?? [];
		if (engineRings.length) return engineRings;
		return b ? rotateRingsFor(centre(b), gizmoRadiusFor(b)) : [];
	}

	/** Distort sub-mode: four independently draggable corners. */
	private distortQuad(): Quad | null {
		const b = this.restingBounds();
		return this.engine?.warpCorners ?? (b && quadOf(b));
	}

	/** Warp sub-mode: the 16 control points, a flat grid before the lift. */
	private warpNet(): Point[] | null {
		const b = this.restingBounds();
		return this.engine?.netPoints ?? (b && netFromQuad(quadOf(b)));
	}

	/** The sub-mode of Move Selected Pixels; null for any other tool. */
	private pixelsMode(): string | null {
		return get(activeToolId) === 'move-pixels' ? get(moveToolMode) : null;
	}

	/** The square and round handles on the screen. */
	visibleHandles(): Array<{ handle: TransformHandle; sx: number; sy: number }> {
		void this.revision;
		if (!this.frame || (get(activeToolId) !== 'move-selection' && !this.pixelsMode())) return [];
		const onScreen = (handles: TransformHandle[], points: Point[] | null) =>
			this.view.toScreen(points ?? []).map((s, i) => ({ handle: handles[i], sx: s.x, sy: s.y }));
		switch (this.pixelsMode()) {
			case 'rotate': // rings instead, see ringPaths
				return [];
			case 'distort':
				return onScreen(CORNERS, this.distortQuad());
			case 'warp': {
				const net = this.warpNet() ?? [];
				return onScreen(net.map((_, i) => `net${i}` as TransformHandle), net);
			}
		}
		const handles = [...this.frameHandles(), { handle: 'pivot' as TransformHandle, p: placed(this.frame, this.frame.pivot) }];
		return onScreen(
			handles.map((h) => h.handle),
			handles.map((h) => h.p)
		);
	}

	/** Rotate sub-mode: the rings as SVG paths. */
	ringPaths(): Array<{ axis: Axis3; d: string }> {
		void this.revision;
		if (this.pixelsMode() !== 'rotate') return [];
		return this.rings().map((ring) => ({ axis: ring.axis, d: `${svgLine(this.view.toScreen(ring.points))} Z` }));
	}

	/** Warp sub-mode: the control net drawn as a 4×4 grid (SVG path). */
	warpLines(): string {
		void this.revision;
		const net = this.pixelsMode() === 'warp' ? this.warpNet() : null;
		const s = net && this.view.toScreen(net);
		if (!s?.length) return '';
		const four = [0, 1, 2, 3];
		return [...four.map((r) => four.map((c) => s[r * 4 + c])), ...four.map((c) => four.map((r) => s[r * 4 + c]))].map(svgLine).join(' ');
	}

	/** The handle under an image pixel. */
	handleAt(img: Point): TransformHandle | null {
		const doc = documentRegistry.active;
		if (!doc) return null;
		const near = reach(10, doc.view.zoom);
		const mode = this.pixelsMode();
		// The projective sub-modes have their own handles. Everything inside the
		// selection is a plain translation, handled by pointerDown.
		if (mode === 'rotate') {
			const hit = pickRing(this.rings(), img, near);
			return hit && RING_HANDLES[hit.axis];
		}
		if (mode === 'warp') {
			const i = nearestPoint(this.warpNet() ?? [], img, near);
			return i >= 0 ? (`net${i}` as TransformHandle) : null;
		}
		if (mode === 'distort') {
			return CORNERS[nearestPoint(this.distortQuad() ?? [], img, near)] ?? null;
		}
		const t = (mode ? this.engine?.transformState : this.currentSelectionState()) ?? this.frame;
		if (!t) return null;
		const b = t.bounds;
		const away = (p: Point) => Math.hypot(img.x - p.x, img.y - p.y);
		const pivot = { x: t.pivot.x + t.offset.x, y: t.pivot.y + t.offset.y };
		if (away(pivot) <= near) return 'pivot';
		// Same frame the overlay draws (move-pixels engine), so a grab always
		// lands on a visible dragger. move-selection keeps its bounds frame.
		const boundsFrame = framePointsFromRect(b);
		const handles = mode
			? this.frameHandles()
			: FRAME_HANDLES.map((handle) => ({ handle, p: placed(t, boundsFrame[handle]) }));
		const hit = handles.find((h) => away(h.p) <= near);
		if (hit) return hit.handle;
		const outside = away(pivot) > Math.min(b.width, b.height) / 2;
		return outside && handles.some((h) => away(h.p) <= reach(24, doc.view.zoom)) ? 'rotate' : null;
	}

	private currentSelectionState(): Frame | null {
		return get(activeToolId) === 'move-selection'
			? (this.selectionEngine?.transformState ?? null)
			: (this.engine?.transformState ?? null);
	}

	/** CSS cursor over an image pixel while one of the two tools is active. */
	cursor(img: Point): string {
		void this.revision;
		const handle = this.handleAt(img);
		const t = this.currentSelectionState() ?? this.frame;
		if (handle === 'rotate') {
			const cursor = t && img.x < t.pivot.x ? rotateCounterclockwiseCursor : rotateClockwiseCursor;
			return `cursor: url("${cursor}") 12 12, grab;`;
		}
		// A press anywhere moves the pixels (see pointerDown).
		if (this.pixelsMode()) return 'cursor: move;';
		const resize = handle && RESIZE_CURSORS[handle];
		if (resize) return resize;
		const inside = !!t && pointInPolygon(img, quadOf(t.bounds).map((p) => placed(t, p)));
		return inside ? 'cursor: move;' : 'cursor: default;';
	}

	// --- drags ----------------------------------------------------------------

	/** Starts (or continues) dragging the floating pixels, by a handle or as
	 * they are. */
	startDrag(e: PointerEvent, img: Point, handle: TransformHandle | null): void {
		this.engine?.beginTransform(handle ?? 'move', img);
		this.handle = handle;
		this.dragging = true;
		this.pointerId = e.pointerId;
		this.view.capturePointer(e);
	}

	/** Starts dragging the selection border. */
	startSelectionDrag(e: PointerEvent, img: Point, handle: TransformHandle | null): void {
		if (handle) this.selectionEngine?.beginTransform(handle, img);
		this.handle = handle;
		this.draggingSelection = true;
		this.selectionPointerId = e.pointerId;
		this.view.capturePointer(e);
	}

	/** A press on a handle; true for the second one on the pivot in a row,
	 * which puts it back into the middle. */
	doubleClickedPivot(handle: TransformHandle | null): boolean {
		const now = performance.now();
		const again = handle === 'pivot' && this.lastClick.handle === 'pivot' && now - this.lastClick.time < 400;
		this.lastClick = again ? { handle: null, time: 0 } : { handle, time: now };
		const state = again ? this.engine?.transformState : null;
		if (state) {
			this.engine!.setPivot(centre(state.bounds));
			this.sync();
		}
		return again;
	}

	moveTo(e: PointerEvent, img: Point): void {
		if (this.dragging && e.pointerId === this.pointerId && this.engine) {
			if (this.handle) this.engine.transformTo(img, e.shiftKey, e.altKey);
			else this.engine.moveTo(img);
			this.sync();
		}
		if (this.draggingSelection && e.pointerId === this.selectionPointerId && this.selectionEngine) {
			if (this.handle) this.selectionEngine.transformTo(img, e.shiftKey);
			else this.selectionEngine.moveTo(img);
			this.sync();
		}
	}

	/** Pointer up. Floating pixels stay floating until they are dropped (Enter,
	 * another tool …), but each finished drag is one undo step; a moved
	 * selection is done (nothing happens after a click without dragging).
	 * Returns whether the pointer was dragging. */
	endDrag(e: PointerEvent): boolean {
		const pixels = this.dragging && e.pointerId === this.pointerId;
		const border = this.draggingSelection && e.pointerId === this.selectionPointerId;
		if (pixels) {
			this.stopDragging();
			this.engine?.commitGesture();
			this.sync();
		}
		if (border) {
			this.selectionEngine?.commit();
			this.stopDraggingSelection();
		}
		if (pixels || border) this.handle = null;
		return pixels || border;
	}

	/** Interrupted drag: whatever was moved stays where it is. */
	cancelDrag(e: PointerEvent): void {
		if (this.dragging && e.pointerId === this.pointerId) this.stopDragging();
		if (this.draggingSelection && e.pointerId === this.selectionPointerId) this.stopDraggingSelection();
	}

	private stopDragging(): void {
		this.dragging = false;
		this.pointerId = -1;
	}

	private stopDraggingSelection(): void {
		this.draggingSelection = false;
		this.selectionPointerId = -1;
	}

	/** Commits the floating Move-Selected-Pixels transform into the layer.
	 * Shared by Enter, Escape, Deselect and every other finishing action. */
	drop(): void {
		this.engine?.drop();
		this.stopDragging();
		this.sync();
	}

	/** Throws the floating transform away — the pixels go back to the layer
	 * they were lifted from (undo past the float, history travel). */
	cancel(): void {
		this.engine?.cancel();
		this.stopDragging();
		this.sync();
	}

	/** The selection goes back to where the drag began. */
	cancelSelectionMove(): void {
		this.selectionEngine?.cancel();
		this.stopDraggingSelection();
	}

	/** Arrow keys: nudge a floating selection first (whatever lifted it),
	 * else the selection itself when a move tool is active. */
	nudge(dx: number, dy: number): void {
		if (!this.view.ready || !documentRegistry.active?.selection.active) return;
		const tool = get(activeToolId);
		const engine =
			this.floating || tool === 'move-pixels'
				? this.ensureEngine()
				: tool === 'move-selection'
					? this.ensureSelectionEngine()
					: null;
		if (!engine) return;
		engine.nudge(dx, dy);
		this.sync();
	}
}
