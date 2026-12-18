// Layer: components/canvas. A brush stroke in progress: the engine that paints
// it and the pointer that draws it.
import type { Point } from '../../core/geometry';

interface StrokeEngine {
	lineTo(p: Point & { pressure?: number }): unknown;
	finish(): void;
	cancel(): void;
}

/**
 * How hard the stroke presses, 0..1. A pen reports its pressure (also in the
 * Android app, where the WebView passes it on). A finger: some phones report
 * a real pressure, others only how big the touching area is (a flatter,
 * harder press covers more), and many neither: then, like a mouse, full.
 */
export function penPressure(e: PointerEvent): number {
	if (e.pointerType === 'pen') return e.pressure > 0 ? e.pressure : 0.5;
	if (e.pointerType !== 'touch') return 1;
	// Without real pressure browsers report 0.5 (or 0 / 1) for a touch.
	if (e.pressure > 0 && e.pressure < 1 && e.pressure !== 0.5) return e.pressure;
	// Contact size in CSS px; 1 (or 0) when the phone does not know it. A
	// light fingertip touches about 20 px across, a pressed thumb 60 px.
	const d = Math.max(e.width || 0, e.height || 0);
	if (d > 2) return Math.max(0.1, Math.min(1, (d - 12) / 40));
	return 1;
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
		if (this.owns(e)) this.engine?.lineTo({ ...img, pressure: penPressure(e) });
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
