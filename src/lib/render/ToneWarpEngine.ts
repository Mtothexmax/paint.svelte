// Layer: render (pixi). The brush's two non-painting modes:
//
// - exposure: brightens (> 0) or darkens (< 0) what the brush passes over,
//   up to ±2 stops at full coverage. Coverage accumulates like brush paint
//   (soft dab × opacity, "over"), and every pixel is recomputed from the
//   ORIGINAL, so going over a spot again never blows it out beyond the set
//   exposure. Shadows / midtones / highlights (0..1 each) set how much each
//   tonal range of the ORIGINAL pixel is affected (smooth luminance weights
//   that add up to 1), like Photoshop's Dodge/Burn range.
// - warp: pushes the pixels under the brush along the stroke direction
//   (liquify "forward warp"); strength scales how far they follow. Other
//   warp modes: blur (softens what the brush passes over), bulge (magnifies
//   from the brush centre outwards) and pinch (pulls towards the centre).
//   Blur / bulge / pinch keep working while the brush is held still.
//
// The layer is read back once per stroke; dabs work on the CPU copy and only
// the changed rectangle is uploaded into a live working surface (one small
// texture per animation frame). The selection limits both modes. One
// undoable surface swap on finish, like a brush stroke.

import { CanvasSource, Container, Sprite, Texture } from 'pixi.js';
import type { Point } from '../core/geometry';
import type { ImageDocument } from '../core/document/ImageDocument';
import { documentRegistry } from '../core/document/registry';
import type { Layer, SurfaceId } from '../core/layers/Layer';
import type { EditorRenderer } from './EditorRenderer';
import { stampDabFalloff } from './CloneEngine';
import { extractStraightBytes } from './readback';

export type ToneWarpMode = 'exposure' | 'warp';
export type WarpMode = 'push' | 'blur' | 'bulge' | 'pinch';

/**
 * How the exposure brush changes a pixel. The amount's sign picks the
 * direction; paired modes use their lighten op for > 0, darken op for < 0.
 * - exposure: photographic stops (×2^n)
 * - add: linear dodge / linear burn (adds or subtracts brightness)
 * - screen: screen (lighten) / multiply (darken)
 * - softLight / overlay: contrast-aware blend with a grey 0.5 ± amount/2
 * - colorDodge: colour dodge / colour burn
 */
export type ExposureBlend = 'exposure' | 'add' | 'screen' | 'softLight' | 'overlay' | 'colorDodge';

/** One channel (0..1) blended toward lighter (e > 0) or darker (e < 0). */
function blendChannel(mode: ExposureBlend, v: number, e: number): number {
	const g = Math.abs(e);
	switch (mode) {
		case 'add':
			return v + e;
		case 'screen':
			return e >= 0 ? 1 - (1 - v) * (1 - g) : v * (1 - g);
		case 'softLight': {
			const b = 0.5 + e / 2;
			return b <= 0.5
				? v - (1 - 2 * b) * v * (1 - v)
				: v + (2 * b - 1) * ((v <= 0.25 ? ((16 * v - 12) * v + 4) * v : Math.sqrt(v)) - v);
		}
		case 'overlay': {
			const b = 0.5 + e / 2;
			return v <= 0.5 ? 2 * v * b : 1 - 2 * (1 - v) * (1 - b);
		}
		case 'colorDodge':
			return e >= 0 ? Math.min(1, v / Math.max(1e-3, 1 - g)) : 1 - Math.min(1, (1 - v) / Math.max(1e-3, 1 - g));
		default:
			return v * Math.pow(2, e * 2);
	}
}

export interface ToneWarpSettings {
	mode: ToneWarpMode;
	size: number; // dab diameter, image px
	opacity: number; // 0..1
	hardness: number; // 0..1
	/** exposure: -100..100 (−2..+2 stops at full coverage) */
	exposure: number;
	/** exposure: blend mode (default 'exposure') */
	blend?: ExposureBlend;
	/** exposure: how strongly shadows / midtones / highlights react, 0..1 */
	shadows?: number;
	midtones?: number;
	highlights?: number;
	/** warp: 0..100 */
	strength: number;
	/** warp: what the warp brush does (default 'push') */
	warpMode?: WarpMode;
}

