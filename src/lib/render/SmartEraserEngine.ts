// Layer: render (pixi). Smart eraser (a background eraser): under the brush it
// removes only what looks like the colour under the brush CENTRE and keeps
// everything else — so you can run along the edge of an object and the
// background goes while the object stays.
//
// Per dab (the colour is re-sampled at every dab, so it follows a background
// that changes along the stroke):
//   1. Sample the colour at the dab centre (3×3 mean, CIE Lab).
//   2. Every pixel of the dab is compared to it with ΔE 2000. Clearly the
//      same colour (ΔE ≤ 40 % of the tolerance) → seed "erase"; clearly
//      different (ΔE ≥ the tolerance) → seed "keep".
//   3. The pixels in between — anti-aliased edges, hair, fur, haze — are
//      decided by a Random Walker (Grady 2006, see randomWalker.ts): how
//      likely a walk from that pixel, which avoids crossing colour edges,
//      reaches an "erase" seed first. That probability is how much of the
//      pixel is erased, so edges come out soft instead of jagged.
// Erasing accumulates source-over like the brush (opacity, hardness fall-off),
// only alpha changes, and a selection limits the stroke.
//
// Same structure as the Recolor brush: one read of the layer when the stroke
// starts, every batch rewrites only the touched rectangle of a working copy
// (the live preview is exactly what gets committed), one undoable step.

import { CanvasSource, Container, Graphics, Sprite, Texture } from 'pixi.js';
import type { Point } from '../core/geometry';
import type { ImageDocument } from '../core/document/ImageDocument';
import { documentRegistry } from '../core/document/registry';
import type { Layer, SurfaceId } from '../core/layers/Layer';
import type { EditorRenderer } from './EditorRenderer';
import { makeDab } from './RecolorEngine';
import { extractStraightRegion } from './readback';
import { deltaE00, toLab, toleranceToDeltaE } from './smartWand';
import { randomWalker, UNKNOWN } from './randomWalker';

export interface SmartEraserSettings {
	size: number; // dab diameter in image px
	opacity: number; // 0..1
	hardness: number; // 0..1
	spacingRatio?: number;
	/** 0..100 (%): how different from the sampled colour a pixel may be and
	 * still be erased (mapped to ΔE 2000 like the smart magic wand). */
	tolerance: number;
}

interface Box {
	x0: number;
	y0: number;
	x1: number;
	y1: number;
}

/** Below this share of the tolerance a pixel is surely "erase". */
const SURE_ERASE = 0.4;

export class SmartEraserEngine {
	private renderer: EditorRenderer;
	private doc: ImageDocument | null = null;
	private layer: Layer | null = null;
	private settings: SmartEraserSettings | null = null;
	private beforeId: SurfaceId | null = null;
	private workId: SurfaceId | null = null;
	private active = false;
	private lastDab: Point | null = null;
	private acc = 0;
	private stamped = false;
	private orig: Uint8ClampedArray | null = null;
	private sel: Uint8ClampedArray | null = null;
	/** Accumulated erase amount 0..1 per pixel. */
	private erase: Float32Array | null = null;
	private dab: { dim: number; alpha: Float32Array } | null = null;
	private pending: Box | null = null;

	constructor(renderer: EditorRenderer) {
		this.renderer = renderer;
	}

	get drawing(): boolean {
		return this.active;
	}

	begin(settings: SmartEraserSettings, start: Point): boolean {
		const doc = documentRegistry.active;
		const layer = doc?.activeLayer;
		if (!doc || !layer) return false;
		const renderer = this.renderer;
		const surfaces = renderer.surfaces;
		if (!surfaces.has(layer.surfaceId)) return false;
		const W = doc.width;
		const H = doc.height;
		let orig: Uint8ClampedArray;
		try {
			const r = extractStraightRegion(renderer, surfaces.getTexture(layer.surfaceId), 0, 0, W, H);
			if (r.width !== W || r.height !== H) return false;
			orig = r.pixels;
		} catch {
			return false;
		}
		let sel: Uint8ClampedArray | null = null;
		if (doc.selection.active && doc.selection.maskId && surfaces.has(doc.selection.maskId)) {
			try {
				const m = extractStraightRegion(renderer, surfaces.getTexture(doc.selection.maskId), 0, 0, W, H);
				if (m.width === W && m.height === H) {
					sel = new Uint8ClampedArray(W * H);
					for (let i = 0; i < W * H; i++) sel[i] = (m.pixels[i * 4] * m.pixels[i * 4 + 3]) / 255;
				}
			} catch {
				sel = null;
			}
		}
		this.doc = doc;
		this.layer = layer;
		// Every dab solves a small system: keep them a bit further apart than
		// the plain brush (each dab already covers its whole disc).
		this.settings = { ...settings, spacingRatio: Math.max(0.25, settings.spacingRatio ?? 0.25) };
		this.orig = orig;
		this.sel = sel;
		this.erase = new Float32Array(W * H);
		this.dab = makeDab(settings.size, settings.hardness);
		this.beforeId = layer.surfaceId;
		const workId = surfaces.copyRegion(layer.surfaceId, { x: 0, y: 0, width: W, height: H });
		this.workId = workId;
		layer.surfaceId = workId;
		renderer.rebuildActiveLayers();
		this.active = true;
		this.lastDab = null;
		this.acc = 0;
		this.stamped = false;
		this.pending = null;
		this.stamp(start);
		this.flush();
		return true;
	}

