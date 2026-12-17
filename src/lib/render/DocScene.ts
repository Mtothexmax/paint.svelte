// Layer: render (pixi). One scene graph per open document.

import { Container, Filter, Graphics, Mesh, MeshGeometry, PerspectivePlaneGeometry, RenderTexture, Sprite, Texture, TilingSprite, Ticker } from 'pixi.js';
import { netMesh } from './move/warpMesh';
import type { ImageDocument } from '../core/document/ImageDocument';
import type { Point } from '../core/geometry';
import type { Layer, LayerEffect, SurfaceId } from '../core/layers/Layer';
import { checkerTexture } from './checkerboard';
import { SPRITE_BLENDS, type SurfaceStore } from './SurfaceStore';
import { createSurfaceTexture } from './surfaceTexture';
import { asFilterChain, effectById } from '../effects';
import type { EffectSettings } from '../effects';

const SQUARE = 8; // checker square in screen px
const BASE = SQUARE * 2; // texture side in image px (2 squares)

// Ants/selection-outline metrics, defined in SCREEN px and divided by the zoom
// when stroking (the overlay lives inside the zoomed scene root, so widths and
// dashes are converted to image px to stay constant on screen).
const ANT_HALO_SCREEN = 2.6; // outer (white) pass width on screen
const ANT_CORE_SCREEN = 1.2; // inner (dark) pass width on screen
const ANT_DASH_ON_SCREEN = 6;
const ANT_DASH_OFF_SCREEN = 4;
const ANT_ANIM_SPEED = 0.25; // dash scroll speed in SCREEN px per frame (~15 px/s)
// Selection outline, Paint.NET style: a 1 px line of alternating white and
// black dashes that marches along the border.
const SEL_LINE_SCREEN = 1;
const SEL_DASH_SCREEN = 4;

/**
 * How many CSS px share one px of the screen, at least 1. A phone showing
 * the desktop page lays it out ~980 px wide and shrinks it: lines one
 * drawing-buffer px wide then fall between the screen's pixels and parts of
 * the outline vanish.
 */
function pageShrink(): number {
	if (typeof window === 'undefined' || !window.visualViewport) return 1;
	const { scale, width } = window.visualViewport;
	// Not every browser reports the initial shrink in `scale`; on a touch
	// device the page also cannot be wider than the screen unless shrunk.
	// (iOS always gives the portrait size of the screen.)
	const side = window.innerWidth > window.innerHeight ? Math.max(screen.width, screen.height) : Math.min(screen.width, screen.height);
	const shown = navigator.maxTouchPoints > 0 && width > 0 && side > 0 ? side / width : 1;
	return 1 / Math.max(0.1, Math.min(1, scale || 1, shown));
}

/** Adds a closed polyline (all loop points + back to the first). */
function addClosedLoop(g: Graphics, pts: Point[]): void {
	if (pts.length < 2) return;
	g.moveTo(pts[0].x, pts[0].y);
	for (let i = 1; i < pts.length; i++) g.lineTo(pts[i].x, pts[i].y);
	g.lineTo(pts[0].x, pts[0].y);
}

/**
 * Adds a dashed version of a closed polyline. The dash pattern runs
 * continuously around the loop (corners included) and `offset` shifts it
 * for the marching-ants animation. Every dash starts with its own moveTo,
 * so no dash is ever joined to the end of the previous one (or of another
 * loop).
 */
function addDashedLoop(g: Graphics, pts: Point[], onImg: number, offImg: number, offset = 0): void {
	const n = pts.length;
	if (n < 2 || !(onImg > 0)) return;
	const period = onImg + offImg;
	// Position in the pattern at the loop start, in [0, period).
	let pos = (((-offset) % period) + period) % period;
	let drawing = false;
	for (let i = 0; i < n; i++) {
		const a = pts[i];
		const b = pts[(i + 1) % n];
		const len = Math.hypot(b.x - a.x, b.y - a.y);
		if (!(len > 0)) continue;
		let t = 0; // distance along this edge
		while (t < len) {
			const on = pos < onImg;
			const left = (on ? onImg : period) - pos; // until the state flips
			const step = Math.min(left, len - t);
			const x0 = a.x + ((b.x - a.x) * t) / len;
			const y0 = a.y + ((b.y - a.y) * t) / len;
			t += step;
			pos += step;
			if (pos >= period - 1e-9) pos = 0;
			if (on) {
				if (!drawing) {
					g.moveTo(x0, y0);
					drawing = true;
				}
				g.lineTo(a.x + ((b.x - a.x) * t) / len, a.y + ((b.y - a.y) * t) / len);
			} else {
				drawing = false;
			}
			// A dash ends exactly at the flip point: the next "on" part must
			// start with a fresh moveTo.
			if (on && pos >= onImg) drawing = false;
		}
	}
}

export class DocScene {
	readonly doc: ImageDocument;
	/** Attach/detach this to the stage to show/hide the document. */
	readonly root = new Container();
	private checker: TilingSprite;
	private layerSprites: Sprite[] = [];
	/** Pooled per-document stroke buffer (doc-sized) + its live-preview overlay. */
	private strokeBuffer: RenderTexture | null = null;
	private strokeOverlay: Sprite | null = null;
	private crisp = false;

