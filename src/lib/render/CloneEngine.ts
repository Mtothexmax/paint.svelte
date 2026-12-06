// Layer: render (pixi). Clone-stamp engine, Paint.NET style: Alt+click sets
// the source anchor (image px, persists across strokes); each stroke copies
// the active layer into a live working copy, then stamps source content with
// an aligned offset through a soft dab mask. No CPU readbacks in the hot
// path — everything is GPU-side. One undoable surface swap on finish.
//
// Modes (Photoshop's three stamp tools):
// - clone: plain clone stamp.
// - heal: Healing Brush — stamps the source live; on release the source
//   texture is shifted in colour/brightness so it meets the pixels around
//   the painted spot (edge-based smooth correction, contentAwareFill's
//   matchSurroundings), weighted by how strongly each pixel was painted.
// - spot: Spot Healing Brush — no source; the painted area is shown tinted
//   and, on release, filled from its surroundings by Content-Aware Fill.
// heal/spot read back only the painted region (plus context) on release.

import { CanvasSource, Container, Mesh, MeshGeometry, Sprite, Texture } from 'pixi.js';
import type { Point } from '../core/geometry';
import type { ImageDocument } from '../core/document/ImageDocument';
import { documentRegistry } from '../core/document/registry';
import type { Layer, SurfaceId } from '../core/layers/Layer';
import type { EditorRenderer } from './EditorRenderer';
import { extractStraightBytes } from './readback';

export type StampMode = 'clone' | 'heal' | 'spot';

export interface CloneSettings {
	size: number; // dab diameter in image px
	opacity: number; // 0..1
	hardness: number; // 0..1
	/** paint spacing as a fraction of `size` (Paint.NET style). */
	spacingRatio?: number;
	mode?: StampMode;
}

function clamp(v: number, lo: number, hi: number): number {
	return Math.max(lo, Math.min(hi, v));
}

/** Smoothstep dab falloff (same core as the brush, always anti-aliased). */
export function stampDabFalloff(dist: number, r: number, hardness: number): number {
	const coreR = r * clamp(hardness, 0, 1);
	const aaR = Math.min(coreR, Math.max(0, r - 0.5));
	if (dist <= aaR) return 1;
	const maxR = r - aaR < 1 ? r + 0.5 : r;
	if (dist >= maxR) return 0;
	const t = clamp((dist - aaR) / (maxR - aaR), 0, 1);
	return 1 - (3 * t * t - 2 * t * t * t);
}

const dabCache = new Map<string, Texture>();

/** White radial dab texture (alpha falloff), shared per size/hardness. */
export function stampDabTexture(size: number, hardness: number): Texture {
	const key = `${size.toFixed(2)}_${hardness.toFixed(2)}`;
	const hit = dabCache.get(key);
	if (hit) return hit;
	const r = Math.max(0.5, size / 2);
	const dim = Math.max(2, Math.ceil(size) + 4);
	const c = dim / 2;
	const canvas = document.createElement('canvas');
	canvas.width = dim;
	canvas.height = dim;
	const ctx = canvas.getContext('2d');
	if (!ctx) throw new Error('Failed to get 2d context for stamp dab texture');
	const img = ctx.createImageData(dim, dim);
	const data = img.data;
	for (let y = 0; y < dim; y++) {
		for (let x = 0; x < dim; x++) {
			const a = stampDabFalloff(Math.hypot(x + 0.5 - c, y + 0.5 - c), r, hardness);
			const o = (y * dim + x) * 4;
			data[o] = 255;
			data[o + 1] = 255;
			data[o + 2] = 255;
			data[o + 3] = Math.round(a * 255);
		}
	}
	ctx.putImageData(img, 0, 0);
	const tex = new Texture({ source: new CanvasSource({ resource: canvas }) });
	dabCache.set(key, tex);
	if (dabCache.size > 60) {
		const firstKey = dabCache.keys().next().value;
		if (firstKey) {
			dabCache.get(firstKey)?.destroy(true);
			dabCache.delete(firstKey);
		}
	}
	return tex;
}

/**
 * The source texture shifted by `offset`, drawn over the target-space box
 * (x0, y0)–(x1, y1). Unlike a Sprite it also covers parts of the box whose
 * source lies OUTSIDE the image: the texture is clamped there, so the edge
 * pixels are stretched instead of copying transparency.
 */
