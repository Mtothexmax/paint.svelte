// Layer: components/canvas. Shapes tool: a drag defines the bounding box, the
// overlay previews it (ShapePreview.svelte), release draws into the active
// layer. A right-button drag swaps the outline/fill colours.
import { get } from 'svelte/store';
import { m } from '../../i18n';
import { documentRegistry } from '../../core/document/registry';
import { rectFromCorners, squareCornerFromDrag, type Point } from '../../core/geometry';
import { getEditorRenderer } from '../../render/EditorRenderer';
import { commitShapeToLayer } from '../../render/shapes';
import { shapeDrawStyle, shapeKind, shapeLineStyle, shapeWidth } from '../../state/shapes';
import { backgroundColor, foregroundColor, showNotice } from '../../state/ui';

export class ShapeDraft {
	draft = $state<{ startX: number; startY: number; curX: number; curY: number; swap: boolean } | null>(null);
	private pointerId = -1;
	/** Last raw (unconstrained) pointer, so pressing/releasing Shift mid-drag
	 * re-constrains without waiting for the next mouse move. */
	private lastRaw: Point | null = null;

	start(e: PointerEvent, at: Point): void {
		this.draft = { startX: at.x, startY: at.y, curX: at.x, curY: at.y, swap: e.button === 2 };
		this.lastRaw = at;
		this.pointerId = e.pointerId;
	}

	owns(e: PointerEvent): boolean {
		return !!this.draft && e.pointerId === this.pointerId;
	}

	/** Shift constrains to square proportions (Paint.NET behaviour). */
	moveTo(e: PointerEvent, img: Point): void {
		if (!this.owns(e)) return;
		this.lastRaw = img;
		this.setSquare(e.shiftKey);
	}

	/** Applies the Shift-square constraint (or clears it) to the live draft. */
	setSquare(square: boolean): void {
		if (!this.draft || !this.lastRaw) return;
		const start = { x: this.draft.startX, y: this.draft.startY };
		const cur = square ? squareCornerFromDrag(start, this.lastRaw) : this.lastRaw;
		this.draft.curX = cur.x;
		this.draft.curY = cur.y;
	}

	cancel(): void {
		this.draft = null;
		this.pointerId = -1;
		this.lastRaw = null;
	}

	finish(): void {
		const draft = this.draft;
		this.cancel();
		const doc = documentRegistry.active;
		if (!draft || !doc) return;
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
}
