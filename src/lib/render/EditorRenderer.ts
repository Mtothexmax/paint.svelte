// Layer: render (pixi). Owns the single Pixi Application, per-document scenes,
// surface store and view reconciliation. This is the ONLY place pixi is wired
// to the app lifecycle.

import { Application, Sprite, type Texture } from 'pixi.js';
import type { ImageDocument } from '../core/document/ImageDocument';
import { documentRegistry, RegistryEvents } from '../core/document/registry';
import type { Point } from '../core/geometry';
import type { SurfaceId, Layer } from '../core/layers/Layer';
import { DocScene } from './DocScene';
import { installPixiBlendFix } from './pixiBlendFix';
import { installPixiExactInput } from './pixiExactInput';
import { SurfaceStore } from './SurfaceStore';
import { affinePoint } from './affine';
import { selectionOutlinePoints, traceSelectionOutline } from './selection';
import { extractStraightBytes } from './readback';
import { checkerTheme } from '../state/view';
import { get } from 'svelte/store';
import { finishFloatingMove } from '../state/moveTransform';
import { startHistoryMemory } from './historyMemory';

type DocId = string;

/** Minimum spacing of drawing-buffer reallocations while the window resizes. */
const RESIZE_THROTTLE_MS = 100;

/** Drawing-buffer px per CSS px. */
function deviceResolution(): number {
	return Math.max(window.devicePixelRatio || 1, 1);
}

export class EditorRenderer {
	app!: Application;
	readonly surfaces = new SurfaceStore();
	/** Current transparency-checkerboard theme (services keep it in sync). */
	checkerDark = false;
	private scenes = new Map<DocId, DocScene>();
	private activeScene: DocScene | null = null;
	/** False while a dialog hides the blue selection veil (all scenes). */
	private veilVisible = true;
	private transformHandlesVisible = false;
	private cssWidth = 0;
	private cssHeight = 0;
	private disposed = false;
	private unsubs: (() => void)[] = [];

	get viewWidth(): number {
		return this.cssWidth;
	}
	get viewHeight(): number {
		return this.cssHeight;
	}
	get ready(): boolean {
		return !!this.app;
	}

	async init(canvas: HTMLCanvasElement): Promise<void> {
		// Must run before any BlendModeFilter exists (see pixiBlendFix.ts).
		installPixiBlendFix();
		installPixiExactInput();
		const app = new Application();
		await app.init({
			canvas,
			preference: 'webgl',
			backgroundAlpha: 0,
			antialias: false,
			autoDensity: true,
			// Required for the advanced blend modes (difference, exclusion,
			// …): their filter samples the backdrop, which the WebGL
			// renderer only keeps with the back buffer enabled. Without it
			// Pixi warns and the layer silently composites as `normal`.
			useBackBuffer: true,
			resolution: deviceResolution()
		});
		this.app = app;
		app.ticker.add(this.followResolution);
		this.checkerDark = get(checkerTheme) === 'dark';
		this.surfaces.attach(app);
		this.wireRegistry();
		this.unsubs.push(startHistoryMemory(this.surfaces));
		// Render any documents that were already registered before init finished.
		for (const doc of documentRegistry.all) this.addDoc(doc);
		this.attachActive();
	}

	private wireRegistry(): void {
		this.unsubs.push(
			documentRegistry.events.on(RegistryEvents.opened, (d) => this.addDoc(d as ImageDocument))
		);
		this.unsubs.push(
			documentRegistry.events.on(
				RegistryEvents.active,
				(p) => this.attachActive(((p as { id: DocId | null }).id) ?? null)
			)
		);
		this.unsubs.push(
			documentRegistry.events.on(RegistryEvents.closed, (p) => {
				const { id } = p as { id: DocId; doc: ImageDocument };
				this.removeDoc(id);
			})
		);
	}

	private addDoc(doc: ImageDocument): void {
		if (this.scenes.has(doc.id)) return;
		try {
			const scene = new DocScene(doc, this.surfaces, this.checkerDark);
			scene.setVeilVisible(this.veilVisible);
			scene.setTextBoxSuppressed(this.textBoxSuppressed);
			this.scenes.set(doc.id, scene);
		} catch (err) {
			if (typeof console !== 'undefined')
				console.error(`[EditorRenderer] could not build scene for doc "${doc.name}":`, err);
		}
	}

