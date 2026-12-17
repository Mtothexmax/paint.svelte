// Layer: components/canvas. Polygon lasso: every click places a vertex; a
// double-click, Enter or a click on the first vertex closes the polygon.
//
// While a polygon is being built, holding the pointer near a viewport edge
// wanders the view toward that edge so vertices can be placed beyond the
// current view. Timer-driven (not move-driven) so the view keeps wandering
// while the pointer is held still at the edge. The committed vertices are
// image-space, so panning never invalidates them.
import { get } from 'svelte/store';
import { documentRegistry } from '../../core/document/registry';
import type { Point } from '../../core/geometry';
import { getEditorRenderer } from '../../render/EditorRenderer';
import { applySelectionMode } from '../../services/selectionService';
import { activeToolId, type SelectionMode } from '../../state/ui';
import type { CanvasTools } from './canvasTools.svelte';
import { selectionModeFor } from './selectionDrag';

/** Edge zone width in screen px. */
const EDGE_MARGIN = 28;
/** Pan step per tick in screen px (tick = 50 ms → ~160 px/s). */
const EDGE_STEP = 8;
const EDGE_TICK_MS = 50;

export class PolygonLasso {
	building = false;
	/** Last pointer position (client px), for the edge auto-pan. Cleared when
	 * the pointer leaves the canvas. */
	pointer: Point | null = null;
	private points: Point[] = [];
	private lastClick: { pt: Point; time: number } | null = null;
	/** The polygon is being placed with a finger: bigger vertex dots and a
	 * bigger hit area for the "tap the first point to close" target. */
	private touch = false;
	/** Selection mode captured from the FIRST click of the polygon. */
	private mode: SelectionMode = 'replace';
	private edgeTimer: number | null = null;
	private readonly tools: CanvasTools;

	constructor(tools: CanvasTools) {
		this.tools = tools;
	}

	/** The outline follows the pointer. */
	moveTo(e: PointerEvent, img: Point): void {
		this.pointer = { x: e.clientX, y: e.clientY };
		this.show(img);
	}

	/** Live draft preview of the polygon built so far (plus the current pointer). */
	private show(cur?: Point): void {
		if (!this.tools.view.ready || !this.building || this.points.length === 0) return;
		const pts = cur ? [...this.points, cur] : this.points;
		const renderer = getEditorRenderer();
		renderer.previewSelectionOutline(pts.length >= 2 ? [pts] : null, false);
		// Placed vertices as dots; the first one becomes the "close" target
		// once the polygon has an area.
		renderer.previewPolygonVertices(this.points, this.touch ? 7 : 4, this.points.length >= 3);
	}

	/** True when `img` hits the first vertex (screen-px radius, touch-sized). */
	private hitsFirst(img: Point): boolean {
		if (this.points.length < 3) return false;
		const zoom = Math.max(documentRegistry.active?.view.zoom ?? 1, 1e-4);
		const first = this.points[0];
		return Math.hypot(img.x - first.x, img.y - first.y) * zoom <= (this.touch ? 24 : 10);
	}

	private startEdgePan(): void {
		if (this.edgeTimer !== null) return;
		this.edgeTimer = window.setInterval(() => this.edgeTick(), EDGE_TICK_MS);
	}

	stopEdgePan(): void {
		if (this.edgeTimer !== null) {
			window.clearInterval(this.edgeTimer);
			this.edgeTimer = null;
		}
		this.pointer = null;
	}

