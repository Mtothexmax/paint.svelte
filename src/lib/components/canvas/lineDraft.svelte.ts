// Layer: components/canvas. Line/curve tool: the first drag draws straight
// (controls follow at 1/3 and 2/3); after release 4 draggable points bend the
// cubic Bézier. A click elsewhere commits the open line first. The right
// button draws in the background colour.
import { get } from 'svelte/store';
import { m } from '../../i18n';
import { documentRegistry } from '../../core/document/registry';
import type { Point } from '../../core/geometry';
import { getEditorRenderer } from '../../render/EditorRenderer';
import { commitLineToLayer, straightLineControls } from '../../render/lines';
import { lineArrowEnd, lineArrowStart, lineStyle, lineWidth } from '../../state/lines';
import { backgroundColor, foregroundColor, showNotice } from '../../state/ui';
import { nearestPoint, type CanvasView } from './canvasView.svelte';

const KEYS = ['p0', 'p1', 'p2', 'p3'] as const;

export class LineDraft {
	draft = $state<{ p0: Point; p1: Point; p2: Point; p3: Point; swap: boolean; drawing: boolean } | null>(null);
	private pointerId = -1;
	/** The point being dragged. */
	private nub: number | null = null;
	private readonly view: CanvasView;

	constructor(view: CanvasView) {
		this.view = view;
	}

	/** The four points on the screen. */
	points(): Point[] {
		const line = this.draft;
		return line ? this.view.toScreen(KEYS.map((k) => line[k])) : [];
	}

	start(e: PointerEvent, at: Point): void {
		this.draft = { p0: { ...at }, p1: { ...at }, p2: { ...at }, p3: { ...at }, swap: e.button === 2, drawing: true };
		this.pointerId = e.pointerId;
		this.view.capturePointer(e);
	}

	/** Forgiving grab: a press near a point drags it instead of committing the
	 * line and starting another (easy to miss the small nub). The canvas'
	 * pointer handlers perform the move. */
	grabNear(e: PointerEvent): boolean {
		if (!this.draft || this.draft.drawing) return false;
		const i = nearestPoint(this.points(), this.view.screenPoint(e));
		if (i < 0) return false;
		this.nub = i;
		this.pointerId = e.pointerId;
		this.view.capturePointer(e);
		return true;
	}

	moveTo(e: PointerEvent, img: Point): void {
		const line = this.draft;
		if (!line || e.pointerId !== this.pointerId) return;
		if (line.drawing) {
			line.p3 = { ...img };
			[line.p1, line.p2] = straightLineControls(line.p0, line.p3);
		} else if (this.nub !== null) {
			line[KEYS[this.nub]] = { ...img };
		}
	}

	/** Pointer up: the line stays open with its four points. Returns whether
	 * this pointer was busy with it. */
	release(e: PointerEvent): boolean {
		if (!this.draft || e.pointerId !== this.pointerId) return false;
		const busy = this.draft.drawing || this.nub !== null;
		this.draft.drawing = false;
		this.nub = null;
		return busy;
	}

	/** Interrupted: an unfinished line goes, a finished one only stays put. */
	interrupt(e: PointerEvent): void {
		if (e.pointerId !== this.pointerId) return;
		if (this.draft?.drawing) this.cancel();
		this.nub = null;
	}

	cancel(): void {
		this.draft = null;
		this.pointerId = -1;
		this.nub = null;
	}

	finish(): void {
		const draft = this.draft;
		this.cancel();
		const doc = documentRegistry.active;
		if (!draft || !doc) return;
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
			color: get(draft.swap ? backgroundColor : foregroundColor)
		});
		if (!ok) showNotice(m.could_not_draw_line(), 'error');
	}
}