export function clampedSourceQuad(texture: Texture, offset: Point, x0: number, y0: number, x1: number, y1: number): Mesh {
	texture.source.addressMode = 'clamp-to-edge';
	const tw = texture.width;
	const th = texture.height;
	const u = (x: number) => (x - offset.x) / tw;
	const v = (y: number) => (y - offset.y) / th;
	const geometry = new MeshGeometry({
		positions: new Float32Array([x0, y0, x1, y0, x1, y1, x0, y1]),
		uvs: new Float32Array([u(x0), v(y0), u(x1), v(y0), u(x1), v(y1), u(x0), v(y1)]),
		indices: new Uint32Array([0, 1, 2, 0, 2, 3])
	});
	return new Mesh({ geometry, texture });
}

export type CloneBeginResult = 'ok' | 'no-source' | 'busy' | 'none';

export class CloneEngine {
	private renderer: EditorRenderer;
	private doc: ImageDocument | null = null;
	private layer: Layer | null = null;
	private settings: CloneSettings | null = null;
	private beforeId: SurfaceId | null = null;
	private workId: SurfaceId | null = null;
	private sourceId: SurfaceId | null = null;
	private selMaskId: SurfaceId | null = null;
	private anchor: Point | null = null;
	private offset: Point = { x: 0, y: 0 };
	private active = false;
	private lastDab: Point | null = null;
	private acc = 0;
	/** heal/spot: where (and how strongly) the stroke painted. */
	private covId: SurfaceId | null = null;
	/** Image-px box of all dabs (heal/spot post-processing region). */
	private box = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
	/** heal/spot release is being computed (async). */
	private processing = false;

	constructor(renderer: EditorRenderer) {
		this.renderer = renderer;
	}

	get drawing(): boolean {
		return this.active;
	}

	get hasSource(): boolean {
		return !!this.anchor;
	}

	/** Target − source of the running stroke (null between strokes). */
	get strokeOffset(): Point | null {
		return this.active && this.settings?.mode !== 'spot' ? { ...this.offset } : null;
	}

	get busy(): boolean {
		return this.processing;
	}

	/** Sets the clone source anchor (stays put across strokes). */
	setSource(p: Point): void {
		this.anchor = { x: Math.round(p.x), y: Math.round(p.y) };
	}

	/** Starts a stroke: live working copy + aligned offset from the anchor. */
	begin(settings: CloneSettings, start: Point): CloneBeginResult {
		const doc = documentRegistry.active;
		const layer = doc?.activeLayer;
		if (!doc || !layer) return 'none';
		if (this.processing) return 'busy';
		const mode = settings.mode ?? 'clone';
		if (mode !== 'spot' && !this.anchor) return 'no-source';
		const surfaces = this.renderer.surfaces;
		if (!surfaces.has(layer.surfaceId)) return 'none';
		this.doc = doc;
		this.layer = layer;
		this.settings = { spacingRatio: 0.15, ...settings };
		this.beforeId = layer.surfaceId;
		this.sourceId = layer.surfaceId;
		this.selMaskId = doc.selection.active ? doc.selection.maskId : null;
		const workId = surfaces.copyRegion(layer.surfaceId, { x: 0, y: 0, width: doc.width, height: doc.height });
		this.workId = workId;
		layer.surfaceId = workId;
		this.renderer.rebuildActiveLayers();
		// Aligned mode: the offset is fixed for the whole stroke.
		this.offset = this.anchor ? { x: start.x - this.anchor.x, y: start.y - this.anchor.y } : { x: 0, y: 0 };
		this.covId = mode === 'clone' ? null : surfaces.create(doc.width, doc.height);
		this.box = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
		this.active = true;
		this.lastDab = null;
		this.acc = 0;
		this.stamp(start);
		return 'ok';
	}

