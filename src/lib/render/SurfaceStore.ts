// Layer: render (pixi). Owns GPU-resident surfaces behind opaque SurfaceId keys.
// This is the only place (besides EditorRenderer / export) that touches pixi
// render targets in this slice.

import { Container, Graphics, Mesh, PerspectivePlaneGeometry, RenderTexture, Sprite, Texture, type Application, MeshGeometry } from 'pixi.js';
import { netMesh } from './move/warpMesh';
// Pixi v8 keeps every non-trivial blend mode (difference, exclusion,
// overlay, darken, …) in the opt-in `advanced-blend-modes` extension: the
// names type-check without it, but silently render as `normal` (verified:
// difference/exclusion composited as a plain copy). This side-effect import
// registers the real implementations for the LIVE canvas (which renders to
// the screen, where the backdrop-sampling filter works). Off-screen
// compositing (merge, export) goes through layerBlend.ts instead — the
// WebGL backbuffer only exists for the screen target.
import 'pixi.js/advanced-blend-modes';
import { createSurfaceTexture } from './surfaceTexture';
import { LayerBlendFilter, advancedBlendModeIndex } from './layerBlend';
import { newId } from '../core/id';
import { type Point, type Rect } from '../core/geometry';
import type { SurfaceId } from '../core/layers/Layer';

export type BlendName = 'normal' | 'erase' | 'none';

/** Layer blend-mode id → Pixi sprite blend mode (unknown falls back below). */
export const SPRITE_BLENDS: Record<string, Sprite['blendMode']> = {
	normal: 'normal',
	multiply: 'multiply',
	screen: 'screen',
	overlay: 'overlay',
	darken: 'darken',
	lighten: 'lighten',
	'color-dodge': 'color-dodge',
	'color-burn': 'color-burn',
	'hard-light': 'hard-light',
	'soft-light': 'soft-light',
	difference: 'difference',
	exclusion: 'exclusion',
	add: 'add'
};

export class SurfaceStore {
	private app: Application | null = null;
	private surfaces = new Map<SurfaceId, RenderTexture>();

	attach(app: Application): void {
		this.app = app;
	}

	private requireApp(): Application {
		if (!this.app) throw new Error('SurfaceStore has no Application attached.');
		return this.app;
	}

	private render(container: Container, target: RenderTexture, clear: boolean): void {
		const app = this.requireApp();
		app.renderer.render({ container, target, clear });
	}

	/** Creates an empty (transparent) surface. Optionally fills it with a color. */
	create(width: number, height: number, fillColor?: number): SurfaceId {
		const id = newId('sfc');
		const rt = createSurfaceTexture(width, height);
		this.surfaces.set(id, rt);
		if (fillColor !== undefined) this.fill(id, fillColor);
		return id;
	}

	/**
	 * Makes surface `id` an exact copy of `fromId` — re-creating it under the
	 * SAME id when it was disposed meanwhile. Selection undo uses this so
	 * history entries that refer to a mask by id keep working.
	 */
	restoreCopy(id: SurfaceId, fromId: SurfaceId): void {
		const source = this.getTexture(fromId);
		let target = this.surfaces.get(id);
		if (!target || target.width !== source.width || target.height !== source.height) {
			if (target) target.destroy(true);
			target = createSurfaceTexture(source.width, source.height);
			this.surfaces.set(id, target);
		}
		const sprite = new Sprite(source);
		const holder = new Container();
		holder.addChild(sprite);
		this.render(holder, target, true);
		holder.destroy({ children: true });
	}

	/** Clears an owned surface to transparent. */
	clear(id: SurfaceId): void {
		this.render(new Container(), this.getTexture(id), true);
	}

	/** Uploads an ImageBitmap into an owned surface (GPU copy). */
	createFromBitmap(bitmap: ImageBitmap): SurfaceId {
		const texture = Texture.from(bitmap);
		const width = texture.width;
		const height = texture.height;
		const id = newId('sfc');
		const rt = createSurfaceTexture(width, height);
		this.surfaces.set(id, rt);

		const sprite = new Sprite(texture);
		this.render(sprite, rt, true);
		sprite.destroy();
		texture.destroy();
		return id;
	}