interface Rect4 {
	x0: number;
	y0: number;
	x1: number;
	y1: number;
}

export class ToneWarpEngine {
	private renderer: EditorRenderer;
	private doc: ImageDocument | null = null;
	private layer: Layer | null = null;
	private s: ToneWarpSettings | null = null;
	private beforeId: SurfaceId | null = null;
	private workId: SurfaceId | null = null;
	private w = 0;
	private h = 0;
	private orig: Uint8ClampedArray | null = null;
	private buf: Uint8ClampedArray<ArrayBuffer> | null = null;
	private cov: Float32Array | null = null;
	private sel: Uint8Array | null = null;
	private image: ImageData | null = null;
	private upload: HTMLCanvasElement | null = null;
	private dirty: Rect4 | null = null;
	private frame = 0;
	private active = false;
	/** blur / bulge / pinch: re-applies the dab while the brush is held still. */
	private holdTimer: ReturnType<typeof setInterval> | null = null;
	private lastDab: Point | null = null;
	private acc = 0;

	constructor(renderer: EditorRenderer) {
		this.renderer = renderer;
	}

	get drawing(): boolean {
		return this.active;
	}

	begin(settings: ToneWarpSettings, start: Point): boolean {
		const doc = documentRegistry.active;
		const layer = doc?.activeLayer;
		if (!doc || !layer) return false;
		const surfaces = this.renderer.surfaces;
		if (!surfaces.has(layer.surfaceId)) return false;
		this.doc = doc;
		this.layer = layer;
		this.s = settings;
		this.w = doc.width;
		this.h = doc.height;
		this.beforeId = layer.surfaceId;
		const { pixels } = extractStraightBytes(this.renderer, surfaces.getTexture(layer.surfaceId), this.w, this.h);
		this.orig = pixels;
		const buf = new Uint8ClampedArray(new ArrayBuffer(pixels.length));
		buf.set(pixels);
		this.buf = buf;
		this.image = new ImageData(buf, this.w, this.h);
		this.cov = settings.mode === 'exposure' ? new Float32Array(this.w * this.h) : null;
		this.sel = null;
		const maskId = doc.selection.active ? doc.selection.maskId : null;
		if (maskId && surfaces.has(maskId)) {
			const m = extractStraightBytes(this.renderer, surfaces.getTexture(maskId), this.w, this.h).pixels;
			const sel = new Uint8Array(this.w * this.h);
			for (let i = 0; i < sel.length; i++) sel[i] = m[i * 4 + 3];
			this.sel = sel;
		}
		this.workId = surfaces.copyRegion(layer.surfaceId, { x: 0, y: 0, width: this.w, height: this.h });
		layer.surfaceId = this.workId;
		this.renderer.rebuildActiveLayers();
		this.upload = document.createElement('canvas');
		this.active = true;
		this.lastDab = null;
		this.acc = 0;
		this.dirty = null;
		this.dab(start);
		if (settings.mode === 'warp' && (settings.warpMode ?? 'push') !== 'push') {
			this.holdTimer = setInterval(() => {
				if (this.active && this.lastDab) this.dab(this.lastDab);
			}, 60);
		}
		return true;
	}

	lineTo(p: Point): void {
		if (!this.active || !this.s) return;
		const step = Math.max(1, this.s.size * (this.s.mode === 'warp' ? 0.08 : 0.15));
		if (!this.lastDab) {
			this.dab(p);
			return;
		}
		let dx = p.x - this.lastDab.x;
		let dy = p.y - this.lastDab.y;
		let dist = Math.hypot(dx, dy);
		while (this.acc + dist >= step && dist > 1e-6) {
			const t = (step - this.acc) / dist;
			const nx = this.lastDab.x + dx * t;
			const ny = this.lastDab.y + dy * t;
			this.dab({ x: nx, y: ny });
			dx = p.x - nx;
			dy = p.y - ny;
			dist = Math.hypot(dx, dy);
			this.acc = 0;
		}
		this.acc += dist;
	}