	/** Applies the transparency-checkerboard theme to all open documents
	 * (and to documents opened later, via the flag). */
	setCheckerTheme(dark: boolean): void {
		this.checkerDark = dark;
		for (const scene of this.scenes.values()) scene.setCheckerTheme(dark);
	}

	private removeDoc(id: DocId): void {
		const scene = this.scenes.get(id);
		if (!scene) return;
		if (this.activeScene === scene) this.activeScene = null;
		scene.dispose();
		this.scenes.delete(id);
		scene.doc.history.clear(); // frees the surfaces its steps keep
		this.disposeSelectionMask(scene.doc);
		for (const layer of scene.doc.layers) this.surfaces.dispose(layer.surfaceId);
	}

	/** Returns (creating on demand) the doc-sized selection-mask surface for a
	 * document. The handle is cached on the domain SelectionModel. */
	ensureSelectionMask(doc: ImageDocument): SurfaceId {
		const existing = doc.selection.maskId;
		if (existing && this.surfaces.has(existing)) return existing;
		const id = this.surfaces.create(doc.width, doc.height);
		doc.selection.maskId = id;
		return id;
	}

	/** Frees the document's selection-mask surface (if any). */
	disposeSelectionMask(doc: ImageDocument): void {
		const id = doc.selection.maskId;
		if (!id) return;
		if (this.surfaces.has(id)) this.surfaces.dispose(id);
		doc.selection.maskId = null;
	}

	attachActive(id: DocId | null = documentRegistry.activeId): void {
		if (this.disposed || !this.app) return;
		if (this.activeScene) {
			this.app.stage.removeChild(this.activeScene.root);
			this.activeScene = null;
		}
		if (id === null) return;
		const scene = this.scenes.get(id);
		if (!scene) return;
		this.activeScene = scene;
		this.app.stage.addChild(scene.root);
		this.refreshActiveView();
		this.refreshActiveSelection();
	}

	/** Shows or hides the selection marker (blue veil + ants outline) in
	 * every document. Used by filter dialogs while they are open. */
	setSelectionVeilVisible(visible: boolean): void {
		this.veilVisible = visible;
		for (const scene of this.scenes.values()) scene.setVeilVisible(visible);
	}

	/** Called whenever the active view moved, for what is drawn over the
	 * canvas (components/canvas). */
	onViewChanged: (() => void) | null = null;

	/** Re-applies the active document's view transform to its scene. */
	refreshActiveView(): void {
		const doc = documentRegistry.active;
		if (!doc) return;
		const scene = this.activeScene;
		if (!scene) return;
		scene.applyView(doc.view.zoom, doc.view.panX, doc.view.panY);
		this.onViewChanged?.();
	}

	/** Returns the active scene's pooled stroke target + preview overlay. */
	getActiveStroke(): { target: import('pixi.js').RenderTexture; overlay: import('pixi.js').Sprite } | null {
		if (!this.activeScene || !documentRegistry.active) return null;
		return this.activeScene.ensureStroke();
	}

	/** Re-inserts the live stroke overlay above the ACTIVE layer sprite. Called
	 * when a stroke begins so the preview composites at the right z-position. */
	setStrokeOverlayPosition(): void {
		this.activeScene?.setStrokeOverlayPosition();
	}

	/** Whether the active-text-layer frame is hidden (no text tool / editor
	 * open). Remembered so scenes created later (new docs) start correct. */
	private textBoxSuppressed = true;

	/** Hides the text-layer frame on every scene (text tool not selected, or
	 * the text editor overlay is open). */
	setTextBoxSuppressed(suppressed: boolean): void {
		this.textBoxSuppressed = suppressed;
		for (const scene of this.scenes.values()) scene.setTextBoxSuppressed(suppressed);
	}

	/** Rebuilds the active scene's layer sprites (e.g. after a surface swap). */
	rebuildActiveLayers(): void {
		if (this.activeScene) this.activeScene.resync(this.surfaces);
	}

	/** Re-renders the live layer effects for a specific layer id. Call after
	 * adding, removing, toggling or editing layer effects. */
	refreshLayerEffects(layerId: string): void {
		this.activeScene?.refreshLayerEffects(layerId);
	}

	/**
	 * Texture to composite for a layer when exporting (PNG) or similar: the
	 * live effect-rendered texture when the layer has enabled effects,
	 * otherwise the raw surface texture. Borrowed — must NOT be destroyed.
	 * Null when there is no active scene (caller falls back to the surface).
	 */
	exportTextureFor(layer: Layer): Texture | null {
		return this.activeScene?.exportTextureFor(layer) ?? null;
	}

