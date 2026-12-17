// Layer: components/canvas. Gradient tool: the first drag draws the gradient
// line; after release only its 2 end points stay (the line itself is not
// drawn). A click elsewhere commits the open gradient first. A right-button
// drag swaps foreground/background.
import { get } from 'svelte/store';
import { m } from '../../i18n';
import { documentRegistry } from '../../core/document/registry';
import type { Point } from '../../core/geometry';
import { getEditorRenderer } from '../../render/EditorRenderer';
import { buildGradientSurface, commitGradientToLayer } from '../../render/gradients';
import { gradientMode, gradientRepeat } from '../../state/gradients';
import { backgroundColor, foregroundColor, showNotice } from '../../state/ui';
import { nearestPoint, type CanvasView } from './canvasView.svelte';

interface GradientLine {
	x0: number;
	y0: number;
	x1: number;
	y1: number;
	swap: boolean;
	drawing: boolean;
}

/** The line with the tool's settings, as the renderer takes it. */
function settings(line: GradientLine) {
	const { x0, y0, x1, y1, swap } = line;
	const fg = get(foregroundColor);
	const bg = get(backgroundColor);
	return { x0, y0, x1, y1, mode: get(gradientMode), repeat: get(gradientRepeat), from: swap ? bg : fg, to: swap ? fg : bg };
}

export class GradientDraft {
	draft = $state<GradientLine | null>(null);
	private pointerId = -1;
	/** The end being dragged. */
	private nub: number | null = null;
	private previewId: string | null = null;
	private previewQueued = false;
	private readonly view: CanvasView;

	constructor(view: CanvasView) {
		this.view = view;
	}

	/** Both ends on the screen. */
	points(): Point[] {
		const g = this.draft;
		return g ? this.view.toScreen([{ x: g.x0, y: g.y0 }, { x: g.x1, y: g.y1 }]) : [];
	}

	start(e: PointerEvent, at: Point): void {
		this.draft = { x0: at.x, y0: at.y, x1: at.x, y1: at.y, swap: e.button === 2, drawing: true };
		this.pointerId = e.pointerId;
		this.view.capturePointer(e);
	}

	/** Forgiving grab: a press near an end drags it (see LineDraft). */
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
		if (!line || e.pointerId !== this.pointerId || (!line.drawing && this.nub === null)) return;
		if (this.nub === 0) {
			line.x0 = img.x;
			line.y0 = img.y;
		} else {
			line.x1 = img.x;
			line.y1 = img.y;
		}
		this.queuePreview();
	}

	/** Pointer up: the gradient stays open with its two ends. Returns whether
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
		this.clearPreview();
		this.draft = null;
		this.pointerId = -1;
		this.nub = null;
	}

	finish(): void {
		const draft = this.draft;
		this.cancel();
		const doc = documentRegistry.active;
		if (!draft || !doc) return;
		const params = settings(draft);
		if (Math.round(params.from.a) <= 0 && Math.round(params.to.a) <= 0) {
			showNotice(m.gradient_colours_are_fully_transparent(), 'error');
			return;
		}
		try {
			if (!commitGradientToLayer(getEditorRenderer(), doc, params)) showNotice(m.could_not_draw_gradient(), 'error');
		} catch (err) {
			console.error('[gradient] commit failed', err);
			showNotice(m.could_not_draw_gradient(), 'error');
		}
	}

	// --- live preview ---------------------------------------------------------
	// Paint.NET shows the gradient while editing: rebuilt at most once a frame
	// into a preview surface instead of the layer.

	queuePreview(): void {
		const docId = documentRegistry.active?.id;
		if (!this.draft || !this.view.ready || !docId || this.previewQueued) return;
		this.previewQueued = true;
		requestAnimationFrame(() => {
			this.previewQueued = false;
			// The document may have closed/switched while queued — never
			// render a preview onto a stale scene.
			if (documentRegistry.active?.id === docId) this.renderPreview();
			else this.clearPreview();
		});
	}

	private clearPreview(): void {
		this.previewQueued = false;
		const id = this.previewId;
		this.previewId = null;
		if (!id || !this.view.ready) return;
		try {
			const renderer = getEditorRenderer();
			// Detach first: the overlay must never reference a freed surface.
			renderer.setActiveFloating(null);
			if (renderer.surfaces.has(id)) renderer.surfaces.dispose(id);
		} catch {
			/* ignore */
		}
	}

	private renderPreview(): void {
		const draft = this.draft;
		const doc = documentRegistry.active;
		const layer = doc?.activeLayer;
		try {
			const renderer = getEditorRenderer();
			if (!draft || !doc || !layer || !renderer.surfaces.has(layer.surfaceId)) {
				this.clearPreview();
				return;
			}
			const id = buildGradientSurface(renderer, doc, layer.surfaceId, settings(draft));
			const old = this.previewId;
			this.previewId = id;
			// Dedicated overlay sprite (above layers, below ants) — the layer
			// sprites are never touched, so a freed preview can never dangle.
			if (id) renderer.setActiveFloating(renderer.surfaces.getTexture(id), 0, 0);
			else renderer.setActiveFloating(null);
			if (old && renderer.surfaces.has(old)) renderer.surfaces.dispose(old);
		} catch {
			this.clearPreview();
		}
	}
}