	// --- selection overlay state ----------------------------------------
	/** Always the LAST child of `root`: a group holding the translucent blue
	 * selection indicator (tint) below the dashed ants outline. */
	private top = new Container();
	/** Dashed ants / transient tool-draft outline (image space). */
	private ants = new Graphics();
	/** Vertices of a polygon being built (polygon lasso), drawn at a constant
	 * screen size above the draft outline. */
	private vertexDots = new Graphics();
	private draftVertices: { pts: Point[]; radius: number; markFirst: boolean } | null = null;
	private transformHandles = new Graphics();
	/** Group holding the translucent blue veil (either the mask sprite or the
	 * shape graphics). Kept directly UNDER the ants and ABOVE the floating
	 * content: the veil is a selection indicator, so it has to stay visible on
	 * top of the lifted pixels instead of being buried by them. */
	private veil = new Container();
	/** Translucent blue veil showing exactly what is selected (mask texture). */
	private tintSprite: Sprite | null = null;
	/** Shape-based blue veil for simple rect/ellipse/lasso selections. Unlike
	 * the mask sprite this can extend outside the document, so moving a
	 * selection off-canvas and back restores the full region. */
	private tintShape = new Graphics();
	/** Floating "moved selection" content preview (image space). Rendered
	 * BELOW the blue veil and the ants outline while the Move tool drags the
	 * selected pixels around. */
	private floating: Sprite | null = null;
	/** Projective (4-corner) variant of the floating preview: used by the
	 * Distort and 3D-Rotate sub-modes, where an affine sprite transform cannot
	 * express the warp. Mutually exclusive with `floating` — when the mesh is
	 * shown the sprite is hidden. */
	private floatingMesh: Mesh | null = null;
	/** Warp mode: the floating content on a Bézier patch (see move/warpMesh). */
	private floatingNet: Point[] | null = null;
	private netMeshObj: Mesh | null = null;
	private netGeometry: MeshGeometry | null = null;
	private floatingMeshGeometry: PerspectivePlaneGeometry | null = null;
	/** Latest floating texture + warp quad (the mesh is rebuilt from these). */
	private floatingTexture: Texture | null = null;
	private floatingQuad: [Point, Point, Point, Point] | null = null;
	/** Outline currently displayed (image-space loops); re-stroked on zoom. */
	private outlineLoops: Point[][] | null = null;
	private outlineDashed = true;
	/** Zoom of the last applyView — widths/dashes are derived from it. */
	private zoom = 1;
	/** Mask texture that clips the live stroke preview, and its mask sprite. */
	private strokeClipTexture: Texture | null = null;
	private strokeClipSprite: Sprite | null = null;
	/** Owns all doc surfaces — used to grab the active selection's mask texture. */
	private surfaces: SurfaceStore;
	/** Cached effect-rendered textures per layer id. The base surface is rendered
	 * through the layer's enabled effects off-screen; the sprite shows this cache
	 * instead of the raw surface so effects are live and non-destructive. */
	private layerEffectTextures = new Map<string, RenderTexture>();
	/** Marching ants animation offset (screen px). */
	private antsOffset = 0;
	/** Bound ticker callback — stored so it can be removed on destroy. */
	private readonly antsTick = (ticker: Ticker) => {
		this.antsOffset = (this.antsOffset + ANT_ANIM_SPEED * ticker.deltaTime) % (SEL_DASH_SCREEN * 2);
		if (this.outlineLoops) this.strokeOutline();
		this.updateTextBox();
	};
	/** Frame around the active text layer's text (image space). */
	private textBox = new Graphics();
	/** Hidden while the text editor overlay is open on top of it. */
	private textBoxSuppressed = true;
	/** Cache key of the last drawn frame — only re-stroked when it changes. */
	private textBoxKey = '';
	private antsTickerBound = false;

	constructor(doc: ImageDocument, surfaces: SurfaceStore, darkChecker = false) {
		this.doc = doc;
		this.surfaces = surfaces;
		this.checker = new TilingSprite({
			texture: checkerTexture(SQUARE, darkChecker ? 'dark' : 'bright'),
			width: doc.width,
			height: doc.height
		});
		this.checker.roundPixels = false;
this.root.addChild(this.checker);
			this.rebuildLayers(surfaces);
		this.veil.addChild(this.tintShape);
		this.top.addChild(this.veil);
		this.top.addChild(this.textBox);
		this.top.addChild(this.ants);
		this.top.addChild(this.vertexDots);
		this.top.addChild(this.transformHandles);
		this.root.addChild(this.top);
		this.raiseTop();
		this.applyView(doc.view.zoom, doc.view.panX, doc.view.panY);
		// Start marching ants animation
		Ticker.shared.add(this.antsTick);
		this.antsTickerBound = true;
	}

	/** Keeps the selection-overlay group the last child of `root`, i.e. above
	 * every layer sprite and the live-stroke overlay. */
	private raiseTop(): void {
		if (this.top.parent !== this.root) this.root.addChild(this.top);
		this.root.removeChild(this.top);
		this.root.addChild(this.top);
	}

	/** Adds `child` directly UNDER the veil, i.e. below the selection
	 * indicator. The floating content (plain sprite or warped mesh) goes here
	 * so the blue veil keeps painting over it while the pixels are dragged. */
	private addUnderVeil(child: Container): void {
		this.top.addChildAt(child, this.top.getChildIndex(this.veil));
	}

	private rebuildLayers(surfaces: SurfaceStore): void {
		for (const sprite of this.layerSprites) {
			this.root.removeChild(sprite);
			sprite.destroy();
		}
		this.clearLayerEffectTextures();
		this.layerSprites = this.doc.layers.map((layer: Layer) => {
			const texture = this.resolveLayerTexture(layer);
			const sprite = new Sprite(texture);
			sprite.alpha = layer.opacity;
			sprite.visible = layer.visible;
			sprite.blendMode = SPRITE_BLENDS[layer.blendMode] ?? 'normal';
			this.root.addChild(sprite);
			return sprite;
		});
		this.restorePreview();
		this.setStrokeOverlayPosition(); // stroke preview composites at its layer
		this.raiseTop(); // selection indicator + ants stay above everything
	}

	/** Returns the effect-rendered texture for a layer (building it on first call
	 * after a rebuild), or null when the layer has no enabled effects. */
	private layerEffectTexture(layer: Layer): RenderTexture | null {
		const effs = layer.effects?.filter((e) => e.enabled) ?? [];
		if (!effs.length) return null;
		const cached = this.layerEffectTextures.get(layer.id);
		if (cached) return cached;
		try {
			const built = this.renderEffectChain(layer.surfaceId, effs);
			if (built) this.layerEffectTextures.set(layer.id, built);
			return built;
		} catch (err) {
			if (typeof console !== 'undefined')
				console.error('[DocScene] layer-effect chain failed; showing base surface:', err);
			return null;
		}
	}