	private dab(p: Point): void {
		const s = this.s!;
		const r = s.size / 2;
		const x0 = Math.max(0, Math.floor(p.x - r - 1));
		const y0 = Math.max(0, Math.floor(p.y - r - 1));
		const x1 = Math.min(this.w - 1, Math.ceil(p.x + r + 1));
		const y1 = Math.min(this.h - 1, Math.ceil(p.y + r + 1));
		if (x1 < x0 || y1 < y0) {
			this.lastDab = { ...p };
			return;
		}
		if (s.mode === 'exposure') this.exposeDab(p, r, x0, y0, x1, y1);
		else {
			const wm = s.warpMode ?? 'push';
			if (wm === 'push') {
				if (this.lastDab) this.warpDab(p, r, this.lastDab, x0, y0, x1, y1);
			} else if (wm === 'blur') this.blurDab(p, r, x0, y0, x1, y1);
			else this.radialDab(p, r, wm === 'bulge', x0, y0, x1, y1);
		}
		this.lastDab = { ...p };
		this.markDirty(x0, y0, x1, y1);
	}

	private weight(x: number, y: number, p: Point, r: number): number {
		const f = stampDabFalloff(Math.hypot(x + 0.5 - p.x, y + 0.5 - p.y), r, this.s!.hardness);
		if (f <= 0) return 0;
		return this.sel ? (f * this.sel[y * this.w + x]) / 255 : f;
	}

	private exposeDab(p: Point, r: number, x0: number, y0: number, x1: number, y1: number): void {
		const s = this.s!;
		const orig = this.orig!;
		const buf = this.buf!;
		const cov = this.cov!;
		const e = Math.max(-100, Math.min(100, s.exposure)) / 100;
		const blend = s.blend ?? 'exposure';
		const sh = s.shadows ?? 1;
		const mid = s.midtones ?? 1;
		const hi = s.highlights ?? 1;
		for (let y = y0; y <= y1; y++) {
			for (let x = x0; x <= x1; x++) {
				const a = this.weight(x, y, p, r) * s.opacity;
				if (a <= 0) continue;
				const i = y * this.w + x;
				const c = cov[i] + a * (1 - cov[i]);
				cov[i] = c;
				const o = i * 4;
				// Tonal range of the original pixel: (1−L)², 2L(1−L), L².
				const L = (0.2126 * orig[o] + 0.7152 * orig[o + 1] + 0.0722 * orig[o + 2]) / 255;
				const range = sh * (1 - L) * (1 - L) + mid * 2 * L * (1 - L) + hi * L * L;
				const t = c * range;
				for (let ch = 0; ch < 3; ch++) {
					const v = orig[o + ch] / 255;
					const b = blendChannel(blend, v, e);
					buf[o + ch] = (v + (b - v) * t) * 255;
				}
			}
		}
	}

