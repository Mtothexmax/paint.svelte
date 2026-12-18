// Layer: components/canvas. Everything the canvas is busy with: the pointer, the
// active tool and what each tool has open. EditorCanvas.svelte draws it and
// feeds it events; pointerDown.ts / pointerRelease.ts / keyboard.ts decide
// which tool gets a press, a release or a key.
import { get } from 'svelte/store';
import { documentRegistry } from '../../core/document/registry';
import type { ViewState } from '../../core/document/ImageDocument';
import type { Point } from '../../core/geometry';
import type { BrushEngine } from '../../render/BrushEngine';
import type { CloneEngine } from '../../render/CloneEngine';
import type { RecolorEngine } from '../../render/RecolorEngine';
import { getEditorRenderer } from '../../render/EditorRenderer';
import { cloneSize } from '../../state/clone';
import { recolorSize } from '../../state/recolor';
import { activeToolId, brushSize, statusBar } from '../../state/ui';
import eyedropperCursor from '../../assets/eyedropper-cursor.svg';
import { CanvasView } from './canvasView.svelte';
import { ColorProbe } from './colorProbe.svelte';
import { GradientDraft } from './gradientDraft.svelte';
import { LineDraft } from './lineDraft.svelte';
import { MoveTools } from './moveTools.svelte';
import { PolygonLasso } from './polygonLasso';
import { SelectionDrag } from './selectionDrag';
import { ShapeDraft } from './shapeDraft.svelte';
import { Stroke } from './stroke.svelte';
import { TextDraft } from './textDraft.svelte';
import { EYEDROPPER, PAINT_TOOLS, SELECT_TOOLS } from './tools';

/** Pipette pointer for the Color Picker; hotspot is its sampling tip, so
 * the tip lands exactly on the pixel the readout reports. */
const EYEDROPPER_CURSOR = `cursor: url("${eyedropperCursor}") 2 22, crosshair;`;

/** Tools with a plain crosshair, besides the painting and selecting ones. */
const CROSSHAIR_TOOLS = new Set(['bucket', 'wand', 'shape', 'line', 'gradient']);

export class CanvasTools {
	readonly view: CanvasView;
	readonly text: TextDraft;
	readonly shape = new ShapeDraft();
	readonly line: LineDraft;
	readonly gradient: GradientDraft;
	readonly selection: SelectionDrag;
	readonly polygon: PolygonLasso;
	readonly move: MoveTools;
	readonly probe: ColorProbe;
	readonly brush = new Stroke<Pick<BrushEngine, 'lineTo' | 'finish' | 'cancel'>>();
	readonly clone = new Stroke<CloneEngine>();
	readonly recolor = new Stroke<RecolorEngine>();

	/** The active tool; null while no document is open. */
	armed = $state<string | null>(null);
	/** Space is held: temporary pan (and the grab cursor shows right away). */
	spaceHeld = $state(false);
	zoomRightHeld = $state(false);
	panning = $state(false);
	private pan = { pointerId: -1, x: 0, y: 0, panX: 0, panY: 0 };

	/** The pointer, in screen px of the canvas. */
	pointerX = $state(-1000);
	pointerY = $state(-1000);
	pointerInside = $state(false);
	/** Radius of the brush preview on the screen. */
	ringR = $state(0);

	readonly cursor = $derived.by(() => this.cursorCss());

	constructor(element: () => HTMLElement) {
		this.view = new CanvasView(element);
		this.text = new TextDraft(this.view);
		this.line = new LineDraft(this.view);
		this.gradient = new GradientDraft(this.view);
		this.selection = new SelectionDrag(this.view);
		this.move = new MoveTools(this.view);
		this.polygon = new PolygonLasso(this);
		this.probe = new ColorProbe(this);
	}

	/** A tool that paints dabs of the preview ring's size. */
	get dabArmed(): boolean {
		return !!this.armed && (PAINT_TOOLS.has(this.armed) || this.armed === 'clone-stamp' || this.armed === 'recolor');
	}

	/** The tool or the open document changed: whatever belongs to another
	 * tool is finished or dropped. */
	updateArmed(): void {
		const tool = get(activeToolId);
		this.armed = documentRegistry.active ? tool : null;
		if (this.armed !== 'zoom') this.zoomRightHeld = false;
		// Dropping the readout on a tool switch keeps a stale swatch from
		// lingering over the canvas.
		if (this.armed !== EYEDROPPER) this.probe.clear();
		this.move.sync();
		if (this.view.ready) getEditorRenderer().setTransformHandlesVisible(this.armed === 'move-pixels');
		this.refreshRing();
		// Switching away from the text tool commits the open draft (Paint.NET).
		if (tool !== 'text' && this.text.draft) void this.text.commit();
		// The other drafts are dropped (Paint.NET paints nothing until release).
		if (tool !== 'shape' && this.shape.draft) this.shape.cancel();
		if (tool !== 'line' && this.line.draft) this.line.cancel();
		if (tool !== 'gradient' && this.gradient.draft) this.gradient.cancel();
		// An interrupted clone/recolor stroke is discarded on tool switch.
		if (tool !== 'clone-stamp' && this.clone.active) this.clone.cancel();
		if (tool !== 'recolor' && this.recolor.active) this.recolor.cancel();
		// Switching away from the move tool APPLIES the floating transform
		// (move / rotate / scale / distort), like Paint.NET finishing the move.
		// Throwing it away here lost every rotation the moment the user picked
		// the select tool again. Undo is the way to throw it away.
		if (this.move.floating && this.armed !== 'move-pixels') this.move.drop();
		// Switching away from the move-selection tool cancels an in-progress drag.
		if (this.move.selectionEngine?.dragging && this.armed !== 'move-selection') this.move.selectionEngine.cancel();
		// Leaving the polygon tool mid-edit cancels the in-progress polygon.
		if (tool !== 'select-poly' && this.polygon.building) this.polygon.cancel();
	}