	/**
	 * Resolves the texture a layer sprite should display: the cached
	 * effect-rendered texture when the layer has enabled effects, otherwise the
	 * raw base surface. If the base surface is missing (corrupt/legacy session
	 * data, or a renderer/store mismatch after a hot reload), a transparent
	 * placeholder is created and assigned so the editor still loads instead of
	 * throwing an "Unknown surface" error that would blank the whole app.
	 */
	private resolveLayerTexture(layer: Layer): Texture {
		const eff = this.layerEffectTexture(layer);
		if (eff) return eff;
		if (this.surfaces.has(layer.surfaceId)) return this.surfaces.getTexture(layer.surfaceId);
		if (typeof console !== 'undefined')
			console.error(
				`[DocScene] layer "${layer.name}" references unknown surface ${layer.surfaceId}; using placeholder.`
			);
		const placeholder = this.surfaces.create(this.doc.width, this.doc.height);
		layer.surfaceId = placeholder;
		return this.surfaces.getTexture(placeholder);
	}

	/**
	 * Texture to composite for a layer when exporting (PNG) or printing: the
	 * live effect-rendered texture when the layer has enabled effects
	 * (built on demand), otherwise the raw base surface. Borrowed — the
	 * caller must NOT destroy it (the scene owns the cache).
	 */
	exportTextureFor(layer: Layer): Texture {
		return this.layerEffectTexture(layer) ?? this.surfaces.getTexture(layer.surfaceId);
	}

	/** Renders a base surface through a chain of layer effects off-screen.
	 * Returns a new RenderTexture owned by this DocScene (not the SurfaceStore).
	 * The caller must dispose it when no longer needed. */
	private renderEffectChain(baseId: SurfaceId, effects: LayerEffect[]): RenderTexture | null {
		const w = this.doc.width;
		const h = this.doc.height;
		const baseTex = this.surfaces.getTexture(baseId);

		// Ping-pong between two temp textures so we can chain filters.
		let ping = createSurfaceTexture(w, h);
		let pong = createSurfaceTexture(w, h);
		let src: Texture = baseTex;
		const filtersToDestroy: Filter[] = [];

		for (const eff of effects) {
			const def = effectById(eff.id);
			if (!def) continue;
			// An effect may be a single pass or a chain (e.g. the separable
			// median: one horizontal + one vertical pass).
			const chain = asFilterChain(def.filter(eff.settings, true));
			if (!chain.length) continue;
			filtersToDestroy.push(...chain);
			const sprite = new Sprite(src);
			sprite.filters = chain;
			this.surfaces.renderInto(ping, sprite, true);
			sprite.destroy();
			src = ping;
			// swap
			const t = ping;
			ping = pong;
			pong = t;
		}

		for (const f of filtersToDestroy) f.destroy();
		// If no effects actually ran, src is still baseTex — clean up temps.
		if (src === baseTex) {
			ping.destroy(true);
			pong.destroy(true);
			return null;
		}
		// `src` now points to the last written texture (either ping or pong).
		// The OTHER one is the unused intermediate — dispose it.
		const unused = src === ping ? pong : ping;
		unused.destroy(true);
		return src as RenderTexture;
	}

	/** Disposes all cached layer-effect textures. Called before rebuildLayers. */
	private clearLayerEffectTextures(): void {
		for (const tex of this.layerEffectTextures.values()) tex.destroy(true);
		this.layerEffectTextures.clear();
	}

	/** Re-renders effects for a single layer. Call after adding/removing/
	 * toggling/editing layer effects. Safe to call when the layer has no effects. */
	refreshLayerEffects(layerId: string): void {
		const idx = this.doc.layers.findIndex((l) => l.id === layerId);
		if (idx < 0) return;
		const layer = this.doc.layers[idx];
		const sprite = this.layerSprites[idx];
		if (!sprite) return;

		// Dispose old cache for this layer.
		const old = this.layerEffectTextures.get(layerId);
		if (old) {
			old.destroy(true);
			this.layerEffectTextures.delete(layerId);
		}

		const tex = this.layerEffectTexture(layer) ?? this.surfaces.getTexture(layer.surfaceId);
		sprite.texture = tex;
		this.applySampling();
	}

	/** Puts an in-flight effect preview back onto the freshly built active-layer
	 * sprite. The preview is only still valid when it was rendered from the
	 * layer's CURRENT surface — otherwise it is dropped. */
	private restorePreview(): void {
		if (!this.previewTexture) return;
		const [sprite, layer] = this.previewTarget();
		const sizeMatches = this.previewWidth === this.doc.width && this.previewHeight === this.doc.height;
		if (sprite && layer && sizeMatches && layer.surfaceId === this.previewSurfaceId) {
			sprite.texture = this.previewTexture;
			this.applySampling();
			return;
		}
		this.previewTexture = null;
		this.previewLayerId = null;
		this.previewSurfaceId = null;
		this.destroyPreviewTargets();
	}

	/** Re-inserts the live stroke overlay directly ABOVE the ACTIVE layer sprite
	 * so an in-progress stroke composites at the correct layer position instead
	 * of painting over every layer until release. */
	setStrokeOverlayPosition(): void {
		const overlay = this.strokeOverlay;
		if (!overlay) return;
		if (overlay.parent !== this.root) this.root.addChild(overlay);
		const idx = this.doc.layers.findIndex((layer) => layer.id === this.doc.activeLayerId);
		const anchor = idx >= 0 ? this.layerSprites[idx] : null;
		if (!anchor || anchor.parent !== this.root) return;
		this.root.removeChild(overlay);
		const next = this.root.children[this.root.getChildIndex(anchor) + 1];
		if (next) this.root.addChildAt(overlay, this.root.getChildIndex(next));
		else this.root.addChild(overlay);
	}

