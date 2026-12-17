// Layer: components/canvas. The canvas element with the view on the picture:
// page position <-> image pixel, pointer capture, size and status bar.
import type { ImageDocument, ViewState } from '../../core/document/ImageDocument';
import { documentRegistry } from '../../core/document/registry';
import type { Point } from '../../core/geometry';
import { getEditorRenderer } from '../../render/EditorRenderer';
import { imageToScreen, screenToImage, viewAfterResize } from '../../render/Viewport';
import { statusBar } from '../../state/ui';

export class CanvasView {
	/** The renderer is up. */
	ready = false;
	/** The active document's view, for what is drawn over the canvas. */
	shown = $state.raw<ViewState>({ zoom: 1, panX: 0, panY: 0 });
	/** The element around the canvas; it takes all pointer events. */
	readonly element: () => HTMLElement;
	/** Drawing-buffer size at the previous resize — views follow size changes. */
	private lastSize: { width: number; height: number } | null = null;

	constructor(element: () => HTMLElement) {
		this.element = element;
	}

	screenPoint(e: { clientX: number; clientY: number }): Point {
		const rect = this.element().getBoundingClientRect();
		return { x: e.clientX - rect.left, y: e.clientY - rect.top };
	}

	imageFromScreen(sp: Point): Point {
		return screenToImage(documentRegistry.active!.view, sp.x, sp.y);
	}

	/** Pointer event → image-pixel coordinates (host-relative client point). */
	pointerToImage(e: PointerEvent): Point {
		return this.imageFromScreen(this.screenPoint(e));
	}

	/** Image pixels → screen, for what is drawn over the canvas. */
	toScreen(points: Point[]): Point[] {
		return points.map((p) => imageToScreen(this.shown, p.x, p.y));
	}

	capturePointer(e: PointerEvent, element: HTMLElement = this.element()): void {
		try {
			element.setPointerCapture(e.pointerId);
		} catch {
			/* ignore */
		}
	}

	releasePointer(e: PointerEvent): void {
		try {
			this.element().releasePointerCapture(e.pointerId);
		} catch {
			/* ignore */
		}
	}

	updateStatus(doc: ImageDocument | null = documentRegistry.active, cursor?: Point): void {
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

	/** Status bar: the pixel under the pointer (the last one while beside
	 * the picture). */
	showPointer(sp: Point): void {
		const doc = documentRegistry.active;
		if (!doc || !this.ready) return;
		const img = this.imageFromScreen(sp);
		const inside = img.x >= 0 && img.y >= 0 && img.x < doc.width && img.y < doc.height;
		this.updateStatus(doc, inside ? img : undefined);
	}

	measure(): void {
		if (!this.ready) return;
		const w = Math.max(1, Math.round(this.element().clientWidth));
		const h = Math.max(1, Math.round(this.element().clientHeight));
		const renderer = getEditorRenderer();
		// Views move with the drawing buffer, not with the element: the buffer
		// resize is throttled, and until it lands the old-size canvas stays
		// centred in the host (see the markup), so the picture stays put.
		renderer.resize(w, h, (width, height) => {
			const from = this.lastSize;
			const to = { width, height };
			if (from && (width !== from.width || height !== from.height)) {
				for (const doc of documentRegistry.all) {
					doc.view = viewAfterResize(doc.view, doc.width, doc.height, from, to);
				}
			}
			this.lastSize = to;
			renderer.refreshActiveView();
		});
	}
}

/** The point next to `at` (screen px), or -1: a press close by is enough. */
export function nearestPoint(points: Point[], at: Point, within = 14): number {
	let best = -1;
	let bestDist = within;
	points.forEach((p, i) => {
		const d = Math.hypot(at.x - p.x, at.y - p.y);
		if (d <= bestDist) {
			bestDist = d;
			best = i;
		}
	});
	return best;
}
