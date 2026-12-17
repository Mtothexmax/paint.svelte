// Layer: components/canvas. Dragging out a selection: rectangle, ellipse, lasso.
// The outline is shown live and committed on release.
import { get } from 'svelte/store';
import { documentRegistry } from '../../core/document/registry';
import { squareCornerFromDrag, type Point, type Rect } from '../../core/geometry';
import { getEditorRenderer } from '../../render/EditorRenderer';
import { ellipsePixelOutline, selectionOutlinePoints } from '../../render/selection';
import { applySelectionMode, applySelectionRect, deselect } from '../../services/selectionService';
import {
	activeToolId,
	selectionFixedRatio,
	selectionFixedSize,
	selectionMode,
	selectionRatio,
	statusBar,
	type SelectionMode
} from '../../state/ui';
import type { CanvasView } from './canvasView.svelte';
import { SELECT_DRAG_MIN, SELECT_KIND } from './tools';

type Kind = 'rect' | 'ellipse' | 'lasso';

/** Selection kind of the active selection tool (null for other tools). */
export function selectionToolKind(): Kind | null {
	return SELECT_KIND[get(activeToolId)] ?? null;
}

/** What a click with this tool does to the selection: the right button and
 * Alt take away, Ctrl / Shift add, else as chosen in the options strip. */
export function selectionModeFor(e: PointerEvent): SelectionMode {
	return e.button === 2 || e.altKey ? 'subtract' : e.ctrlKey || e.shiftKey ? 'add' : get(selectionMode);
}

function insideImage(p: Point): Point {
	const doc = documentRegistry.active;
	if (!doc) return p;
	return { x: Math.max(0, Math.min(doc.width, p.x)), y: Math.max(0, Math.min(doc.height, p.y)) };
}

/** The corner opposite to `start` with the rectangle tool's fixed ratio. */
function ratioCorner(start: Point, cur: Point): Point {
	const r = get(selectionFixedRatio);
	const ratio = r.height > 0 ? r.width / r.height : 1;
	let w = Math.max(1, Math.abs(cur.x - start.x));
	let h = Math.max(1, Math.abs(cur.y - start.y));
	if (w / h > ratio) w = h * ratio;
	else h = w / ratio;
	return {
		x: start.x + (cur.x >= start.x ? 1 : -1) * Math.max(1, Math.round(w)),
		y: start.y + (cur.y >= start.y ? 1 : -1) * Math.max(1, Math.round(h))
	};
}

const fixedSize = (kind: Kind) => kind === 'rect' && get(selectionRatio) === 'fixedSize';

/** The free-floating Fixed-Size rectangle whose top-left follows the pointer. */
function fixedRectAt(cur: Point): Rect {
	const s = get(selectionFixedSize);
	return { x: Math.round(cur.x), y: Math.round(cur.y), width: Math.max(1, s.width), height: Math.max(1, s.height) };
}

/** Where a rectangle / ellipse drag ends: the rectangle tool's fixed ratio,
 * and on top of it Shift forces square proportions (Paint.NET). */
function dragCorner(kind: Kind, start: Point, cur: Point, square: boolean): Point {
	const corner = kind === 'rect' && get(selectionRatio) !== 'normal' ? ratioCorner(start, cur) : cur;
	return square ? squareCornerFromDrag(start, corner) : corner;
}

export class SelectionDrag {
	active = false;
	private pointerId = -1;
	/** Screen px (click vs drag threshold). */
	private down: Point = { x: 0, y: 0 };
	private mode: SelectionMode = 'replace';
	/** Image px. */
	private startPoint: Point = { x: 0, y: 0 };
	private lasso: Point[] = [];
	/** Last raw (unconstrained) pointer, so pressing/releasing Shift mid-drag
	 * re-constrains without waiting for the next mouse move. */
	private lastRaw: Point | null = null;
	private readonly view: CanvasView;

	constructor(view: CanvasView) {
		this.view = view;
	}

	start(e: PointerEvent): void {
		const img = this.view.pointerToImage(e);
		this.mode = selectionModeFor(e);
		this.active = true;
		this.pointerId = e.pointerId;
		this.down = { x: e.clientX, y: e.clientY };
		this.startPoint = insideImage(img);
		// The lasso keeps its real start point (off-canvas too); the selection
		// service cuts the finished shape at the canvas edge.
		this.lasso = [img];
		this.view.capturePointer(e);
		getEditorRenderer().previewSelectionOutline(null, false);
	}