	/** Rebuilds layer sprites after a surface swap (e.g. after an effect). */
	resync(surfaces: SurfaceStore): void {
		this.rebuildLayers(surfaces);
		this.resyncSize();
		this.setCrisp(this.crisp);
	}

	/**
	 * Re-syncs doc-sized scene furniture after the document dimensions change
	 * (crop to selection, including its undo/redo): the checkerboard area and
	 * the pooled stroke buffer/overlay. The stroke clip is dropped with the
	 * overlay (a selection never survives a resize — crop clears it).
	 */
	resyncSize(): void {
		this.checker.width = this.doc.width;
		this.checker.height = this.doc.height;
		if (this.strokeBuffer) {
			this.strokeBuffer.destroy(true);
			this.strokeBuffer = null;
		}
		if (this.strokeOverlay) {
			if (this.strokeOverlay.parent) this.strokeOverlay.parent.removeChild(this.strokeOverlay);
			this.strokeOverlay.destroy();
			this.strokeOverlay = null;
		}
		if (this.strokeClipSprite) {
			this.strokeClipSprite.destroy();
			this.strokeClipSprite = null;
		}
		this.strokeClipTexture = null;
		this.raiseTop();
	}

	setActiveLayerPreview(texture: Texture | null, fallback: Texture | null = null): void {
		const idx = this.doc.layers.findIndex((layer) => layer.id === this.doc.activeLayerId);
		const sprite = idx >= 0 ? this.layerSprites[idx] : null;
		if (!sprite) return;
		if (texture) sprite.texture = texture;
		else if (fallback) sprite.texture = fallback;
		// A floating paste / move shows a freshly rendered layer texture,
		// which starts out with linear sampling: zoomed in, the whole layer
		// went soft until the float was placed.
		this.applySampling();
	}

	/** Swaps the transparency checkerboard theme (tileScale is preserved). */
	setCheckerTheme(dark: boolean): void {
		this.checker.texture = checkerTexture(SQUARE, dark ? 'dark' : 'bright');
	}

	/** Lazily allocates the pooled stroke buffer + overlay (doc-sized). */	ensureStroke(): { target: RenderTexture; overlay: Sprite } {
		if (!this.strokeBuffer || !this.strokeOverlay) {
			this.strokeBuffer = createSurfaceTexture(this.doc.width, this.doc.height);
			this.strokeOverlay = new Sprite(this.strokeBuffer);
			this.strokeOverlay.visible = false;
			if (this.strokeBuffer.source) {
				this.strokeBuffer.source.scaleMode = this.crisp ? 'nearest' : 'linear';
				this.strokeBuffer.source.style.update();
			}
			this.root.addChild(this.strokeOverlay);
			this.setStrokeOverlayPosition();
			// A selection may already be active when the overlay is created —
			// apply the pending clip texture now.
			if (this.strokeClipTexture) this.applyStrokeClip(this.strokeClipTexture);
			this.raiseTop();
		}
		return { target: this.strokeBuffer, overlay: this.strokeOverlay };
	}

	/** True when the live-preview overlay is currently shown. */
	get strokeActive(): boolean {
		return !!this.strokeOverlay?.visible;
	}

	// Live effect preview on the ACTIVE layer sprite (used by effect dialogs
	// and the legacy adjustment dialogs).
	//
	// The preview is rendered OFF-SCREEN into a doc-sized surface (exactly the
	// way the apply path renders it) and the result is swapped onto the layer
	// sprite. It deliberately does NOT attach the filter to the sprite: Pixi
	// clips a live filter's bounds to the current viewport, and the shader's
	// `vTextureCoord` is normalised over that CLIPPED region — so a live
	// filter (a) made procedural effects like Clouds/Flames re-generate their
	// pattern from the visible window (pattern shifting with every zoom/pan,
	// never matching the applied result) and (b) sampled the doc-sized
	// selection mask / original pixels in the wrong place, so the effect was
	// not actually scoped to the selection.
	private previewFiltered: RenderTexture | null = null;
	private previewComposed: RenderTexture | null = null;
	private previewWidth = 0;
	private previewHeight = 0;
	/** The preview texture currently swapped onto the active layer sprite. */
	private previewTexture: RenderTexture | null = null;
	/** Layer the preview was rendered for (survives an active-layer switch). */
	private previewLayerId: string | null = null;
	/** Layer surface the preview was rendered from (invalidated by a swap). */
	private previewSurfaceId: SurfaceId | null = null;

	private activeLayerSprite(): Sprite | null {
		const idx = this.doc.layers.findIndex((l) => l.id === this.doc.activeLayerId);
		return idx >= 0 ? (this.layerSprites[idx] ?? null) : null;
	}

	/** Sprite + layer the current preview is attached to, or [null, null]. */
	private previewTarget(): [Sprite | null, Layer | null] {
		if (!this.previewLayerId) return [null, null];
		const idx = this.doc.layers.findIndex((l) => l.id === this.previewLayerId);
		if (idx < 0) return [null, null];
		return [this.layerSprites[idx] ?? null, this.doc.layers[idx] ?? null];
	}

	/** (Re)creates the pooled doc-sized preview surfaces. */
	private ensurePreviewTargets(w: number, h: number): void {
		if (this.previewFiltered && this.previewComposed && this.previewWidth === w && this.previewHeight === h)
			return;
		this.destroyPreviewTargets();
		this.previewFiltered = createSurfaceTexture(w, h);
		this.previewComposed = createSurfaceTexture(w, h);
		this.previewWidth = w;
		this.previewHeight = h;
	}

	private destroyPreviewTargets(): void {
		this.previewFiltered?.destroy(true);
		this.previewComposed?.destroy(true);
		this.previewFiltered = null;
		this.previewComposed = null;
		this.previewWidth = 0;
		this.previewHeight = 0;
	}

