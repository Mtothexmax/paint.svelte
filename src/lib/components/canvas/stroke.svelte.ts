// Layer: components/canvas. A brush stroke in progress: the engine that paints
// it and the pointer that draws it.
import type { Point } from '../../core/geometry';
import { get } from 'svelte/store';
import { brushPressure, brushSmoothing } from '../../state/ui';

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
	if (!get(brushPressure)) return 1;
	if (e.pointerType === 'pen') return e.pressure > 0 ? e.pressure : 0.5;
	if (e.pointerType !== 'touch') return 1;
	// Without real pressure browsers report 0.5 (or 0 / 1) for a touch.
	// Fingers seldom press past about 0.5: that much counts as full.
	if (e.pressure > 0 && e.pressure < 1 && e.pressure !== 0.5) return clamp01((e.pressure - 0.03) / 0.45);
	// Contact size in CSS px; 1 (or 0) when the phone does not know it. A
	// light fingertip touches about 15 px across, a flat finger 40 px.
	const d = Math.max(e.width || 0, e.height || 0);
	if (d > 2) return clamp01((d - 14) / 26);
	return 1;
}

const clamp01 = (v: number) => Math.max(0.03, Math.min(1, v));

/** A pointer position in CSS px on the screen, with its pressure. */
type ScreenPoint = { x: number; y: number; pressure: number };

/** Smoothing: the stroke follows the pointer like a weight on a string this
 * long (CSS px, so the same at every zoom): small wobbles of the hand or
 * finger stay inside it and never reach the picture. */
export const SMOOTHING_STRING = 12;

export class Stroke<E extends StrokeEngine> {
	/** Created at the first stroke, then kept. */
	engine: E | null = null;
	active = $state(false);
	private pointerId = -1;
	/** The last few points the curve passes through (screen space). */
	private ctrl: ScreenPoint[] = [];
	/** Where the smoothed pen is (screen space). */
	private pen: ScreenPoint | null = null;
	private smoothing = false;
	private toImage: ((sp: { clientX: number; clientY: number }) => Point) | null = null;

	start(e: PointerEvent): void {
		this.active = true;
		this.pointerId = e.pointerId;
		this.smoothing = get(brushSmoothing);
		this.pen = { x: e.clientX, y: e.clientY, pressure: penPressure(e) };
		this.ctrl = [this.pen];
		this.toImage = null;
	}

	/** Every position the pointer passed since the last event (browsers
	 * report up to 1000 a second but dispatch one event per frame), then
	 * optionally smoothed, then joined by a curve instead of corners. */
	private feed(e: PointerEvent): void {
		const all = typeof e.getCoalescedEvents === 'function' ? e.getCoalescedEvents() : [];
		for (const ev of all.length ? all : [e]) {
			let p: ScreenPoint = { x: ev.clientX, y: ev.clientY, pressure: penPressure(ev) };
			if (this.smoothing && this.pen) {
				const dx = p.x - this.pen.x;
				const dy = p.y - this.pen.y;
				const d = Math.hypot(dx, dy);
				if (d <= SMOOTHING_STRING) continue;
				const f = (d - SMOOTHING_STRING) / d;
				p = { x: this.pen.x + dx * f, y: this.pen.y + dy * f, pressure: p.pressure };
			}
			this.addControl(p);
		}
	}

	private addControl(p: ScreenPoint): void {
		const last = this.ctrl[this.ctrl.length - 1];
		if (last && Math.hypot(p.x - last.x, p.y - last.y) < 0.75) return;
		this.pen = p;
		this.ctrl.push(p);
		if (this.ctrl.length > 4) this.ctrl.shift();
		// The segment between the second-to-last and the last point but one
		// is final once a point after it is known.
		const n = this.ctrl.length;
		if (n >= 3) this.emit(this.ctrl[n - 4] ?? this.ctrl[n - 3], this.ctrl[n - 3], this.ctrl[n - 2], this.ctrl[n - 1]);
	}

	/** Catmull-Rom from b to c (a and d shape the bends), in steps of about
	 * two screen px. */
	private emit(a: ScreenPoint, b: ScreenPoint, c: ScreenPoint, d: ScreenPoint): void {
		if (!this.engine || !this.toImage) return;
		const steps = Math.max(1, Math.ceil(Math.hypot(c.x - b.x, c.y - b.y) / 2));
		for (let i = 1; i <= steps; i++) {
			const t = i / steps;
			const t2 = t * t;
			const t3 = t2 * t;
			const k = (p0: number, p1: number, p2: number, p3: number) =>
				0.5 * (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3);
			const img = this.toImage({ clientX: k(a.x, b.x, c.x, d.x), clientY: k(a.y, b.y, c.y, d.y) });
			this.engine.lineTo({ ...img, pressure: b.pressure + (c.pressure - b.pressure) * t });
		}
	}

	/** The last bit of the curve, up to the last point. */
	private flush(): void {
		const n = this.ctrl.length;
		if (n >= 2) this.emit(this.ctrl[n - 3] ?? this.ctrl[n - 2], this.ctrl[n - 2], this.ctrl[n - 1], this.ctrl[n - 1]);
		this.ctrl = [];
	}

	/** The stroke is drawn by this pointer. */
	owns(e: PointerEvent): boolean {
		return this.active && e.pointerId === this.pointerId;
	}

	/** `toImage` maps a screen position into the picture; without it the
	 * event's own point is used as is (no curve, no smoothing). */
	moveTo(e: PointerEvent, img: Point, toImage?: (sp: { clientX: number; clientY: number }) => Point): void {
		if (!this.owns(e)) return;
		if (!toImage) {
			this.engine?.lineTo({ ...img, pressure: penPressure(e) });
			return;
		}
		this.toImage = toImage;
		this.feed(e);
	}

	finish(): void {
		this.flush();
		this.engine?.finish();
		this.end();
	}

	/** Throws the stroke away. */
	cancel(): void {
		this.engine?.cancel();
		this.end();
	}

	private end(): void {
		this.ctrl = [];
		this.pen = null;
		this.active = false;
		this.pointerId = -1;
	}
}