	setActiveLayerPreview(texture: Texture | null, fallback: Texture | null = null): void {
		this.activeScene?.setActiveLayerPreview(texture, fallback);
	}

	/**
	 * Shows/hides the selection overlay on the ACTIVE scene and (re)attaches
	 * the selection mask as the stroke-overlay clip. Called whenever the active
	 * document's selection changes and on every doc switch.
	 */
	refreshActiveSelection(): void {
		if (!this.app) return;
		const doc = documentRegistry.active;
		const scene = this.activeScene;
		if (!doc || !scene) return;
		const sel = doc.selection;
		if (!sel.active) {
			scene.showSelectionOutline(null, true);
			scene.showTransformHandles(null);
			scene.setStrokeClipTexture(null);
			scene.setSelectionTint(null);
			return;
		}
		const loops = this.selectionOutlineLoops(doc);
		scene.showSelectionOutline(loops, true);
		const bounds =
			sel.bounds ??
			sel.rect ??
			(loops?.length
				? (() => {
						const points = loops.flat();
						const xs = points.map((p) => p.x);
						const ys = points.map((p) => p.y);
						return {
							x: Math.min(...xs),
							y: Math.min(...ys),
							width: Math.max(...xs) - Math.min(...xs),
							height: Math.max(...ys) - Math.min(...ys)
						};
					})()
				: null);
		scene.showTransformHandles(null);
		const maskTex = sel.maskId && this.surfaces.has(sel.maskId) ? this.surfaces.getTexture(sel.maskId) : null;
		scene.setStrokeClipTexture(maskTex);
		if (this.usesGeometryTint(sel)) scene.setSelectionTintFromLoops(loops);
		else scene.setSelectionTint(maskTex);
	}

	getActiveSelectionBounds(): { x: number; y: number; width: number; height: number } | null {
		const doc = documentRegistry.active;
		if (!doc?.selection.active) return null;
		const bounds = doc.selection.bounds ?? doc.selection.rect;
		if (bounds) return bounds;
		const loops = this.selectionOutlineLoops(doc);
		if (!loops?.length) return null;
		const points = loops.flat();
		const xs = points.map((p) => p.x);
		const ys = points.map((p) => p.y);
		return {
			x: Math.min(...xs),
			y: Math.min(...ys),
			width: Math.max(...xs) - Math.min(...xs),
			height: Math.max(...ys) - Math.min(...ys)
		};
	}

	/**
	 * Transient draft preview (used by the selection tools while dragging,
	 * BEFORE anything is committed to the mask). Replaces the current ants
	 * until refreshActiveSelection() draws the committed state again.
	 */
	previewSelectionOutline(loops: Point[][] | null, dashed = false): void {
		if (this.activeScene) this.activeScene.showSelectionOutline(loops, dashed);
	}

	/** Vertex dots of a polygon being built (see DocScene.showDraftVertices). */
	previewPolygonVertices(pts: Point[] | null, radiusScreen = 4, markFirst = false): void {
		this.activeScene?.showDraftVertices(pts, radiusScreen, markFirst);
	}

	/** Shows/hides the floating moved-selection content on the ACTIVE scene
	 * (Move tool). `texture` is a bounds-sized surface placed at image `x/y`. */
	setActiveFloating(texture: Texture | null, x = 0, y = 0): void {
		this.activeScene?.setFloatingTexture(texture, x, y);
	}

	/** Warps the floating content onto four image-space corners (clockwise from
	 * the top-left) — the Distort / 3D-Rotate sub-modes. `null` restores the
	 * plain affine sprite. */
	setActiveFloatingQuad(corners: [Point, Point, Point, Point] | null): void {
		this.activeScene?.setFloatingQuad(corners);
	}

	/** Warp mode: floating content on a Bézier patch (null removes it). */
	setActiveFloatingNet(net: Point[] | null): void {
		this.activeScene?.setFloatingNet(net);
	}

	setActiveFloatingTransform(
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
		const doc = documentRegistry.active;
		const bounds = doc?.selection.bounds;
		if (!bounds) return;
		this.activeScene?.setFloatingTransform(
			pivotX - bounds.x,
			pivotY - bounds.y,
			pivotX,
			pivotY,
			offsetX,
			offsetY,
			scaleX,
			scaleY,
			rotation,
			skewX,
			skewY
		);
	}

