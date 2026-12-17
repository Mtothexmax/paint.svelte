<script lang="ts">
	// Canvas overlay, Paint.NET-style brush preview: an outline circle of the
	// brush size (scaled with the current zoom) follows the pointer. While it is
	// shown the OS pointer is hidden — also while painting, exactly like
	// Paint.NET. Plus the source marker of the clone stamp / healing brush.
	import { documentRegistry } from '../../core/document/registry';
	import { imageToScreen } from '../../render/Viewport';
	import { cloneMode, cloneSource, cloneStrokeOffset } from '../../state/clone';
	import { eraserMode } from '../../state/eraser';
	import { pluginHandles } from '../../state/pluginHandles';
	import type { CanvasTools } from './canvasTools.svelte';

	let { tools }: { tools: CanvasTools } = $props();

	const showRing = $derived(
		!$pluginHandles &&
			tools.dabArmed &&
			tools.armed !== 'pencil' &&
			!tools.panning &&
			(tools.pointerInside || tools.brush.active || tools.clone.active || tools.recolor.active)
	);

	// Clone / healing source marker: a ring + crosshair where the pixels are
	// copied from — at the Alt+click anchor between strokes, travelling with
	// the brush (at the stroke's offset) while painting.
	const sourceMarker = $derived.by(() => {
		if (tools.armed !== 'clone-stamp' || $cloneMode === 'spot' || tools.panning) return null;
		const src = $cloneSource;
		const doc = documentRegistry.active;
		if (!src || !doc || src.docId !== doc.id) return null;
		if (!tools.pointerInside && !tools.clone.active) return null;
		void tools.ringR; // re-evaluate on zoom (refreshRing)
		const off = $cloneStrokeOffset;
		if (tools.clone.active && off) {
			return { x: tools.pointerX - off.x * doc.view.zoom, y: tools.pointerY - off.y * doc.view.zoom, r: Math.max(tools.ringR, 6) };
		}
		const p = imageToScreen(doc.view, src.x, src.y);
		return { x: p.x, y: p.y, r: Math.max(tools.ringR, 6) };
	});
</script>

{#if showRing}
	<div
		class="brush-preview-ring pointer-events-none absolute z-10"
		style="left:{tools.pointerX - tools.ringR}px; top:{tools.pointerY - tools.ringR}px; width:{tools.ringR * 2}px; height:{tools.ringR * 2}px;"
	></div>
	{#if tools.armed === 'eraser' && $eraserMode === 'smart'}
		<!-- Smart eraser: the centre is where the colour to remove is sampled
		     (what is surely background), so it is marked with a plus — also
		     while erasing. -->
		<svg
			class="pointer-events-none absolute z-10"
			style="left:{tools.pointerX - 7}px; top:{tools.pointerY - 7}px;"
			width="14"
			height="14"
			viewBox="0 0 14 14"
			aria-hidden="true"
		>
			<path d="M7 1v12M1 7h12" stroke="#000" stroke-opacity="0.7" stroke-width="3" stroke-linecap="square" />
			<path d="M7 1.5v11M1.5 7h11" stroke="#fff" stroke-width="1" />
		</svg>
	{/if}
{/if}
{#if sourceMarker}
	<div
		class="clone-source-ring pointer-events-none absolute z-10"
		style="left:{sourceMarker.x - sourceMarker.r}px; top:{sourceMarker.y - sourceMarker.r}px; width:{sourceMarker.r * 2}px; height:{sourceMarker.r * 2}px;"
	></div>
{/if}