	private warpDab(p: Point, r: number, prev: Point, x0: number, y0: number, x1: number, y1: number): void {
		const s = this.s!;
		const dx = p.x - prev.x;
		const dy = p.y - prev.y;
		if (dx === 0 && dy === 0) return;
		const amount = (Math.max(0, Math.min(100, s.strength)) / 100) * s.opacity;
		const buf = this.buf!;
		const W = this.w;
		const H = this.h;
		// Snapshot of the area the dab reads from (it may reach up to one
		// step behind the brush).
		const pad = Math.ceil(Math.hypot(dx, dy)) + 2;
		const sx0 = Math.max(0, x0 - pad);
		const sy0 = Math.max(0, y0 - pad);
		const sx1 = Math.min(W - 1, x1 + pad);
		const sy1 = Math.min(H - 1, y1 + pad);
		const sw = sx1 - sx0 + 1;
		const sh = sy1 - sy0 + 1;
		const snap = new Float32Array(sw * sh * 4); // premultiplied
		for (let y = 0; y < sh; y++) {
			for (let x = 0; x < sw; x++) {
				const o = ((sy0 + y) * W + sx0 + x) * 4;
				const t = (y * sw + x) * 4;
				const al = buf[o + 3] / 255;
				snap[t] = buf[o] * al;
				snap[t + 1] = buf[o + 1] * al;
				snap[t + 2] = buf[o + 2] * al;
				snap[t + 3] = buf[o + 3];
			}
		}
		const get = (x: number, y: number, c: number) => {
			const cx = Math.max(0, Math.min(sw - 1, x - sx0));
			const cy = Math.max(0, Math.min(sh - 1, y - sy0));
			return snap[(cy * sw + cx) * 4 + c];
		};
		for (let y = y0; y <= y1; y++) {
			for (let x = x0; x <= x1; x++) {
				const wgt = this.weight(x, y, p, r) * amount;
				if (wgt <= 0) continue;
				// Pull from behind: the pixel takes the colour that was `wgt`
				// of the movement back along the stroke.
				const fx = x - dx * wgt;
				const fy = y - dy * wgt;
				const ix = Math.floor(fx);
				const iy = Math.floor(fy);
				const tx = fx - ix;
				const ty = fy - iy;
				const o = (y * W + x) * 4;
				const v = [0, 0, 0, 0];
				for (let c = 0; c < 4; c++) {
					const a = get(ix, iy, c) * (1 - tx) + get(ix + 1, iy, c) * tx;
					const b = get(ix, iy + 1, c) * (1 - tx) + get(ix + 1, iy + 1, c) * tx;
					v[c] = a * (1 - ty) + b * ty;
				}
				const al = v[3];
				buf[o + 3] = al;
				if (al > 0) {
					const inv = 255 / al;
					buf[o] = v[0] * inv;
					buf[o + 1] = v[1] * inv;
					buf[o + 2] = v[2] * inv;
				}
			}
		}
	}

	/** Bulge (magnify) or pinch around the dab centre: each pixel takes the
	 * colour from slightly closer to (bulge) / further from (pinch) the centre. */
	private radialDab(p: Point, r: number, bulge: boolean, x0: number, y0: number, x1: number, y1: number): void {
		const s = this.s!;
		const k = (Math.max(0, Math.min(100, s.strength)) / 100) * 0.12 * s.opacity;
		if (k <= 0) return;
		const buf = this.buf!;
		const W = this.w;
		const H = this.h;
		const pad = Math.ceil(r * k) + 2;
		const sx0 = Math.max(0, x0 - pad);
		const sy0 = Math.max(0, y0 - pad);
		const sx1 = Math.min(W - 1, x1 + pad);
		const sy1 = Math.min(H - 1, y1 + pad);
		const sw = sx1 - sx0 + 1;
		const sh = sy1 - sy0 + 1;
		const snap = new Float32Array(sw * sh * 4);
		for (let y = 0; y < sh; y++) {
			for (let x = 0; x < sw; x++) {
				const o = ((sy0 + y) * W + sx0 + x) * 4;
				const t = (y * sw + x) * 4;
				const al = buf[o + 3] / 255;
				snap[t] = buf[o] * al;
				snap[t + 1] = buf[o + 1] * al;
				snap[t + 2] = buf[o + 2] * al;
				snap[t + 3] = buf[o + 3];
			}
		}
		const get = (x: number, y: number, c: number) => {
			const cx = Math.max(0, Math.min(sw - 1, x - sx0));
			const cy = Math.max(0, Math.min(sh - 1, y - sy0));
			return snap[(cy * sw + cx) * 4 + c];
		};
		const v = [0, 0, 0, 0];
		for (let y = y0; y <= y1; y++) {
			for (let x = x0; x <= x1; x++) {
				const wgt = this.weight(x, y, p, r);
				if (wgt <= 0) continue;
				const f = bulge ? 1 - k * wgt : 1 + k * wgt;
				const fx = p.x + (x + 0.5 - p.x) * f - 0.5;
				const fy = p.y + (y + 0.5 - p.y) * f - 0.5;
				const ix = Math.floor(fx);
				const iy = Math.floor(fy);
				const tx = fx - ix;
				const ty = fy - iy;
				for (let c = 0; c < 4; c++) {
					const a = get(ix, iy, c) * (1 - tx) + get(ix + 1, iy, c) * tx;
					const b = get(ix, iy + 1, c) * (1 - tx) + get(ix + 1, iy + 1, c) * tx;
					v[c] = a * (1 - ty) + b * ty;
				}
				const o = (y * W + x) * 4;
				const al = v[3];
				buf[o + 3] = al;
				if (al > 0) {
					const inv = 255 / al;
					buf[o] = v[0] * inv;
					buf[o + 1] = v[1] * inv;
					buf[o + 2] = v[2] * inv;
				}
			}
		}
	}

