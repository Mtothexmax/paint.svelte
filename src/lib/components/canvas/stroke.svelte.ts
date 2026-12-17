// Layer: components/canvas. A brush stroke in progress: the engine that paints
// it and the pointer that draws it.
import type { Point } from '../../core/geometry';

interface StrokeEngine {
	lineTo(p: Point): unknown;
	finish(): void;
	cancel(): void;
}

export class Stroke<E extends StrokeEngine> {
	/** Created at the first stroke, then kept. */
	engine: E | null = null;
	active = $state(false);
	private pointerId = -1;

	start(e: PointerEvent): void {
		this.active = true;
		this.pointerId = e.pointerId;
	}

	/** The stroke is drawn by this pointer. */
	owns(e: PointerEvent): boolean {
		return this.active && e.pointerId === this.pointerId;
	}

	moveTo(e: PointerEvent, img: Point): void {
		if (this.owns(e)) this.engine?.lineTo(img);
	}

	finish(): void {
		this.engine?.finish();
		this.end();
	}

	/** Throws the stroke away. */
	cancel(): void {
		this.engine?.cancel();
		this.end();
	}

	private end(): void {
		this.active = false;
		this.pointerId = -1;
	}
}