	/** Registers an already-created RenderTexture as an owned surface. */
	adopt(rt: RenderTexture): SurfaceId {
		const id = newId('sfc');
		this.surfaces.set(id, rt);
		return id;
	}

	/** Forgets an adopted texture WITHOUT destroying it (ownership returns
	 * to the caller, e.g. the export composite that destroys it itself). */
	release(id: SurfaceId): void {
		this.surfaces.delete(id);
	}

	has(id: SurfaceId): boolean {
		return this.surfaces.has(id);
	}

	getTexture(id: SurfaceId): RenderTexture {
		const tex = this.surfaces.get(id);
		if (!tex) throw new Error(`Unknown surface: ${id}`);
		return tex;
	}

	/** Fills the entire surface with a solid color. */
	fill(id: SurfaceId, color: number): void {
		const rt = this.getTexture(id);
		const g = new Graphics();
		g.rect(0, 0, rt.width, rt.height).fill(color);
		this.render(g, rt, true);
		g.destroy();
	}

	/** Copies a region of a surface into a new owned surface (GPU→GPU). */
	copyRegion(id: SurfaceId, rect: Rect): SurfaceId {
		const source = this.getTexture(id);
		const out = createSurfaceTexture(rect.width, rect.height);
		const outId = newId('sfc');
		this.surfaces.set(outId, out);

		const sprite = new Sprite(source);
		const holder = new Container();
		sprite.position.set(-rect.x, -rect.y);
		holder.addChild(sprite);
		this.render(holder, out, true);
		holder.destroy({ children: true });
		return outId;
	}

	/**
	 * Draws a (region-sized) surface into another surface at `x`,`y`, optionally
	 * with a blend mode and an overall alpha.
	 *
	 * Pixi v8 quirk: a blend mode on the object that IS the render root is
	 * silently ignored (falls back to `normal`) — so 'erase' must be nested one
	 * level inside a Container to actually apply.
	 */
	blitRegion(srcId: SurfaceId, destId: SurfaceId, x: number, y: number, blend: BlendName = 'normal', alpha = 1): void {
		const src = this.getTexture(srcId);
		const dest = this.getTexture(destId);
		const sprite = new Sprite(src);
		sprite.position.set(x, y);
		sprite.blendMode = blend;
		sprite.alpha = alpha;
		const holder = new Container();
		holder.addChild(sprite);
		this.render(holder, dest, false);
		holder.destroy({ children: true });
	}

	/**
	 * Composites one layer surface over another (merge-down): `srcId` is drawn
	 * onto `destId` with the layer's opacity and blend-mode id (unknown ids
	 * fall back to normal). Both surfaces stay owned by the caller.
	 */
	compositeLayer(srcId: SurfaceId, destId: SurfaceId, alpha: number, blendMode: string): void {
		this.compositeTexture(this.getTexture(srcId), destId, alpha, blendMode);
	}

	/**
	 * Texture-level composite: draws `src` (not necessarily owned) onto an
	 * owned surface with an opacity and blend-mode id. Native modes go
	 * through `sprite.blendMode`; advanced modes (difference, exclusion,
	 * overlay, …) go through LayerBlendFilter with an explicit snapshot of
	 * the destination as its backdrop — Pixi's own backdrop sampling only
	 * works when rendering to the screen, never into a surface.
	 */
	compositeTexture(src: Texture, destId: SurfaceId, alpha: number, blendMode: string): void {
		const dest = this.getTexture(destId);
		const clamped = Math.max(0, Math.min(1, alpha));
		const modeIndex = advancedBlendModeIndex(blendMode);
		if (modeIndex === null) {
			const sprite = new Sprite(src);
			sprite.alpha = clamped;
			sprite.blendMode = SPRITE_BLENDS[blendMode] ?? 'normal';
			const holder = new Container();
			holder.addChild(sprite);
			this.render(holder, dest, false);
			holder.destroy({ children: true });
			return;
		}
		// Snapshot BEFORE drawing (sampling a target while rendering into it
		// is undefined). Same size at the origin: all callers composite
		// full-size surfaces, so vTextureCoord addresses both 1:1.
		const backId = this.copyRegion(destId, { x: 0, y: 0, width: dest.width, height: dest.height });
		const sprite = new Sprite(src);
		sprite.alpha = clamped;
		const filter = new LayerBlendFilter(modeIndex, this.getTexture(backId));
		sprite.filters = [filter];
		const holder = new Container();
		holder.addChild(sprite);
		this.render(holder, dest, false);
		holder.destroy({ children: true });
		filter.destroy();
		this.dispose(backId);
	}

