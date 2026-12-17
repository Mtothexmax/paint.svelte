// Layer: components/canvas. Two-finger pinch zoom + pan.
//
// One finger is a normal pointer for the active tool. As soon as a second
// finger lands, the first finger's tool action is cancelled (a started
// brush stroke is discarded, a selection drag dropped …) and both fingers
// only zoom/pan until ALL of them are lifted — a leftover finger never
// turns back into a paint stroke mid-gesture.
import { get } from 'svelte/store';
import { documentRegistry } from '../../core/document/registry';
import type { Point } from '../../core/geometry';
import { getEditorRenderer } from '../../render/EditorRenderer';
import { zoomBy } from '../../render/Viewport';
import { closeMobileSheet, isMobile, mobileSheet } from '../../state/mobile';
import { closeLayerEffectsPanel, layerEffectsPanelOpen } from '../../state/ui';
import type { CanvasTools } from './canvasTools.svelte';
import { handleCancelPointer, handleEndPointer } from './pointerRelease';

interface Gesture {
	mid: Point;
	dist: number;
}

function mobileSheetOpen(): boolean {
	return get(isMobile) && (get(mobileSheet) !== null || get(layerEffectsPanelOpen));
}
function closeMobileSheets(): void {
	closeMobileSheet();
	if (get(layerEffectsPanelOpen)) closeLayerEffectsPanel();
}

export class TouchGestures {
	private readonly points = new Map<number, Point>();
	private active = false;
	private first: PointerEvent | null = null;
	private last: Gesture | null = null;
	/** Phone layout with a bottom sheet open: the canvas stays live for the
	 * view (no scrim). One finger pans instead of painting, two fingers
	 * pinch as usual, and a plain tap closes the sheet. */
	private sheetPan: { id: number; last: Point; start: Point; moved: boolean } | null = null;
	private readonly tools: CanvasTools;

	constructor(tools: CanvasTools) {
		this.tools = tools;
	}

	/** Listens on the canvas until `signal` aborts. Runs in the CAPTURE phase,
	 * before any tool sees the event (attach it first, so it also wins
	 * at-target). */
	attach(host: HTMLElement, signal: AbortSignal): void {
		const options = { capture: true, signal };
		host.addEventListener('pointerdown', (e) => this.down(e), options);
		host.addEventListener('pointermove', (e) => this.move(e), options);
		host.addEventListener('pointerup', (e) => this.end(e), options);
		host.addEventListener('pointercancel', (e) => this.end(e), options);
		// A finger lifted outside the canvas (pointer capture lost) never
		// reaches the host: forget it anyway so it cannot linger as a
		// phantom "first finger".
		const forget = (e: PointerEvent) => {
			if (e.pointerType !== 'touch' || !this.points.has(e.pointerId)) return;
			if (host.contains(e.target as Node)) return; // the host handles its own
			this.points.delete(e.pointerId);
			if (this.first?.pointerId === e.pointerId) this.first = null;
			if (this.sheetPan?.id === e.pointerId) this.sheetPan = null;
			this.last = this.snapshot();
			if (this.points.size === 0) this.active = false;
		};
		window.addEventListener('pointerup', forget, options);
		window.addEventListener('pointercancel', forget, options);
	}

	private snapshot(): Gesture | null {
		const pts = [...this.points.values()];
		if (pts.length < 2) return null;
		const [a, b] = pts;
		return { mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, dist: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)) };
	}

	private down(e: PointerEvent): void {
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
			if (this.first && this.first.pointerId !== e.pointerId) handleEndPointer(this.first, this.tools);
			this.points.clear();
			this.active = false;
			this.last = null;
			this.sheetPan = null;
			this.first = null;
		}
		this.points.set(e.pointerId, this.tools.view.screenPoint(e));
		// Same view-only finger while an effect dialog shows its live preview:
		// a tool action would swap the layer texture back and the preview
		// would vanish (e.g. the first finger of a pinch starting a stroke).
		const previewing = this.tools.view.ready && getEditorRenderer().hasActiveLayerFilterPreview();
		if (this.points.size === 1 && !this.active && (mobileSheetOpen() || previewing)) {
			e.stopImmediatePropagation();
			e.preventDefault();
			const p = this.tools.view.screenPoint(e);
			this.sheetPan = { id: e.pointerId, last: p, start: p, moved: false };
			this.first = null;
			this.tools.view.capturePointer(e);
			return;
		}
		if (this.sheetPan) this.sheetPan.moved = true; // a pinch is not a tap
		if (this.points.size === 1 && !this.active) {
			this.first = e; // let the tool handle the first finger
			return;
		}
		// Second (or later) finger: this is a view gesture.
		e.stopImmediatePropagation();
		e.preventDefault();
		if (!this.active) {
			this.active = true;
			if (this.first) handleCancelPointer(this.first, this.tools);
			// View-dependent drafts would be orphaned by the zoom (same as the wheel).
			const { text, shape, line, gradient } = this.tools;
			if (text.draft) void text.commit();
			if (shape.draft) shape.cancel();
			if (line.draft?.drawing) line.cancel();
			if (gradient.draft?.drawing) gradient.cancel();
		}
		this.tools.view.capturePointer(e);
		this.last = this.snapshot();
	}

	private move(e: PointerEvent): void {
		if (e.pointerType !== 'touch' || !this.points.has(e.pointerId)) return;
		const p = this.tools.view.screenPoint(e);
		this.points.set(e.pointerId, p);
		if (!this.active) {
			if (this.sheetPan?.id !== e.pointerId) return;
			e.stopImmediatePropagation();
			if (Math.hypot(p.x - this.sheetPan.start.x, p.y - this.sheetPan.start.y) > 8) this.sheetPan.moved = true;
			const doc = documentRegistry.active;
			if (this.sheetPan.moved && doc && this.tools.view.ready) {
				this.tools.setView({
					...doc.view,
					panX: doc.view.panX + p.x - this.sheetPan.last.x,
					panY: doc.view.panY + p.y - this.sheetPan.last.y
				});
			}
			this.sheetPan.last = p;
			return;
		}
		e.stopImmediatePropagation();
		const now = this.snapshot();
		const doc = documentRegistry.active;
		if (!now || !this.last || !doc || !this.tools.view.ready) {
			this.last = now;
			return;
		}
		let view = zoomBy(doc.view, now.mid, now.dist / this.last.dist);
		view = { ...view, panX: view.panX + now.mid.x - this.last.mid.x, panY: view.panY + now.mid.y - this.last.mid.y };
		this.last = now;
		this.tools.setView(view);
	}

	private end(e: PointerEvent): void {
		if (e.pointerType !== 'touch') return;
		this.points.delete(e.pointerId);
		if (this.first?.pointerId === e.pointerId) this.first = null;
		if (this.sheetPan?.id === e.pointerId) {
			const tap = !this.sheetPan.moved && e.type === 'pointerup';
			this.sheetPan = null;
			if (!this.active) {
				e.stopImmediatePropagation();
				if (tap) closeMobileSheets();
				return;
			}
		}
		if (!this.active) return;
		e.stopImmediatePropagation();
		this.last = this.snapshot();
		if (this.points.size === 0) this.active = false;
	}
}