	/**
	 * Applies (or removes) a temporary effect preview on the active layer.
	 *
	 * The layer itself is never modified — only the texture its sprite shows —
	 * so nothing is recorded in history and Cancel is free. When a selection is
	 * active the filtered result is clipped to it and the untouched layer shows
	 * through everywhere else, mirroring the apply path.
	 *
	 * `filter` is consumed (destroyed) by this call.
	 */
	setActiveLayerFilter(filter: Filter | Filter[] | null, source?: Texture): void {
		this.clearActiveLayerFilter();
		const chain = filter ? asFilterChain(filter) : [];
		// `source` (CPU effects): a finished doc-sized result shown as-is.
		if (!chain.length && !source) return;

		const layer = this.doc.activeLayer;
		const sprite = this.activeLayerSprite();
		if (!layer || !sprite || !this.surfaces.has(layer.surfaceId)) {
			for (const f of chain) f.destroy();
			return;
		}

		const surfaces = this.surfaces;
		const w = this.doc.width;
		const h = this.doc.height;
		this.ensurePreviewTargets(w, h);
		const filtered = this.previewFiltered!;
		const original = surfaces.getTexture(layer.surfaceId);
		this.previewLayerId = layer.id;
		this.previewSurfaceId = layer.surfaceId;

		// 1) the effect, rendered at document resolution — identical to
		//    applyFilterSwap's off-screen pass.
		const input = new Sprite(source ?? original);
		if (chain.length) input.filters = chain;
		surfaces.renderInto(filtered, input, true);
		input.destroy();
		for (const f of chain) f.destroy();

		// 2) scope it to the selection (the mask is doc-sized, so it lines up
		//    with the filtered result 1:1).
		const sel = this.doc.selection;
		const mask =
			sel.active && sel.maskId && surfaces.has(sel.maskId) ? surfaces.getTexture(sel.maskId) : null;
		if (!mask) {
			this.previewTexture = filtered;
			sprite.texture = filtered;
		} else {
			const composed = this.previewComposed!;
			// a) the untouched layer …
			const base = new Container();
			base.addChild(new Sprite(original));
			// … with the selected region erased (as applyFilterSwap does):
			// drawing the result normally over the original could only add
			// alpha, so effects that lower it (Feather, …) would not show.
			const eraser = new Sprite(mask);
			eraser.blendMode = 'erase';
			base.addChild(eraser);
			surfaces.renderInto(composed, base, true);
			base.destroy({ children: true });
			// b) … with the filtered result painted on top, clipped to the mask
			// (same construction as render/blitMaskedInto).
			const holder = new Container();
			const maskSprite = new Sprite(mask);
			holder.addChild(new Sprite(filtered));
			holder.addChild(maskSprite);
			holder.mask = maskSprite;
			surfaces.renderInto(composed, holder, false);
			holder.destroy({ children: true });
			this.previewTexture = composed;
			sprite.texture = composed;
		}
		this.applySampling();
	}

	/** True while an effect/adjustment preview is shown on a layer. */
	hasActiveLayerFilter(): boolean {
		return this.previewTexture !== null;
	}

	/** Restores the layer's own texture on its sprite and frees the pooled
	 * preview surfaces. Safe to call when no preview is active. */
	clearActiveLayerFilter(): void {
		if (this.previewTexture) {
			const [sprite, layer] = this.previewTarget();
			this.previewTexture = null;
			if (sprite && layer && this.surfaces.has(layer.surfaceId))
				sprite.texture = this.surfaces.getTexture(layer.surfaceId);
		}
		this.previewLayerId = null;
		this.previewSurfaceId = null;
		this.destroyPreviewTargets();
		this.applySampling();
	}

	/** Applies the document view transform to the scene. Called on attach and on
	 * every zoom/pan so the active document reflects the latest view. */
	applyView(zoom: number, panX: number, panY: number): void {
		this.zoom = zoom;
		this.root.scale.set(zoom, zoom);
		this.root.position.set(panX, panY);
		// Keep checker squares constant in screen space.
		this.checker.tileScale.set(BASE / (BASE * zoom), BASE / (BASE * zoom));
		// Zooming in at/above 100% always shows the real pixels (nearest
		// sampling); below 100% linear sampling keeps the downscale smooth.
		this.setCrisp(zoom >= 1);
		// Ants line width/dash lengths are expressed in screen px, so the
		// outline must be re-stroked whenever the zoom changes.
		if (this.outlineLoops) this.strokeOutline();
		if (this.draftVertices) this.drawDraftVertices();
	}

	/** nearest vs linear sampling for the layer + live-stroke sprites. */
	private setCrisp(crisp: boolean): void {
		this.crisp = crisp;
		this.applySampling();
	}

	/** Applies the current sampling mode to EVERY sprite/texture present right
	 * now — must always run (not just on a mode flip), because surfaces are
	 * swapped/created per stroke and a freshly created texture would otherwise
	 * keep its default (linear) sampling while zoomed in.
	 *
	 * NOTE: after changing `source.scaleMode`, `source.style.update()` must be
	 * called — TextureStyle only emits its "change" event from `update()`, so
	 * without it the GPU keeps the previously cached (linear) sampler. */
	private applySampling(): void {
		const mode = this.crisp ? 'nearest' : 'linear';
		for (const sprite of this.layerSprites) {
			const src = sprite.texture?.source;
			if (src && src.scaleMode !== mode) {
				src.scaleMode = mode;
				src.style.update();
			}
		}
		const floatSrc = this.floating?.texture?.source;
		if (floatSrc && floatSrc.scaleMode !== mode) {
			floatSrc.scaleMode = mode;
			floatSrc.style.update();
		}
		const buf = this.strokeBuffer?.source;
		if (buf && buf.scaleMode !== mode) {
			buf.scaleMode = mode;
			buf.style.update();
		}
	}

	// --- selection overlay -------------------------------------------------