	/**
	 * Draws a surface warped by a four-corner pin (projective map): the source
	 * rectangle is stretched so its corners land exactly on `corners`
	 * (absolute image px, clockwise from the top-left). Used by the Move tool's
	 * Distort / 3D-Rotate sub-modes for the floating pixels and the mask.
	 *
	 * `corners` are given in the DESTINATION's image space; the mesh is placed
	 * at the origin, so the source's own placement must already be part of the
	 * corner coordinates.
	 */
	blitPerspective(srcId: SurfaceId, destId: SurfaceId, corners: [Point, Point, Point, Point], blend: BlendName = 'normal'): void {
		const texture = this.getTexture(srcId);
		const dest = this.getTexture(destId);
		const geometry = new PerspectivePlaneGeometry({
			width: texture.width,
			height: texture.height,
			verticesX: 24,
			verticesY: 24
		});
		geometry.setCorners(
			corners[0].x,
			corners[0].y,
			corners[1].x,
			corners[1].y,
			corners[2].x,
			corners[2].y,
			corners[3].x,
			corners[3].y
		);
		const mesh = new Mesh({ texture, geometry });
		mesh.blendMode = blend;
		const holder = new Container();
		holder.addChild(mesh);
		this.render(holder, dest, false);
		// The mesh is destroyed with the holder; its geometry is not a child.
		holder.destroy({ children: true });
		geometry.destroy();
	}

	/** Draws `srcId` warped onto a bicubic Bézier patch (Warp mode). */
	blitNet(srcId: SurfaceId, destId: SurfaceId, net: Point[], blend: BlendName = 'normal'): void {
		const texture = this.getTexture(srcId);
		const dest = this.getTexture(destId);
		const m = netMesh(net);
		const geometry = new MeshGeometry({ positions: m.positions, uvs: m.uvs, indices: m.indices });
		const mesh = new Mesh({ texture, geometry });
		mesh.blendMode = blend;
		const holder = new Container();
		holder.addChild(mesh);
		this.render(holder, dest, false);
		holder.destroy({ children: true });
		geometry.destroy();
	}

	/** Draws a surface with an affine transform around an image-space pivot. */
	blitTransformed(
		srcId: SurfaceId,
		destId: SurfaceId,
		sourcePivotX: number,
		sourcePivotY: number,
		worldPivotX: number,
		worldPivotY: number,
		offsetX: number,
		offsetY: number,
		scaleX: number,
		scaleY: number,
		rotation: number,
		blend: BlendName = 'normal',
		skewX = 0,
		skewY = 0
	): void {
		const sprite = new Sprite(this.getTexture(srcId));
		sprite.anchor.set(sourcePivotX / sprite.texture.width, sourcePivotY / sprite.texture.height);
		sprite.position.set(worldPivotX + offsetX, worldPivotY + offsetY);
		sprite.scale.set(scaleX, scaleY);
		sprite.rotation = rotation;
		sprite.skew.set(skewX, skewY);
		sprite.blendMode = blend;
		const holder = new Container();
		holder.addChild(sprite);
		this.render(holder, this.getTexture(destId), false);
		holder.destroy({ children: true });
	}

	/** Renders a container into a target texture (used by the paint engine). */
	renderInto(target: RenderTexture, container: Container, clear = false): void {
		this.render(container, target, clear);
	}

	dispose(id: SurfaceId): void {
		const tex = this.surfaces.get(id);
		if (!tex) return;
		tex.destroy(true);
		this.surfaces.delete(id);
	}

	disposeAll(): void {
		for (const tex of this.surfaces.values()) tex.destroy(true);
		this.surfaces.clear();
	}
}