	/** Extends the stroke with spacing (Paint.NET-style dab walk). */
	lineTo(p: Point): void {
		if (!this.active || !this.doc || !this.settings) return;
		const step = Math.max(1, this.settings.size * (this.settings.spacingRatio ?? 0.15));
		if (!this.lastDab) {
			this.stamp(p);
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
	}

	/** Stamps source content at `dab` through the soft dab mask. */
	private stamp(dab: Point): void {
		const doc = this.doc;
		const s = this.settings;
		if (!doc || !s || !this.workId || !this.sourceId) return;
		const surfaces = this.renderer.surfaces;
		if (!surfaces.has(this.workId) || !surfaces.has(this.sourceId)) return;
		const r = s.size / 2 + 2;
		this.box.x0 = Math.min(this.box.x0, dab.x - r);
		this.box.y0 = Math.min(this.box.y0, dab.y - r);
		this.box.x1 = Math.max(this.box.x1, dab.x + r);
		this.box.y1 = Math.max(this.box.y1, dab.y + r);
		if (s.mode === 'spot') {
			// Preview only: a translucent tint where the spot will be healed.
			const dabTint = new Sprite(stampDabTexture(s.size, s.hardness));
			dabTint.anchor.set(0.5, 0.5);
			dabTint.position.set(dab.x, dab.y);
			dabTint.tint = 0xd04050;
			dabTint.alpha = 0.35 * s.opacity;
			this.renderClipped(this.workId, dabTint);
		} else {
			const half = s.size / 2 + 2;
			const src = clampedSourceQuad(
				surfaces.getTexture(this.sourceId),
				this.offset,
				dab.x - half,
				dab.y - half,
				dab.x + half,
				dab.y + half
			);
			const mask = new Sprite(stampDabTexture(s.size, s.hardness));
			mask.anchor.set(0.5, 0.5);
			mask.position.set(dab.x, dab.y);
			mask.alpha = s.opacity;
			const inner = new Container();
			const geometry = src.geometry;
			inner.addChild(src);
			inner.addChild(mask);
			inner.mask = mask;
			this.renderClipped(this.workId, inner);
			geometry.destroy();
		}
		if (this.covId && surfaces.has(this.covId)) {
			const cov = new Sprite(stampDabTexture(s.size, s.hardness));
			cov.anchor.set(0.5, 0.5);
			cov.position.set(dab.x, dab.y);
			cov.alpha = s.opacity;
			this.renderClipped(this.covId, cov);
		}
		this.lastDab = { x: dab.x, y: dab.y };
	}

	/** Renders `content` into surface `target`, clipped to the selection. */
	private renderClipped(target: SurfaceId, content: Container): void {
		const surfaces = this.renderer.surfaces;
		let root: Container = content;
		let outer: Container | null = null;
		if (this.selMaskId && surfaces.has(this.selMaskId)) {
			outer = new Container();
			const sel = new Sprite(surfaces.getTexture(this.selMaskId));
			outer.addChild(content);
			outer.addChild(sel);
			outer.mask = sel;
			root = outer;
		}
		surfaces.renderInto(surfaces.getTexture(target), root, false);
		if (outer) outer.destroy({ children: true });
		else content.destroy({ children: true });
	}

	/** Commits the stroke as one history entry. heal/spot first compute
	 * their result (async); the stroke preview stays on screen meanwhile. */
	finish(): boolean {
		if (!this.active || !this.doc || !this.layer || !this.workId || !this.beforeId) {
			this.reset();
			return false;
		}
		const mode = this.settings?.mode ?? 'clone';
		if (mode === 'clone') {
			this.commit(this.doc, this.layer, this.beforeId, this.workId, 'Clone Stamp');
			this.reset();
			return true;
		}
		const job = {
			doc: this.doc,
			layer: this.layer,
			beforeId: this.beforeId,
			workId: this.workId,
			covId: this.covId!,
			sourceId: this.sourceId!,
			offset: { ...this.offset },
			box: { ...this.box },
			size: this.settings!.size,
			mode
		};
		this.covId = null; // owned by the job now
		this.reset();
		this.processing = true;
		void this.heal(job).finally(() => {
			this.processing = false;
		});
		return true;
	}

	/** heal / spot release: computes the healed region and commits it. */
	private async heal(job: {
		doc: ImageDocument;
		layer: Layer;
		beforeId: SurfaceId;
		workId: SurfaceId;
		covId: SurfaceId;
		sourceId: SurfaceId;
		offset: Point;
		box: { x0: number; y0: number; x1: number; y1: number };
		size: number;
		mode: StampMode;
	}): Promise<void> {
		const { doc, layer, beforeId, workId, covId } = job;
		const renderer = this.renderer;
		const surfaces = renderer.surfaces;
		const W = doc.width;
		const H = doc.height;
		const temps: SurfaceId[] = [covId];
		const cleanup = () => {
			for (const id of temps) if (surfaces.has(id)) surfaces.dispose(id);
		};
		try {
			// Region: the painted box plus context to sample from.
			const margin = job.mode === 'spot' ? Math.max(48, Math.round(job.size * 3)) : 6;
			const rx = Math.max(0, Math.floor(job.box.x0) - margin);
			const ry = Math.max(0, Math.floor(job.box.y0) - margin);
			const rw = Math.min(W, Math.ceil(job.box.x1) + margin) - rx;
			const rh = Math.min(H, Math.ceil(job.box.y1) + margin) - ry;
			if (rw <= 0 || rh <= 0) throw new Error('empty stroke');
			const rect = { x: rx, y: ry, width: rw, height: rh };
			const read = (id: SurfaceId) => {
				const sub = surfaces.copyRegion(id, rect);
				temps.push(sub);
				return extractStraightBytes(renderer, surfaces.getTexture(sub), rw, rh).pixels;
			};
			const before = read(beforeId);
			const cov = read(covId);
			const n = rw * rh;
			const mask = new Uint8Array(n);
			let any = false;
			for (let i = 0; i < n; i++) {
				if (cov[i * 4 + 3] > 0) {
					mask[i] = 255;
					any = true;
				}
			}
			if (!any) throw new Error('empty stroke');

			const caf = await import('../effects/photo/contentAwareFill');
			let healed: Uint8ClampedArray;
			if (job.mode === 'heal') {
				// The source as it lands on the target (no dab blending).
				const shifted = surfaces.create(W, H);
				temps.push(shifted);
				const quad = clampedSourceQuad(surfaces.getTexture(job.sourceId), job.offset, 0, 0, W, H);
				const geometry = quad.geometry;
				surfaces.renderInto(surfaces.getTexture(shifted), quad, true);
				quad.destroy();
				geometry.destroy();
				healed = caf.matchSurroundings(before, read(shifted), mask, rw, rh);
			} else {
				healed = await caf.default.compute!(
					{ pixels: before.slice(), width: rw, height: rh, mask },
					{ patchSize: 7, expand: 2, feather: 0, match: 1, sampleRadius: 0, seed: 0, gpu: 1 },
					new AbortController().signal
				);
			}
			// Blend by how strongly each pixel was painted.
			const out = new Uint8ClampedArray(before.length);
			for (let i = 0; i < n; i++) {
				const a = cov[i * 4 + 3] / 255;
				for (let c = 0; c < 4; c++) {
					const o = i * 4 + c;
					out[o] = before[o] + (healed[o] - before[o]) * a;
				}
			}
			// 'premultiply': createFromBitmap expects a premultiplied bitmap —
			// with 'none' semi-transparent pixels came back with doubled colour.
			const bitmap = await createImageBitmap(new ImageData(out, rw, rh), { premultiplyAlpha: 'premultiply' });
			const patch = surfaces.createFromBitmap(bitmap);
			bitmap.close();
			temps.push(patch);
			// Undone / switched away meanwhile: drop the result.
			if (layer.surfaceId !== workId || !surfaces.has(beforeId)) {
				if (surfaces.has(workId) && layer.surfaceId !== workId) surfaces.dispose(workId);
				return;
			}
			const resultId = surfaces.copyRegion(beforeId, { x: 0, y: 0, width: W, height: H });
			surfaces.blitRegion(patch, resultId, rx, ry, 'none');
			layer.surfaceId = resultId;
			surfaces.dispose(workId);
			renderer.rebuildActiveLayers();
			this.commit(doc, layer, beforeId, resultId, job.mode === 'heal' ? 'Healing Brush' : 'Spot Healing Brush');
		} catch (err) {
			if (!(err instanceof Error && err.message === 'empty stroke')) console.error('[stamp] healing failed:', err);
			// Fall back to the plain stroke (clone) or nothing (spot).
			if (layer.surfaceId === workId) {
				if (job.mode === 'spot') {
					layer.surfaceId = beforeId;
					surfaces.dispose(workId);
					renderer.rebuildActiveLayers();
				} else {
					this.commit(doc, layer, beforeId, workId, 'Clone Stamp');
				}
			}
		} finally {
			cleanup();
		}
	}

	private commit(doc: ImageDocument, layer: Layer, beforeId: SurfaceId, workId: SurfaceId, label: string): void {
		const renderer = this.renderer;
		const surfaces = renderer.surfaces;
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
		if (this.covId && this.renderer.surfaces.has(this.covId)) this.renderer.surfaces.dispose(this.covId);
		this.reset();
	}

	private reset(): void {
		this.doc = null;
		this.layer = null;
		this.settings = null;
		this.beforeId = null;
		this.workId = null;
		this.sourceId = null;
		this.selMaskId = null;
		this.covId = null;
		this.active = false;
		this.lastDab = null;
		this.acc = 0;
	}
}