	/** Softens the dab area: box blur (premultiplied, via a summed-area
	 * table over the dab box plus the blur radius) mixed in by falloff. */
	private blurDab(p: Point, r: number, x0: number, y0: number, x1: number, y1: number): void {
		const s = this.s!;
		const amount = Math.max(0, Math.min(100, s.strength)) / 100;
		const br = Math.max(1, Math.round(1 + amount * Math.min(12, r / 3)));
		const mix = amount * s.opacity;
		const buf = this.buf!;
		const W = this.w;
		const H = this.h;
		const sx0 = Math.max(0, x0 - br);
		const sy0 = Math.max(0, y0 - br);
		const sx1 = Math.min(W - 1, x1 + br);
		const sy1 = Math.min(H - 1, y1 + br);
		const sw = sx1 - sx0 + 1;
		const sh = sy1 - sy0 + 1;
		// Summed-area tables (one extra row/column of zeros), premultiplied.
		const sat = new Float64Array((sw + 1) * (sh + 1) * 4);
		for (let y = 0; y < sh; y++) {
			for (let x = 0; x < sw; x++) {
				const o = ((sy0 + y) * W + sx0 + x) * 4;
				const al = buf[o + 3] / 255;
				const t = ((y + 1) * (sw + 1) + x + 1) * 4;
				const up = (y * (sw + 1) + x + 1) * 4;
				const left = ((y + 1) * (sw + 1) + x) * 4;
				const diag = (y * (sw + 1) + x) * 4;
				const v = [buf[o] * al, buf[o + 1] * al, buf[o + 2] * al, buf[o + 3]];
				for (let c = 0; c < 4; c++) sat[t + c] = v[c] + sat[up + c] + sat[left + c] - sat[diag + c];
			}
		}
		const box = (ax: number, ay: number, bx: number, by: number, c: number) =>
			sat[((by + 1) * (sw + 1) + bx + 1) * 4 + c] -
			sat[(ay * (sw + 1) + bx + 1) * 4 + c] -
			sat[((by + 1) * (sw + 1) + ax) * 4 + c] +
			sat[(ay * (sw + 1) + ax) * 4 + c];
		for (let y = y0; y <= y1; y++) {
			for (let x = x0; x <= x1; x++) {
				const wgt = this.weight(x, y, p, r) * mix;
				if (wgt <= 0) continue;
				const ax = Math.max(0, x - br - sx0);
				const ay = Math.max(0, y - br - sy0);
				const bx = Math.min(sw - 1, x + br - sx0);
				const by = Math.min(sh - 1, y + br - sy0);
				const n = (bx - ax + 1) * (by - ay + 1);
				const a = box(ax, ay, bx, by, 3) / n;
				const o = (y * W + x) * 4;
				const curA = buf[o + 3];
				const outA = curA + (a - curA) * wgt;
				for (let c = 0; c < 3; c++) {
					const blurred = a > 0 ? (box(ax, ay, bx, by, c) / n) * (255 / a) : buf[o + c];
					buf[o + c] = buf[o + c] + (blurred - buf[o + c]) * wgt;
				}
				buf[o + 3] = outA;
			}
		}
	}