	/**
	 * Shows (or hides) the selection ants / tool-draft outline. `loops` are
	 * closed image-space point lists; each loop is stroked twice — a wide white
	 * pass under a narrow dark pass — so the line stays visible on both dark
	 * and light pixels. Widths and dash lengths are in screen px (converted via
	 * the current zoom), so the outline looks identical at any zoom level.
	 */
	showSelectionOutline(loops: Point[][] | null, dashed: boolean): void {
		this.outlineLoops = loops && loops.length ? loops : null;
		this.outlineDashed = dashed;
		this.strokeOutline();
	}

	/**
	 * Shows the vertices of a polygon under construction as dots of
	 * `radiusScreen` px (bigger for touch). With `markFirst` the first vertex
	 * is drawn as a ring — tapping it closes the polygon. `null` hides them.
	 */
	showDraftVertices(pts: Point[] | null, radiusScreen = 4, markFirst = false): void {
		this.draftVertices = pts && pts.length ? { pts, radius: radiusScreen, markFirst } : null;
		this.drawDraftVertices();
	}

	private drawDraftVertices(): void {
		const g = this.vertexDots;
		g.clear();
		const d = this.draftVertices;
		if (!d) return;
		const z = Math.max(this.zoom, 1e-4);
		const r = d.radius / z;
		const line = 1.5 / z;
		d.pts.forEach((p, i) => {
			if (i === 0 && d.markFirst) {
				// close target: a larger accent ring with a white core
				g.circle(p.x, p.y, r * 1.6).fill({ color: 0x3878ae, alpha: 0.35 }).stroke({ color: 0x3878ae, width: 2 / z });
				g.circle(p.x, p.y, r * 0.7).fill(0xffffff);
				return;
			}
			g.circle(p.x, p.y, r).fill(0xffffff).stroke({ color: 0x3878ae, width: line });
		});
	}

	/** Clears the selection overlay (ants + drafts). */
	clearSelectionOutline(): void {
		this.showSelectionOutline(null, true);
	}

	/** (Re)strokes the stored outline at the current zoom. */
	private strokeOutline(): void {
		this.ants.clear();
		const loops = this.outlineLoops;
		if (!loops) return;
		const z = Math.max(this.zoom, 1e-4);
		// One SCREEN pixel wide, aligned to device pixels: otherwise the line
		// straddles two pixel rows and looks 2 px thick and blurry.
		const res = Math.max(1, (typeof window !== 'undefined' && window.devicePixelRatio) || 1);
		const panX = this.root.position.x;
		const panY = this.root.position.y;
		const shrink = pageShrink();
		const line = Math.ceil(SEL_LINE_SCREEN * shrink - 0.01); // device px
		const centre = line % 2 ? 0.5 : 0;
		const snapX = (x: number) => ((Math.floor((panX + x * z) * res) + centre) / res - panX) / z;
		const snapY = (y: number) => ((Math.floor((panY + y * z) * res) + centre) / res - panY) / z;
		const snapped = loops
			.filter((loop) => loop && loop.length >= 2)
			.map((loop) => loop.map((p) => ({ x: snapX(p.x), y: snapY(p.y) })));
		const style = { width: line / (z * res), alpha: 1, cap: 'butt' as const, join: 'miter' as const };
		// Solid white line, then black dashes on it → white/black alternating,
		// marching (also while a selection is still being dragged).
		for (const loop of snapped) addClosedLoop(this.ants, loop);
		this.ants.stroke({ ...style, color: 0xffffff });
		for (const loop of snapped) {
			const dash = (SEL_DASH_SCREEN * shrink) / z;
			addDashedLoop(this.ants, loop, dash, dash, (this.antsOffset * shrink) / z);
		}
		this.ants.stroke({ ...style, color: 0x000000 });
	}

	/** Hides/shows the text-layer frame (e.g. while the text editor is open). */
	setTextBoxSuppressed(suppressed: boolean): void {
		this.textBoxSuppressed = suppressed;
		this.updateTextBox();
	}

	/**
	 * Draws a frame around the text of the active layer when it is a text
	 * layer. The layout box is the stored raster box minus the bleed pad that
	 * rasterizeText adds on every side. Re-stroked only when the box, the zoom
	 * or the visibility changes.
	 */
	private updateTextBox(): void {
		const layer = this.doc.layers.find((l) => l.id === this.doc.activeLayerId);
		const t = !this.textBoxSuppressed && layer?.kind === 'text' && layer.visible ? layer.text : undefined;
		let key = '';
		let x = 0;
		let y = 0;
		let w = 0;
		let h = 0;
		if (t) {
			const pad = Math.ceil(t.size * 0.5);
			x = t.x;
			y = t.y;
			w = Math.max(1, t.width - pad * 2);
			h = Math.max(1, t.height - pad * 2);
			key = `${x},${y},${w},${h},${this.zoom},${pageShrink()}`;
		}
		if (key === this.textBoxKey) return;
		this.textBoxKey = key;
		this.textBox.clear();
		if (!t) return;
		const z = Math.max(this.zoom, 1e-4) / pageShrink();
		// A few screen px of breathing room around the glyphs.
		const m = 3 / z;
		const loop: Point[] = [
			{ x: x - m, y: y - m },
			{ x: x + w + m, y: y - m },
			{ x: x + w + m, y: y + h + m },
			{ x: x - m, y: y + h + m }
		];
		addClosedLoop(this.textBox, loop);
		this.textBox.stroke({ width: ANT_HALO_SCREEN / z, color: 0xffffff, alpha: 0.9, join: 'miter' });
		addDashedLoop(this.textBox, loop, ANT_DASH_ON_SCREEN / z, ANT_DASH_OFF_SCREEN / z);
		this.textBox.stroke({ width: ANT_CORE_SCREEN / z, color: 0x3878ae, alpha: 1, cap: 'butt', join: 'miter' });
	}

