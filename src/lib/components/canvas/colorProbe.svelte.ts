// Layer: components/canvas. Live readout of the Color Picker (ColorProbeHud).
// `sampleCompositeColorAt` is a GPU readback, so it is only run when the
// hovered IMAGE pixel actually changed, and at most every PROBE_MS. Moving
// within one pixel (or at high pointer rates) reuses the last sample.
import { get } from 'svelte/store';
import type { RGBA } from '../../core/color';
import { documentRegistry } from '../../core/document/registry';
import { getEditorRenderer } from '../../render/EditorRenderer';
import { sampleCompositeColorAt, sampleLayerColorAt } from '../../render/eyedropper';
import { eyedropperSampleMode } from '../../state/eyedropper';
import type { CanvasTools } from './canvasTools.svelte';
import { EYEDROPPER } from './tools';

const PROBE_MS = 40;

export class ColorProbe {
	color = $state<RGBA | null>(null);
	private at = { x: Number.NaN, y: Number.NaN };
	private time = 0;
	private timer: ReturnType<typeof setTimeout> | null = null;
	private readonly tools: CanvasTools;

	constructor(tools: CanvasTools) {
		this.tools = tools;
	}

	/** Samples the composited colour under the pointer for the HUD. */
	update(): void {
		const { tools } = this;
		const doc = documentRegistry.active;
		if (tools.armed !== EYEDROPPER || !doc || !tools.view.ready || !tools.pointerInside || tools.panning) return;
		const img = tools.view.imageFromScreen({ x: tools.pointerX, y: tools.pointerY });
		const px = Math.floor(img.x);
		const py = Math.floor(img.y);
		if (px === this.at.x && py === this.at.y) return;
		const wait = PROBE_MS - (performance.now() - this.time);
		if (wait > 0) {
			// Inside the readback budget. Retry when it expires, otherwise a
			// pointer that comes to rest on a new pixel would keep showing the
			// previous pixel's colour (no further move event would arrive).
			if (!this.timer) {
				this.timer = setTimeout(() => {
					this.timer = null;
					this.update();
				}, wait);
			}
			return;
		}
		this.at = { x: px, y: py };
		this.time = performance.now();
		this.color =
			get(eyedropperSampleMode) === 'layer' && doc.activeLayer
				? sampleLayerColorAt(getEditorRenderer(), doc, doc.activeLayer, img.x, img.y)
				: sampleCompositeColorAt(getEditorRenderer(), doc, img.x, img.y);
	}

	clear(): void {
		if (this.timer) {
			clearTimeout(this.timer);
			this.timer = null;
		}
		this.color = null;
		this.at = { x: Number.NaN, y: Number.NaN };
	}
}
