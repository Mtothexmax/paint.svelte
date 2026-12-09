// Layer: render (pixi). Recolor brush (Paint.NET behaviour): under the brush,
// pixels similar to the "from" colour (the secondary / background colour) are
// turned into the "to" colour (the primary / foreground colour); everything
// else is left alone. The right mouse button swaps the two.
//
// The colour is SHIFTED by (to − from) rather than overwritten, so shading,
// texture and anti-aliased edges inside the recoloured area survive, and an
// exact "from" pixel becomes exactly "to". Tolerance decides how far a pixel
// may differ from "from" and still be recoloured (with a soft fall-off near
// the limit). Alpha is always preserved; a selection limits the stroke.
//
// Everything is computed on the CPU from one read of the layer taken when the
// stroke starts: brush coverage accumulates per pixel (source-over, the same
// 8-bit dab falloff as the other brushes), and each pointer batch re-derives
// only the touched rectangle and writes it into the working copy, so the live
// preview is exactly what gets committed. One undoable surface swap.

import { CanvasSource, Container, Graphics, Sprite, Texture } from 'pixi.js';
import type { Point } from '../core/geometry';
import type { RGBA } from '../core/color';
import type { ImageDocument } from '../core/document/ImageDocument';
import { documentRegistry } from '../core/document/registry';
import type { Layer, SurfaceId } from '../core/layers/Layer';
import type { EditorRenderer } from './EditorRenderer';
import { stampDabFalloff } from './CloneEngine';
import { extractStraightRegion } from './readback';

export interface RecolorSettings {
	size: number; // dab diameter in image px
	opacity: number; // 0..1
	hardness: number; // 0..1
	spacingRatio?: number;
	/** 0..1: how different from `from` a pixel may be and still change. */
	tolerance: number;
	/** Colour that is replaced. */
	from: RGBA;
	/** Colour it is replaced with. */
	color: RGBA;
}

interface Box {
	x0: number;
	y0: number;
	x1: number;
	y1: number;
}

/** Max RGB distance (Euclidean, 0..255 per channel). */
const MAX_DIST = Math.sqrt(3) * 255;

export class RecolorEngine {
	private renderer: EditorRenderer;
	private doc: ImageDocument | null = null;
	private layer: Layer | null = null;
	private settings: RecolorSettings | null = null;
	private beforeId: SurfaceId | null = null;
	private workId: SurfaceId | null = null;
	private active = false;
	private lastDab: Point | null = null;
	private acc = 0;
	private stamped = false;
	/** Straight RGBA of the layer at stroke start. */
	private orig: Uint8ClampedArray | null = null;
	/** Selection coverage 0..255 per pixel (null = no selection). */
	private sel: Uint8ClampedArray | null = null;
	/** Accumulated brush coverage 0..1 per pixel. */
	private cover: Float32Array | null = null;
	/** Per-pixel recolour weight from the colour match (0..1), lazily. */
	private match: Float32Array | null = null;
	private dab: { dim: number; alpha: Float32Array } | null = null;
	/** Area touched since the last flush. */
	private pending: Box | null = null;

	constructor(renderer: EditorRenderer) {
		this.renderer = renderer;
	}

	get drawing(): boolean {
		return this.active;
	}