	lineTo(p: Point): void {
		if (!this.active || !this.doc || !this.settings) return;
		const step = Math.max(1, this.settings.size * (this.settings.spacingRatio ?? 0.25));
		if (!this.lastDab) {
			this.stamp(p);
			this.flush();
			return;
		}
		let dx = p.x - this.lastDab.x;
		let dy = p.y - this.lastDab.y;
		let dist = Math.hypot(dx, dy);
		while (this.acc + dist >= step && dist > 1e-6) {
			const t = (step - this.acc) / dist;
			const nx = this.lastDab.x + dx * t;
			const ny = this.lastDab.y + dy * t;
			this.stamp({ x: nx, y: ny });
			dx = p.x - nx;
			dy = p.y - ny;
			dist = Math.hypot(dx, dy);
			this.acc = 0;
		}
		this.acc += dist;
		this.flush();
	}

	/** One dab: sample, seed, Random Walker, accumulate the erase amount. */
	private stamp(at: Point): void {
		const doc = this.doc;
		const s = this.settings;
		const erase = this.erase;
		const orig = this.orig;
		const dab = this.dab;
		if (!doc || !s || !erase || !orig || !dab) return;
		const W = doc.width;
		const H = doc.height;
		const ox = Math.round(at.x - dab.dim / 2);
		const oy = Math.round(at.y - dab.dim / 2);
		const x0 = Math.max(0, ox);
		const y0 = Math.max(0, oy);
		const x1 = Math.min(W, ox + dab.dim);
		const y1 = Math.min(H, oy + dab.dim);
		this.lastDab = { x: at.x, y: at.y };
		this.stamped = true;
		if (x1 <= x0 || y1 <= y0) return;

		// 1. The colour to erase: mean Lab of the visible pixels around the centre.
		const cx = Math.min(W - 1, Math.max(0, Math.floor(at.x)));
		const cy = Math.min(H - 1, Math.max(0, Math.floor(at.y)));
		const tmp = new Float64Array(3);
		let sL = 0;
		let sa = 0;
		let sb = 0;
		let sn = 0;
		for (let y = Math.max(0, cy - 1); y <= Math.min(H - 1, cy + 1); y++) {
			for (let x = Math.max(0, cx - 1); x <= Math.min(W - 1, cx + 1); x++) {
				const o = (y * W + x) * 4;
				if (orig[o + 3] < 8) continue;
				toLab(orig[o], orig[o + 1], orig[o + 2], tmp);
				sL += tmp[0];
				sa += tmp[1];
				sb += tmp[2];
				sn++;
			}
		}
		if (sn === 0) return; // already transparent under the centre: nothing to sample
		sL /= sn;
		sa /= sn;
		sb /= sn;

		// 2. Seeds from ΔE 2000 to the sampled colour.
		const ww = x1 - x0;
		const wh = y1 - y0;
		const nw = ww * wh;
		const lab = new Float32Array(nw * 3);
		const label = new Int8Array(nw);
		const prior = new Float32Array(nw);
		const hi = Math.max(1, toleranceToDeltaE(s.tolerance));
		const lo = hi * SURE_ERASE;
		let eraseSeeds = 0;
		for (let y = 0; y < wh; y++) {
			for (let x = 0; x < ww; x++) {
				const k = y * ww + x;
				const o = ((y0 + y) * W + x0 + x) * 4;
				const q = k * 3;
				if (orig[o + 3] === 0) {
					// Nothing left to erase; counts as background (also for the
					// edge weights, so the hole does not look like an edge).
					lab[q] = sL;
					lab[q + 1] = sa;
					lab[q + 2] = sb;
					label[k] = 1;
					prior[k] = 1;
					continue;
				}
				toLab(orig[o], orig[o + 1], orig[o + 2], tmp);
				lab[q] = tmp[0];
				lab[q + 1] = tmp[1];
				lab[q + 2] = tmp[2];
				const d = deltaE00(sL, sa, sb, tmp[0], tmp[1], tmp[2]);
				if (d <= lo) {
					label[k] = 1;
					prior[k] = 1;
					eraseSeeds++;
				} else if (d >= hi) {
					label[k] = 0;
					prior[k] = 0;
				} else {
					label[k] = UNKNOWN;
					prior[k] = (hi - d) / (hi - lo);
				}
			}
		}
		if (eraseSeeds === 0) return;

		// 3. Random Walker decides the uncertain pixels.
		const prob = randomWalker(lab, ww, wh, label, prior);

		// 4. Accumulate: erase += dab · opacity · probability (source-over).
		const op = s.opacity;
		for (let y = y0; y < y1; y++) {
			const drow = (y - oy) * dab.dim - ox;
			const wrow = (y - y0) * ww - x0;
			const crow = y * W;
			for (let x = x0; x < x1; x++) {
				const a = dab.alpha[drow + x] * op * prob[wrow + x];
				if (a <= 0) continue;
				const e = erase[crow + x];
				erase[crow + x] = e + a * (1 - e);
			}
		}
		const p = this.pending;
		if (!p) this.pending = { x0, y0, x1, y1 };
		else {
			p.x0 = Math.min(p.x0, x0);
			p.y0 = Math.min(p.y0, y0);
			p.x1 = Math.max(p.x1, x1);
			p.y1 = Math.max(p.y1, y1);
		}
	}