	/** Recomputes the ring radius from the active dab size and the current zoom
	 * (zooming changes the on-screen size of the brush preview). */
	refreshRing(): void {
		const doc = documentRegistry.active;
		const tool = get(activeToolId);
		const size = tool === 'clone-stamp' ? get(cloneSize) : tool === 'recolor' ? get(recolorSize) : get(brushSize);
		this.ringR = this.dabArmed && doc ? (size / 2) * doc.view.zoom : 0;
	}

	/** Moves the brush preview to the pointer position. */
	movePointer(sp: Point): void {
		this.pointerX = sp.x;
		this.pointerY = sp.y;
		this.refreshRing();
	}

	/** Zooms / pans the active document. */
	setView(view: ViewState): void {
		const doc = documentRegistry.active;
		if (!doc) return;
		doc.view = view;
		getEditorRenderer().refreshActiveView();
		this.view.updateStatus(doc);
	}

	/** The view moved (wheel, fingers, a command, the window's size …): all that
	 * is drawn over the canvas follows. */
	viewChanged(): void {
		const doc = documentRegistry.active;
		if (doc) this.view.shown = { ...doc.view };
		this.move.sync();
		this.refreshRing();
	}

	startPan(e: PointerEvent): void {
		const doc = documentRegistry.active;
		if (!doc) return;
		this.panning = true;
		this.pan = { pointerId: e.pointerId, x: e.clientX, y: e.clientY, panX: doc.view.panX, panY: doc.view.panY };
		this.view.capturePointer(e);
	}

	/** Ends panning with this pointer; returns whether it did. */
	endPan(e: PointerEvent): boolean {
		if (!this.panning || e.pointerId !== this.pan.pointerId) return false;
		this.panning = false;
		this.pan.pointerId = -1;
		return true;
	}

	pointerMove(e: PointerEvent): void {
		const sp = this.view.screenPoint(e);
		const doc = documentRegistry.active;
		if (this.view.ready && doc) {
			const img = this.view.imageFromScreen(sp);
			if (this.polygon.building && this.armed === 'select-poly' && !this.panning) this.polygon.moveTo(e, img);
			if (this.panning && e.pointerId === this.pan.pointerId) {
				doc.view.panX = this.pan.panX + (e.clientX - this.pan.x);
				doc.view.panY = this.pan.panY + (e.clientY - this.pan.y);
				getEditorRenderer().refreshActiveView();
				return;
			}
			this.shape.moveTo(e, img);
			this.line.moveTo(e, img);
			this.gradient.moveTo(e, img);
			const toImage = (p: { clientX: number; clientY: number }) => this.view.imageFromScreen(this.view.screenPoint(p));
			this.clone.moveTo(e, img, toImage);
			this.recolor.moveTo(e, img, toImage);
			this.brush.moveTo(e, img, toImage);
			this.move.moveTo(e, img);
			this.selection.moveTo(e, img);
		}
		this.movePointer(sp);
		// After movePointer, so the HUD samples the pixel under the fresh
		// pointer position.
		if (this.armed === EYEDROPPER) this.probe.update();
		this.view.showPointer(sp);
	}

	pointerLeave(): void {
		this.pointerInside = false;
		this.zoomRightHeld = false;
		this.polygon.pointer = null;
		this.probe.clear();
		// Drop the stale pointer position, otherwise the "mouse" read-out
		// keeps claiming the pointer sits on the last pixel it touched.
		// Skipped mid-drag: pointer capture keeps feeding moves after the
		// pointer has left the host, and blanking it there would flicker.
		if (!this.selection.active && !this.move.dragging && !this.panning) {
			statusBar.update((s) => ({ ...s, cursorX: null, cursorY: null }));
		}
	}

	/** Shift constrains a shape or selection being dragged to a square. */
	setSquare(square: boolean): void {
		this.shape.setSquare(square);
		this.selection.setSquare(square);
	}

	/** OS pointer over the canvas: crosshair (the system "plus" cursor) while a
	 * paint tool OR a selection tool is armed and NOT painting; fully hidden
	 * while painting (only the preview ring + painted stroke are visible, like
	 * Paint.NET). The brush preview ring itself only ever shows for paint tools. */
	private cursorCss(): string {
		const tool = this.armed;
		if (this.panning) return 'cursor: grabbing;';
		if (!this.pointerInside && !this.brush.active && !this.move.dragging) return '';
		if (tool === 'pan' || (this.spaceHeld && tool)) return this.pointerInside ? 'cursor: grab;' : '';
		if (tool === 'zoom') return this.zoomRightHeld ? 'cursor: zoom-out;' : 'cursor: zoom-in;';
		if (this.brush.active && tool !== 'pencil') return 'cursor: none;';
		if (this.move.dragging) return 'cursor: move;';
		if (!this.pointerInside) return '';
		if (this.clone.active || this.recolor.active) return 'cursor: none;';
		if (tool === EYEDROPPER) return EYEDROPPER_CURSOR;
		if (tool === 'text') return 'cursor: text;';
		if (tool === 'move-pixels' || tool === 'move-selection') {
			return this.move.cursor(this.view.imageFromScreen({ x: this.pointerX, y: this.pointerY }));
		}
		if (this.dabArmed || (tool && (SELECT_TOOLS.has(tool) || CROSSHAIR_TOOLS.has(tool)))) return 'cursor: crosshair;';
		return '';
	}
}