	private edgeTick(): void {
		const doc = documentRegistry.active;
		if (!this.building || get(activeToolId) !== 'select-poly' || this.tools.panning || !this.pointer || !doc || !this.tools.view.ready) {
			if (!this.building) this.stopEdgePan();
			if (this.tools.panning) this.pointer = null;
			return;
		}
		const rect = this.tools.view.element().getBoundingClientRect();
		const { x, y } = this.pointer;
		let dx = 0;
		let dy = 0;
		if (x >= rect.left && x < rect.right) {
			if (x - rect.left < EDGE_MARGIN) dx = EDGE_STEP;
			else if (rect.right - x < EDGE_MARGIN) dx = -EDGE_STEP;
		}
		if (y >= rect.top && y < rect.bottom) {
			if (y - rect.top < EDGE_MARGIN) dy = EDGE_STEP;
			else if (rect.bottom - y < EDGE_MARGIN) dy = -EDGE_STEP;
		}
		if (dx === 0 && dy === 0) return;
		// Near the right/bottom edge the view wanders right/down (the image
		// shifts left/up under the fixed pointer, revealing new territory).
		doc.view.panX += dx;
		doc.view.panY += dy;
		getEditorRenderer().refreshActiveView();
		this.tools.move.sync();
		// The pointer didn't move, but the image under it did — refresh the
		// rubber-band preview and the cursor readout for the new position.
		const sp = this.tools.view.screenPoint({ clientX: this.pointer.x, clientY: this.pointer.y });
		this.show(this.tools.view.imageFromScreen(sp));
		this.tools.view.showPointer(sp);
	}

	/** Adds a vertex on a (single) click. A double-click (two quick clicks at
	 * ~the same point) finishes the polygon. `e.detail` is deliberately NOT
	 * used — pointer events do not carry a reliable click count in all
	 * browsers, so the double-click is detected by time + distance instead. */
	click(e: PointerEvent): void {
		const doc = documentRegistry.active;
		const img = this.tools.view.pointerToImage(e);
		const now = performance.now();
		const nearLast = !!this.lastClick && Math.hypot(img.x - this.lastClick.pt.x, img.y - this.lastClick.pt.y) < 8 / Math.max(doc?.view.zoom ?? 1, 1e-4);
		if (this.building && this.points.length >= 2 && this.lastClick && nearLast && now - this.lastClick.time < 500) {
			this.finish();
			return;
		}
		if (this.building) this.touch = e.pointerType === 'touch';
		// Tapping the first vertex closes the polygon (touch-friendly; no
		// double-tap needed).
		if (this.building && this.hitsFirst(img)) {
			this.finish();
			return;
		}
		this.lastClick = { pt: img, time: now };
		if (!this.building) {
			this.points = [];
			this.building = true;
			this.touch = e.pointerType === 'touch';
			this.startEdgePan();
			// the mode of the FIRST click applies to the whole polygon gesture
			this.mode = selectionModeFor(e);
			getEditorRenderer().previewSelectionOutline(null, false);
		}
		this.points.push(img);
		this.show();
	}

	/** Commits the polygon as a lasso selection (honouring the captured mode —
	 * add/subtract build a composite selection) and clears the draft. */
	finish(): void {
		// the finishing double-click re-clicked the last vertex — drop that
		// duplicate so the polygon has no zero-length closing edge
		while (this.points.length >= 2) {
			const a = this.points[this.points.length - 1];
			const b = this.points[this.points.length - 2];
			if (Math.hypot(a.x - b.x, a.y - b.y) < 1) this.points.pop();
			else break;
		}
		const pts = this.points;
		const mode = this.mode;
		this.points = [];
		this.building = false;
		this.stopEdgePan();
		if (this.tools.view.ready) getEditorRenderer().previewPolygonVertices(null);
		if (pts.length >= 2) applySelectionMode(mode, 'lasso', pts[0], pts[0], pts);
		if (this.tools.view.ready) getEditorRenderer().refreshActiveSelection();
	}

	/** Cancels the in-progress polygon (the committed selection, if any, stays). */
	cancel(): void {
		this.points = [];
		this.building = false;
		this.stopEdgePan();
		if (this.tools.view.ready) {
			getEditorRenderer().previewPolygonVertices(null);
			getEditorRenderer().refreshActiveSelection();
		}
	}
}