	setTransformHandlesVisible(visible: boolean): void {
		this.transformHandlesVisible = visible;
		this.activeScene?.showTransformHandles(null);
	}

	/** Offsets the blue selection veil so it travels with the floating
	 * selection while the Move tool drags it. */
	setActiveTintOffset(x: number, y: number): void {
		this.activeScene?.setSelectionTintOffset(x, y);
	}

	setActiveTintTransform(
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
		this.activeScene?.setSelectionTintTransform(pivotX, pivotY, offsetX, offsetY, scaleX, scaleY, rotation, skewX, skewY);
	}

	setSelectionPreviewMask(maskId: SurfaceId): void {
		if (!this.activeScene || !this.surfaces.has(maskId)) return;
		this.activeScene.setSelectionTint(this.surfaces.getTexture(maskId));
	}

	/** Live ants preview shifted by (dx,dy) — drawn while the Move tool drags
	 * the selection content, so the outline travels with the floating pixels
	 * until the commit refreshes the selection from the model. */
	previewMovedSelectionOutline(dx: number, dy: number): void {
		const doc = documentRegistry.active;
		if (!doc || !this.activeScene) return;
		const loops = this.selectionOutlineLoops(doc);
		if (!loops) return;
		const moved = loops.map((loop) => loop.map((p) => ({ x: p.x + dx, y: p.y + dy })));
		this.activeScene.showSelectionOutline(moved, true);
		if (this.usesGeometryTint(doc.selection)) this.activeScene.setSelectionTintFromLoops(moved);
	}

	previewTransformedSelectionOutline(
		pivot: Point,
		offset: Point,
		scaleX: number,
		scaleY: number,
		rotation: number,
		skewX = 0,
		skewY = 0
	): void {
		const doc = documentRegistry.active;
		if (!doc || !this.activeScene) return;
		const loops = this.selectionOutlineLoops(doc);
		if (!loops) return;
		const state = { pivot, offset, scaleX, scaleY, rotation, skewX, skewY };
		const transformed = loops.map((loop) => loop.map((p) => affinePoint(state, p)));
		this.activeScene.showSelectionOutline(transformed, true);
		if (this.usesGeometryTint(doc.selection)) this.activeScene.setSelectionTintFromLoops(transformed);
	}

	/** Live ants preview warped by a homography — used while the Distort /
	 * 3D-Rotate sub-modes drag the floating selection. */
	previewWarpedSelectionOutline(h: { h: ArrayLike<number> } | null): void {
		const doc = documentRegistry.active;
		if (!doc || !this.activeScene) return;
		if (!h) {
			this.refreshActiveSelection();
			return;
		}
		const loops = this.selectionOutlineLoops(doc);
		if (!loops) return;
		const warp = (p: Point): Point => {
			const m = h.h;
			const w = m[6] * p.x + m[7] * p.y + m[8] || 1;
			return { x: (m[0] * p.x + m[1] * p.y + m[2]) / w, y: (m[3] * p.x + m[4] * p.y + m[5]) / w };
		};
		const transformed = loops.map((loop) => loop.map(warp));
		this.activeScene.showSelectionOutline(transformed, true);
		// A mask-texture veil cannot express a projective warp (sprites are
		// affine), so the warped outline is FILLED instead — for composite
		// (mask-derived) selections too, which is the state any selection ends
		// up in once a rotate/distort has been committed. Gating this on
		// usesGeometryTint() left those selections showing the pre-warp veil.
		// An INVERTED selection is the one case the outline cannot describe:
		// selectionOutlineLoops() appends the document border for it, so filling
		// the loops would flood the whole canvas.
		if (!doc.selection.inverted) this.activeScene.setSelectionTintFromLoops(transformed);
	}

	/** Only a plain rectangle (whole pixels anyway) is tinted from its
	 * geometry; every other selection shows its mask pixels. */
	private usesGeometryTint(sel: { kind: string; composite: boolean; inverted: boolean }): boolean {
		return sel.kind === 'rect' && !sel.composite && !sel.inverted;
	}