	owns(e: PointerEvent): boolean {
		return this.active && e.pointerId === this.pointerId;
	}

	moveTo(e: PointerEvent, img: Point): void {
		if (!this.owns(e)) return;
		if (selectionToolKind() === 'lasso') this.addLassoPoint(img);
		this.lastRaw = img;
		this.show(img, e.shiftKey);
	}

	private addLassoPoint(p: Point): void {
		const last = this.lasso[this.lasso.length - 1];
		if (!last || Math.hypot(p.x - last.x, p.y - last.y) >= 1) this.lasso.push(p);
	}

	/** Shift was pressed or released. */
	setSquare(square: boolean): void {
		if (this.active && this.lastRaw) this.show(this.lastRaw, square);
	}

	/** Live draft outline (solid) for the drag in progress. `cur` is the
	 * current pointer position in image px. */
	private show(cur: Point, square: boolean): void {
		const kind = selectionToolKind();
		if (!this.view.ready || !kind) return;
		const size = (w: number, h: number) =>
			statusBar.update((s) => ({ ...s, selW: Math.round(w), selH: Math.round(h) }));
		if (kind === 'lasso') {
			// Shown as drawn (also off the canvas): the committed selection is
			// this shape cut at the canvas edge, not points pushed onto it.
			const points = this.lasso.slice();
			const xs = points.map((p) => p.x);
			const ys = points.map((p) => p.y);
			size(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
			getEditorRenderer().previewSelectionOutline(points.length >= 2 ? [points] : null, false);
			return;
		}
		let rect: Rect;
		if (fixedSize(kind)) {
			rect = fixedRectAt(insideImage(cur));
		} else {
			const a = this.startPoint;
			const b = dragCorner(kind, a, insideImage(cur), square);
			// Whole image pixels, like the committed selection (normalizedRect):
			// zoomed in, the draft already shows exactly the pixels it covers.
			const x = Math.round(Math.min(a.x, b.x));
			const y = Math.round(Math.min(a.y, b.y));
			rect = { x, y, width: Math.round(Math.max(a.x, b.x)) - x, height: Math.round(Math.max(a.y, b.y)) - y };
		}
		size(rect.width, rect.height);
		const loop = kind === 'ellipse' ? ellipsePixelOutline(rect) : selectionOutlinePoints(kind, rect, null);
		getEditorRenderer().previewSelectionOutline(loop.length ? [loop] : null, false);
	}

	/** Commits the drag (mask fill + model update) when it was a real drag and
	 * not a plain click. */
	finish(e: PointerEvent): void {
		const doc = documentRegistry.active;
		const kind = selectionToolKind();
		if (doc && kind) {
			const raw = this.view.pointerToImage(e);
			const up = insideImage(raw);
			const dragged = Math.hypot(e.clientX - this.down.x, e.clientY - this.down.y) >= SELECT_DRAG_MIN;
			const outside = raw.x < 0 || raw.y < 0 || raw.x >= doc.width || raw.y >= doc.height;
			const start = this.startPoint;
			if (!dragged && outside) {
				// A plain click next to the image drops the selection.
				if (doc.selection.active) deselect();
			} else if (fixedSize(kind)) {
				// Fixed Size: freely place the fixed box at the release point.
				applySelectionRect(this.mode, 'rect', fixedRectAt(up));
			} else if (kind === 'lasso') {
				this.addLassoPoint(up);
				if (this.lasso.length >= 2) applySelectionMode(this.mode, 'lasso', start, start, this.lasso);
			} else if (dragged) {
				applySelectionMode(this.mode, kind, start, dragCorner(kind, start, up, e.shiftKey), []);
			}
		}
		this.cancel();
	}

	/** Ends the drag and shows the committed ants again (if any) — the draft
	 * wiped them. */
	cancel(): void {
		this.active = false;
		this.pointerId = -1;
		this.lastRaw = null;
		this.lasso = [];
		statusBar.update((s) => ({ ...s, selW: null, selH: null }));
		if (this.view.ready) getEditorRenderer().refreshActiveSelection();
	}
}