	/** Starts a stroke on a live working copy of the active layer. */
	begin(settings: RecolorSettings, start: Point): boolean {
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
					// White-on-transparent or grey-on-opaque masks both work.
					for (let i = 0; i < W * H; i++) sel[i] = (m.pixels[i * 4] * m.pixels[i * 4 + 3]) / 255;
				}
			} catch {
				sel = null;
			}
		}
		this.doc = doc;
		this.layer = layer;
		this.settings = { spacingRatio: 0.15, ...settings };
		this.orig = orig;
		this.sel = sel;
		this.cover = new Float32Array(W * H);
		this.match = null;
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

	/** Extends the stroke with spacing (Paint.NET-style dab walk). */
	lineTo(p: Point): void {
		if (!this.active || !this.doc || !this.settings) return;
		const step = Math.max(1, this.settings.size * (this.settings.spacingRatio ?? 0.15));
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

	/** Adds one dab to the coverage map (source-over accumulation). */
	private stamp(at: Point): void {
		const doc = this.doc;
		const s = this.settings;
		const cover = this.cover;
		const dab = this.dab;
		if (!doc || !s || !cover || !dab) return;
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
		const op = s.opacity;
		for (let y = y0; y < y1; y++) {
			const drow = (y - oy) * dab.dim - ox;
			const crow = y * W;
			for (let x = x0; x < x1; x++) {
				const a = dab.alpha[drow + x] * op;
				if (a <= 0) continue;
				const c = cover[crow + x];
				cover[crow + x] = c + a * (1 - c);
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

	/** Colour-match weight of every pixel (computed once per stroke). */
	private matchWeights(): Float32Array {
		if (this.match) return this.match;
		const orig = this.orig!;
		const s = this.settings!;
		const n = orig.length / 4;
		const m = new Float32Array(n);
		const fr = s.from.r;
		const fg = s.from.g;
		const fb = s.from.b;
		// Tolerance 0 = exact colour only; 100 % = everything.
		const tol = Math.max(0, Math.min(1, s.tolerance)) * MAX_DIST;
		const soft = tol * 0.35; // fall-off band just inside the limit
		for (let i = 0; i < n; i++) {
			const o = i * 4;
			if (orig[o + 3] === 0) continue;
			const d = Math.hypot(orig[o] - fr, orig[o + 1] - fg, orig[o + 2] - fb);
			if (d > Math.max(tol, 0.5)) continue; // 0.5: tolerance 0 still takes the exact colour
			if (soft <= 0 || d <= tol - soft) m[i] = 1;
			else {
				const t = (d - (tol - soft)) / soft;
				m[i] = 1 - t * t * (3 - 2 * t);
			}
		}
		this.match = m;
		return m;
	}

	/** Re-derives the area touched since the last flush into the work copy. */
	private flush(): void {
		const box = this.pending;
		this.pending = null;
		const doc = this.doc;
		const s = this.settings;
		const orig = this.orig;
		const cover = this.cover;
		const workId = this.workId;
		if (!box || !doc || !s || !orig || !cover || !workId) return;
		const surfaces = this.renderer.surfaces;
		if (!surfaces.has(workId)) return;
		const W = doc.width;
		const rw = box.x1 - box.x0;
		const rh = box.y1 - box.y0;
		if (rw < 1 || rh < 1) return;
		const match = this.matchWeights();
		const sel = this.sel;
		const dr = s.color.r - s.from.r;
		const dg = s.color.g - s.from.g;
		const db = s.color.b - s.from.b;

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
				let k = cover[i] * match[i];
				if (sel) k *= sel[i] / 255;
				out[p] = orig[o] + dr * k;
				out[p + 1] = orig[o + 1] + dg * k;
				out[p + 2] = orig[o + 2] + db * k;
				out[p + 3] = orig[o + 3];
			}
		}
		ctx.putImageData(img, 0, 0);

		// Clear the rectangle in the working copy, then draw the patch there.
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

	/** Commits the stroke as one history entry. */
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
			label: 'Recolor',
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

	/** Aborts the stroke and restores the pristine layer. */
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
		this.cover = null;
		this.match = null;
		this.dab = null;
		this.pending = null;
	}
}

/** The dab's alpha (0..1), quantised to 8 bits like the GPU dab texture. */
export function makeDab(size: number, hardness: number): { dim: number; alpha: Float32Array } {
	const r = Math.max(0.5, size / 2);
	const dim = Math.max(2, Math.ceil(size) + 4);
	const c = dim / 2;
	const alpha = new Float32Array(dim * dim);
	for (let y = 0; y < dim; y++) {
		for (let x = 0; x < dim; x++) {
			alpha[y * dim + x] = Math.round(stampDabFalloff(Math.hypot(x + 0.5 - c, y + 0.5 - c), r, hardness) * 255) / 255;
		}
	}
	return { dim, alpha };
}