	/** Closed outline loops describing the active selection (mask is the
	 * authority; this is purely for drawing ants). When the mask is the
	 * complement (Invert Selection) the document border is added so the whole
	 * selection boundary is visible. */
	private selectionOutlineLoops(doc: ImageDocument): Point[][] | null {
		const loops: Point[][] = [];
		const shape = this.committedShapeLoops(doc);
		if (shape) loops.push(...shape);
		const sel = doc.selection;
		if (!sel.composite && sel.inverted) {
			loops.push([
				{ x: 0, y: 0 },
				{ x: doc.width, y: 0 },
				{ x: doc.width, y: doc.height },
				{ x: 0, y: doc.height }
			]);
		}
		return loops.length ? loops : null;
	}

	/** The committed selection geometry the transform handles are fitted to:
	 * traced loops for composite (mask-derived) selections, otherwise the
	 * plain shape geometry. No inverted border loop — handles fit the shape,
	 * never the document. Null when there is nothing to fit. */
	committedShapeLoops(doc: ImageDocument): Point[][] | null {
		const sel = doc.selection;
		// Composite (mask-derived) selections use the traced outline loops.
		if (sel.composite) {
			if (sel.outlineLoops?.length) return sel.outlineLoops;
			return null;
		}
		// Ellipse / lasso: the outline of the pixels the mask really covers
		// (image-pixel staircase), not the smooth shape — zoomed in, the ants
		// then show exactly which pixels are selected.
		if ((sel.kind === 'ellipse' || sel.kind === 'lasso') && sel.maskId && this.surfaces.has(sel.maskId)) {
			const traced = this.pixelShapeLoops(doc);
			if (traced?.length) return traced;
		}
		const geometry = selectionOutlinePoints(sel.kind, sel.rect, sel.points);
		if (geometry.length) return [geometry];
		return null;
	}

	/** Cached traced outline of a non-composite ellipse / lasso mask, keyed
	 * by the shape geometry (the same geometry always rasterises the same). */
	private pixelLoopsCache: { key: string; loops: Point[][] } | null = null;

	private pixelShapeLoops(doc: ImageDocument): Point[][] | null {
		const sel = doc.selection;
		if (!sel.maskId) return null;
		const key = [
			doc.id,
			doc.width,
			doc.height,
			sel.maskId,
			sel.kind,
			JSON.stringify(sel.rect),
			sel.points ? sel.points.length + ':' + sel.points.reduce((acc, p, i) => acc + p.x * (i + 1) + p.y * (i + 7), 0) : ''
		].join('|');
		if (this.pixelLoopsCache?.key === key) return this.pixelLoopsCache.loops;
		const loops = this.computeMaskOutline(sel.maskId, doc.width, doc.height);
		this.pixelLoopsCache = { key, loops };
		return loops;
	}

	/** Reads a mask surface back to the CPU and returns its outline loops — used
	 * for composite (add/subtract) selections that have no single geometric
	 * shape, so the marching-ants outline can still be drawn around the exact
	 * selected region. Readback is forced to resolution 1: the default would
	 * inherit the renderer's resolution (devicePixelRatio), which silently
	 * shifted the traced outline on scaled displays. */
	computeMaskOutline(maskId: SurfaceId, width: number, height: number): Point[][] {
		if (!this.app) return [];
		// Alpha-traced outline via the shared straight readback (alpha is
		// unaffected by the un-premultiply; routes around float direct-read).
		const { pixels, width: ew, height: eh } = extractStraightBytes(
			this,
			this.surfaces.getTexture(maskId),
			width,
			height
		);
		if (ew !== width || eh !== height) return [];
		return traceSelectionOutline(pixels, width, height);
	}

	/**
	 * Temporary effect preview on the active layer (effect + adjustment
	 * dialogs). The filter is rendered off-screen at document resolution — the
	 * same pass the apply path uses — and the result is swapped onto the layer
	 * sprite, so the preview is pixel-identical to what Apply produces and does
	 * not shift with zoom/pan. `null` removes the preview.
	 */
	setActiveLayerFilterPreview(filter: import('pixi.js').Filter | import('pixi.js').Filter[] | null): void {
		// Floating pixels (Move tool / paste) are not in the layer surface yet:
		// place them first, like Apply does (Paint.NET "Finish Pixels").
		if (filter) finishFloatingMove();
		this.activeScene?.setActiveLayerFilter(filter);
	}