	/** Re-derives the area touched since the last flush into the work copy. */
	private flush(): void {
		const box = this.pending;
		this.pending = null;
		const doc = this.doc;
		const orig = this.orig;
		const erase = this.erase;
		const workId = this.workId;
		if (!box || !doc || !orig || !erase || !workId) return;
		const surfaces = this.renderer.surfaces;
		if (!surfaces.has(workId)) return;
		const W = doc.width;
		const rw = box.x1 - box.x0;
		const rh = box.y1 - box.y0;
		if (rw < 1 || rh < 1) return;
		const sel = this.sel;
		const patch = document.createElement('canvas');
		patch.width = rw;
		patch.height = rh;
		const ctx = patch.getContext('2d');
		if (!ctx) return;
		const img = ctx.createImageData(rw, rh);
		const out = img.data;
		for (let y = 0; y < rh; y++) {
			for (let x = 0; x < rw; x++) {
				const i = (box.y0 + y) * W + box.x0 + x;
				const o = i * 4;
				const p = (y * rw + x) * 4;
				let k = erase[i];
				if (sel) k *= sel[i] / 255;
				out[p] = orig[o];
				out[p + 1] = orig[o + 1];
				out[p + 2] = orig[o + 2];
				out[p + 3] = orig[o + 3] * (1 - k);
			}
		}
		ctx.putImageData(img, 0, 0);
		const holder = new Container();
		const hole = new Graphics();
		hole.rect(box.x0, box.y0, rw, rh).fill(0xffffff);
		hole.blendMode = 'erase';
		holder.addChild(hole);
		const tex = new Texture({ source: new CanvasSource({ resource: patch }) });
		const sprite = new Sprite(tex);
		sprite.position.set(box.x0, box.y0);
		holder.addChild(sprite);
		surfaces.renderInto(surfaces.getTexture(workId), holder, false);
		holder.destroy({ children: true });
		tex.destroy(true);
	}

	finish(): boolean {
		if (!this.active || !this.doc || !this.layer || !this.workId || !this.beforeId) {
			this.reset();
			return false;
		}
		this.flush();
		if (!this.stamped) {
			this.cancel();
			return false;
		}
		const doc = this.doc;
		const layer = this.layer;
		const { workId, beforeId } = this;
		const renderer = this.renderer;
		const surfaces = renderer.surfaces;
		doc.history.push({
			label: 'Smart Eraser',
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
		if (this.active && this.layer && this.beforeId && this.layer.surfaceId === this.workId) {
			this.layer.surfaceId = this.beforeId;
			this.renderer.rebuildActiveLayers();
		}
		if (this.active && this.workId && this.renderer.surfaces.has(this.workId)) {
			this.renderer.surfaces.dispose(this.workId);
		}
		this.reset();
	}

	private reset(): void {
		this.doc = null;
		this.layer = null;
		this.settings = null;
		this.beforeId = null;
		this.workId = null;
		this.active = false;
		this.lastDab = null;
		this.acc = 0;
		this.stamped = false;
		this.orig = null;
		this.sel = null;
		this.erase = null;
		this.dab = null;
		this.pending = null;
	}
}