	private markDirty(x0: number, y0: number, x1: number, y1: number): void {
		const d = this.dirty;
		this.dirty = d
			? { x0: Math.min(d.x0, x0), y0: Math.min(d.y0, y0), x1: Math.max(d.x1, x1), y1: Math.max(d.y1, y1) }
			: { x0, y0, x1, y1 };
		if (!this.frame) this.frame = requestAnimationFrame(() => this.flush());
	}

	/** Uploads the changed rectangle into the live working surface. */
	private flush(): void {
		this.frame = 0;
		const d = this.dirty;
		if (!d || !this.workId || !this.image || !this.upload) return;
		this.dirty = null;
		const surfaces = this.renderer.surfaces;
		if (!surfaces.has(this.workId)) return;
		const dw = d.x1 - d.x0 + 1;
		const dh = d.y1 - d.y0 + 1;
		const canvas = this.upload;
		canvas.width = dw;
		canvas.height = dh;
		const ctx = canvas.getContext('2d');
		if (!ctx) return;
		ctx.putImageData(this.image, -d.x0, -d.y0, d.x0, d.y0, dw, dh);
		const tex = new Texture({ source: new CanvasSource({ resource: canvas }) });
		const sprite = new Sprite(tex);
		sprite.position.set(d.x0, d.y0);
		sprite.blendMode = 'none';
		const holder = new Container();
		holder.addChild(sprite);
		surfaces.renderInto(surfaces.getTexture(this.workId), holder, false);
		holder.destroy({ children: true });
		tex.destroy(true);
	}

	finish(): boolean {
		if (!this.active || !this.doc || !this.layer || !this.workId || !this.beforeId) {
			this.reset();
			return false;
		}
		if (this.holdTimer) clearInterval(this.holdTimer);
		this.holdTimer = null;
		if (this.frame) cancelAnimationFrame(this.frame);
		this.flush();
		const doc = this.doc;
		const layer = this.layer;
		const { workId, beforeId } = this;
		const renderer = this.renderer;
		const surfaces = renderer.surfaces;
		const label = this.s?.mode === 'warp' ? 'Warp Brush' : 'Exposure Brush';
		doc.history.push({
			label,
			memoryBytes: doc.width * doc.height * 4 * 2,
			undo: () => {
				if (layer.surfaceId === workId) {
					layer.surfaceId = beforeId;
					renderer.rebuildActiveLayers();
				}
			},
			redo: () => {
				if (layer.surfaceId === beforeId) {
					layer.surfaceId = workId;
					renderer.rebuildActiveLayers();
				}
			},
			dispose: () => {
				if (layer.surfaceId === workId) surfaces.dispose(beforeId);
				else surfaces.dispose(workId);
			}
		});
		doc.setDirty(true);
		documentRegistry.notifyChange(doc);
		this.reset();
		return true;
	}

	cancel(): void {
		if (this.frame) cancelAnimationFrame(this.frame);
		if (this.active && this.layer && this.beforeId && this.layer.surfaceId === this.workId) {
			this.layer.surfaceId = this.beforeId;
			this.renderer.rebuildActiveLayers();
		}
		if (this.active && this.workId && this.renderer.surfaces.has(this.workId)) this.renderer.surfaces.dispose(this.workId);
		this.reset();
	}

	private reset(): void {
		if (this.holdTimer) clearInterval(this.holdTimer);
		this.holdTimer = null;
		this.doc = null;
		this.layer = null;
		this.s = null;
		this.beforeId = null;
		this.workId = null;
		this.orig = null;
		this.buf = null;
		this.cov = null;
		this.sel = null;
		this.image = null;
		this.upload = null;
		this.dirty = null;
		this.frame = 0;
		this.active = false;
		this.lastDab = null;
		this.acc = 0;
	}
}