	/** Shows a finished doc-sized result (CPU effects) as the active layer's
	 * preview. The texture is copied — the caller keeps ownership. */
	setActiveLayerTexturePreview(texture: import('pixi.js').Texture | null): void {
		if (texture) {
			finishFloatingMove();
			this.activeScene?.setActiveLayerFilter(null, texture);
		} else this.activeScene?.setActiveLayerFilter(null);
	}

	/** True while an effect/adjustment dialog shows its live preview. */
	hasActiveLayerFilterPreview(): boolean {
		return this.activeScene?.hasActiveLayerFilter() ?? false;
	}

	/** Call whenever the host element's CSS size changes. `onApply` runs right
	 * before the drawing buffer actually takes the new size (possibly later,
	 * see the throttle) — the place to move views along, so the picture never
	 * shifts against a canvas that still has the old size. */
	resize(widthCss: number, heightCss: number, onApply?: (width: number, height: number) => void): void {
		this.cssWidth = widthCss;
		this.cssHeight = heightCss;
		this.onResizeApply = onApply ?? null;
		// Resizing the renderer reallocates the canvas' WebGL drawing buffer
		// (width × height × devicePixelRatio², twice: width and height are
		// set separately). While the user drags the window edge that ran on
		// every frame and stalled the page for up to ~100 ms at a time — most
		// visible in the desktop app on HiDPI screens. Throttle it: the first
		// change applies at once, a burst after that at most every
		// RESIZE_THROTTLE_MS, and the final size always lands.
		const now = performance.now();
		const wait = this.lastResizeAt + RESIZE_THROTTLE_MS - now;
		if (wait <= 0 && this.resizeTimer === null) {
			this.applyResize(now);
		} else if (this.resizeTimer === null) {
			this.resizeTimer = setTimeout(() => {
				this.resizeTimer = null;
				this.applyResize(performance.now());
			}, Math.max(0, wait));
		}
	}

	private lastResizeAt = -Infinity;
	private onResizeApply: ((width: number, height: number) => void) | null = null;
	private resizeTimer: ReturnType<typeof setTimeout> | null = null;

	/** devicePixelRatio changes while the app runs (browser zoom, another
	 * monitor, a phone's desktop view) — not always with a new CSS size. */
	private readonly followResolution = (): void => {
		if (!this.app || !this.cssWidth || !this.cssHeight || this.resizeTimer !== null) return;
		if (deviceResolution() !== this.app.renderer.resolution) this.applyResize(performance.now());
	};

	private applyResize(now: number): void {
		this.lastResizeAt = now;
		if (!this.app || this.disposed) return;
		this.onResizeApply?.(this.cssWidth, this.cssHeight);
		this.onResizeApply = null;
		const { width, height } = this.app.renderer.screen;
		const resolution = deviceResolution();
		if (width !== this.cssWidth || height !== this.cssHeight || resolution !== this.app.renderer.resolution) {
			this.app.renderer.resize(this.cssWidth, this.cssHeight, resolution);
		}
		// Resizing clears the drawing buffer. Draw it again right away, in the
		// same task (ResizeObserver runs before paint): waiting for the next
		// ticker frame let the browser show one blank frame — the flicker
		// while dragging the window edge.
		this.app.render();
	}

	dispose(): void {
		this.disposed = true;
		if (this.resizeTimer !== null) clearTimeout(this.resizeTimer);
		for (const unsub of this.unsubs) unsub();
		this.unsubs = [];
		for (const scene of this.scenes.values()) scene.dispose();
		this.scenes.clear();
		this.surfaces.disposeAll();
		if (this.app) {
			this.app.destroy(true, { children: true, texture: true, textureSource: true });
		}
	}
}

// --- module-level singleton accessors -----------------------------------

let current: EditorRenderer | null = null;
let resolveReady: ((r: EditorRenderer) => void) | null = null;

/** Resolves once the EditorRenderer has been initialised with a canvas. */
export const rendererReady: Promise<EditorRenderer> = new Promise((resolve) => {
	resolveReady = resolve;
});

/** Creates (once) and returns the app renderer bound to `canvas`. */
export async function initEditorRenderer(canvas: HTMLCanvasElement): Promise<EditorRenderer> {
	if (current && current.ready) return current;
	if (!current) current = new EditorRenderer();
	await current.init(canvas);
	resolveReady?.(current);
	return current;
}

export function getEditorRenderer(): EditorRenderer {
	if (!current) throw new Error('EditorRenderer not initialised yet.');
	return current;
}

export function hasEditorRenderer(): boolean {
	return !!current;
}