	showTransformHandles(bounds:{ x: number; y: number; width: number; height: number } | null): void {
		this.transformHandles.clear();
		this.transformHandles.visible = !!bounds;
		if (!bounds) return;
		const size = 8 / this.zoom;
		const half = size / 2;
		const points = [
			[bounds.x, bounds.y],
			[bounds.x + bounds.width / 2, bounds.y],
			[bounds.x + bounds.width, bounds.y],
			[bounds.x + bounds.width, bounds.y + bounds.height / 2],
			[bounds.x + bounds.width, bounds.y + bounds.height],
			[bounds.x + bounds.width / 2, bounds.y + bounds.height],
			[bounds.x, bounds.y + bounds.height],
			[bounds.x, bounds.y + bounds.height / 2]
		];
		for (const [x, y] of points) {
			this.transformHandles.rect(x - half, y - half, size, size).fill(0x3878ae).stroke({ color: 0xffffff, width: 1 / this.zoom });
		}
		this.transformHandles
			.circle(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2, size * 0.7)
			.fill(0x3878ae)
			.stroke({ color: 0xffffff, width: 1 / this.zoom });
	}

	/** Hides the selection marker — blue veil AND the marching-ants outline —
	 * without touching the selection itself: filter dialogs offer this so the
	 * preview is seen unobstructed. */
	setVeilVisible(visible: boolean): void {
		this.veil.visible = visible;
		this.ants.visible = visible;
	}

	/**
	 * Shows/hides the translucent blue veil that indicates the selected region
	 * (Paint.NET style). The indicator samples the selection-mask texture: it is
	 * a light-blue tint over exactly the pixels that are selected, which makes
	 * donut/complement selections obvious.
	 */
	setSelectionTint(texture: Texture | null): void {
		this.tintShape.clear();
		if (!texture) {
			if (this.tintSprite) {
				this.veil.removeChild(this.tintSprite);
				this.tintSprite.destroy();
				this.tintSprite = null;
				this.raiseTop();
			}
			return;
		}
		if (!this.tintSprite) {
			this.tintSprite = new Sprite(texture);
			this.tintSprite.tint = 0x8fc7ff; // light blue veil
			this.tintSprite.alpha = 0.32;
			this.veil.addChildAt(this.tintSprite, 0); // under the shape veil
			this.raiseTop();
		} else {
			this.tintSprite.texture = texture;
		}
		// The veil shows mask PIXELS: never smoothed when zoomed in.
		const src = texture.source;
		if (src && src.scaleMode !== 'nearest') {
			src.scaleMode = 'nearest';
			src.style.update();
		}
		// a fresh mask texture is anchored at the origin — any offset applied
		// while a floating selection was dragged no longer applies
		this.tintSprite.anchor.set(0, 0);
		this.tintSprite.position.set(0, 0);
		this.tintSprite.scale.set(1, 1);
		this.tintSprite.rotation = 0;
	}

	/** Fills the blue veil from selection geometry (image space). Used for
	 * simple shapes so the overlay is not clipped to the document-sized mask. */
	setSelectionTintFromLoops(loops: Point[][] | null): void {
		if (this.tintSprite) {
			this.veil.removeChild(this.tintSprite);
			this.tintSprite.destroy();
			this.tintSprite = null;
		}
		this.tintShape.clear();
		if (!loops?.length) return;
		let filled = false;
		for (const loop of loops) {
			if (!loop || loop.length < 3) continue;
			this.tintShape.poly(loop, true);
			filled = true;
		}
		if (filled) this.tintShape.fill({ color: 0x8fc7ff, alpha: 0.32 });
	}

	/** Offsets the blue veil (image px) so it travels with a floating selection
	 * while the Move tool drags it; reset by the next setSelectionTint call. */
	setSelectionTintOffset(x: number, y: number): void {
		if (this.tintSprite) this.tintSprite.position.set(x, y);
	}

	setSelectionTintTransform(
		pivotX: number,
		pivotY: number,
		offsetX: number,
		offsetY: number,
		scaleX: number,
		scaleY: number,
		rotation: number,
		skewX = 0,
		skewY = 0
	): void {
		if (!this.tintSprite) return;
		this.tintSprite.anchor.set(pivotX / this.doc.width, pivotY / this.doc.height);
		this.tintSprite.position.set(pivotX + offsetX, pivotY + offsetY);
		this.tintSprite.scale.set(scaleX, scaleY);
		this.tintSprite.rotation = rotation;
		this.tintSprite.skew.set(skewX, skewY);
	}

	/**
	 * Shows/hides the floating content of a selection being moved (Move tool).
	 * `texture` is a bounds-sized surface; `x`/`y` place it in image px. The
	 * sprite sits above the blue tint but below the ants outline.
	 */
	setFloatingTexture(texture: Texture | null, x = 0, y = 0): void {
		if (!texture) {
			this.floatingTexture = null;
			this.floatingQuad = null;
			this.floatingNet = null;
			this.syncFloatingMesh();
			this.syncFloatingNet();
			if (this.floating) {
				this.top.removeChild(this.floating);
				this.floating.destroy();
				this.floating = null;
			}
			return;
		}
		if (!this.floating) {
			this.floating = new Sprite(texture);
			this.addUnderVeil(this.floating);
			this.raiseTop();
		}
		this.floating.texture = texture;
		this.floating.position.set(x, y);
		this.floatingTexture = texture;
		this.applySampling();
		this.syncFloatingMesh();
		this.syncFloatingNet();
	}

	/**
	 * Shows the floating content warped onto four image-space corners (Move
	 * tool Distort / 3D-Rotate sub-modes) instead of the affine sprite.
	 * `null` restores the sprite. Corners are absolute image px, clockwise
	 * from the top-left.
	 */
	setFloatingQuad(corners: [Point, Point, Point, Point] | null): void {
		this.floatingQuad = corners ? ([{ ...corners[0] }, { ...corners[1] }, { ...corners[2] }, { ...corners[3] }] as [Point, Point, Point, Point]) : null;
		this.syncFloatingMesh();
	}

	/** Warp mode: shows the floating content on the Bézier patch of `net`
	 * (16 control points, image space); null removes it. */
	setFloatingNet(net: Point[] | null): void {
		this.floatingNet = net ? net.map((p) => ({ ...p })) : null;
		this.syncFloatingNet();
	}

	private syncFloatingNet(): void {
		const texture = this.floatingTexture;
		if (!this.floatingNet || !texture) {
			if (this.netMeshObj) {
				this.top.removeChild(this.netMeshObj);
				this.netMeshObj.destroy();
				this.netMeshObj = null;
			}
			if (this.netGeometry) {
				this.netGeometry.destroy();
				this.netGeometry = null;
			}
			if (this.floating && !this.floatingQuad) this.floating.visible = true;
			return;
		}
		const m = netMesh(this.floatingNet);
		if (!this.netMeshObj || this.netMeshObj.texture !== texture || !this.netGeometry) {
			if (this.netMeshObj) {
				this.top.removeChild(this.netMeshObj);
				this.netMeshObj.destroy();
			}
			if (this.netGeometry) this.netGeometry.destroy();
			this.netGeometry = new MeshGeometry({ positions: m.positions, uvs: m.uvs, indices: m.indices });
			const mesh = new Mesh({ texture, geometry: this.netGeometry });
			this.addUnderVeil(mesh);
			this.netMeshObj = mesh;
			this.raiseTop();
		} else {
			this.netGeometry.positions = m.positions;
		}
		if (this.floating) this.floating.visible = false;
	}

	/** Creates / updates / removes the warped floating mesh to match
	 * `floatingQuad` + `floatingTexture`. */
	private syncFloatingMesh(): void {
		const texture = this.floatingTexture;
		if (!this.floatingQuad || !texture) {
			if (this.floatingMesh) {
				this.top.removeChild(this.floatingMesh);
				this.floatingMesh.destroy();
				this.floatingMesh = null;
			}
			if (this.floatingMeshGeometry) {
				this.floatingMeshGeometry.destroy();
				this.floatingMeshGeometry = null;
			}
			if (this.floating) this.floating.visible = !this.floatingNet;
			return;
		}
		if (!this.floatingMesh || this.floatingMesh.texture !== texture) {
			if (this.floatingMesh) {
				this.top.removeChild(this.floatingMesh);
				this.floatingMesh.destroy();
			}
			if (this.floatingMeshGeometry) this.floatingMeshGeometry.destroy();
			this.floatingMeshGeometry = new PerspectivePlaneGeometry({
				width: texture.width,
				height: texture.height,
				verticesX: 24,
				verticesY: 24
			});
			const mesh = new Mesh({ texture, geometry: this.floatingMeshGeometry });
			this.addUnderVeil(mesh);
			this.floatingMesh = mesh;
			this.raiseTop();
		}
		const q = this.floatingQuad;
		this.floatingMeshGeometry!.setCorners(q[0].x, q[0].y, q[1].x, q[1].y, q[2].x, q[2].y, q[3].x, q[3].y);
		this.floatingMesh!.position.set(0, 0);
		if (this.floating) this.floating.visible = false;
	}

	/** Applies the current floating-selection transform in image space. */
	setFloatingTransform(
		pivotLocalX: number,
		pivotLocalY: number,
		pivotX: number,
		pivotY: number,
		offsetX: number,
		offsetY: number,
		scaleX: number,
		scaleY: number,
		rotation: number,
		skewX = 0,
		skewY = 0
	): void {
		if (!this.floating) return;
		this.floating.anchor.set(pivotLocalX / this.floating.texture.width, pivotLocalY / this.floating.texture.height);
		this.floating.position.set(pivotX + offsetX, pivotY + offsetY);
		this.floating.scale.set(scaleX, scaleY);
		this.floating.rotation = rotation;
		this.floating.skew.set(skewX, skewY);
	}

	/**
	 * Attaches/detaches a Sprite alpha-mask to the live stroke overlay, so an
	 * in-progress stroke preview is clipped by the active selection (the commit
	 * path applies the same clip in BrushEngine). `null` removes the clip.
	 *
	 * A Sprite mask uses Pixi's AlphaMask path (the child's pixels are
	 * multiplied by the mask sprite's RED channel), so the doc-sized white mask
	 * surface clips exactly where it is painted.
	 */
	setStrokeClipTexture(texture: Texture | null): void {
		this.strokeClipTexture = texture;
		if (texture && !this.strokeOverlay) {
			// Overlay not allocated yet — ensureStroke() applies the pending clip.
			return;
		}
		this.applyStrokeClip(texture);
	}

	private applyStrokeClip(texture: Texture | null): void {
		if (this.strokeClipSprite) {
			if (this.strokeOverlay) this.strokeOverlay.mask = null;
			this.strokeClipSprite.destroy();
			this.strokeClipSprite = null;
		}
		if (!texture || !this.strokeOverlay) return;
		const sprite = new Sprite(texture);
		sprite.position.set(0, 0);
		// Parent to the ROOT (same image-space as the overlay) so the mask
		// shares the overlay's transform chain; Pixi marks the sprite
		// non-renderable once it is assigned as a mask, so it never draws.
		this.root.addChild(sprite);
		this.strokeOverlay.mask = sprite;
		this.strokeClipSprite = sprite;
	}

	/** Frees GPU resources (textures are owned by the SurfaceStore). */
	dispose(): void {
		this.destroyPreviewTargets();
		this.clearLayerEffectTextures();
		if (this.floatingMeshGeometry) {
			this.floatingMeshGeometry.destroy();
			this.floatingMeshGeometry = null;
		}
		this.floatingMesh = null;
		this.root.destroy({ children: true });
		if (this.strokeBuffer) {
			this.strokeBuffer.destroy(true);
			this.strokeBuffer = null;
		}
		this.strokeOverlay = null;
		this.strokeClipSprite = null;
		this.strokeClipTexture = null;
		this.outlineLoops = null;
	}
}
