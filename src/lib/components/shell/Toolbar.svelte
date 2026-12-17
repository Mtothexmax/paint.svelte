<script lang="ts">
	// Layer: components. Vertical colourful tool buttons (visual active-state only).
	// The order/columns match the Paint.NET left toolbar: the left column lists
	// the shape/selection/paint tools and the right column lists the move/utility
	// tools. Missing Paint.NET tools (Zoom, Pan, Clone Stamp, Recolor, Line/Curve)
	// are present as placeholders so the visual layout stays in sync; they switch
	// the active tool but no behaviour is wired up yet.
	// Redrawn after the paint.js icon pack (see assets/tools/LICENSE.txt).
	import selectRectIcon from '../../assets/tools/select-rect.svg';
	import movePixelsIcon from '../../assets/tools/move-pixels.svg';
	import lassoIcon from '../../assets/tools/lasso.svg';
	import moveSelectionIcon from '../../assets/tools/move-selection.svg';
	import selectEllipseIcon from '../../assets/tools/select-ellipse.svg';
	import zoomIcon from '../../assets/tools/zoom.svg';
	import wandIcon from '../../assets/tools/wand.svg';
	import panIcon from '../../assets/tools/pan.svg';
	import bucketIcon from '../../assets/tools/bucket.svg';
	import gradientIcon from '../../assets/tools/gradient.svg';
	import brushIcon from '../../assets/tools/brush.svg';
	import eraserIcon from '../../assets/tools/eraser.svg';
	import pencilIcon from '../../assets/tools/pencil.svg';
	import eyedropperIcon from '../../assets/tools/eyedropper.svg';
	import cloneStampIcon from '../../assets/tools/clone-stamp.svg';
	import recolorIcon from '../../assets/tools/recolor.svg';
	import textIcon from '../../assets/tools/text.svg';
	import lineIcon from '../../assets/tools/line.svg';
	import shapeIcon from '../../assets/tools/shape.svg';
	import shapeSquareIcon from '../../assets/tools/shape-square.svg';

	import { get } from 'svelte/store';
	import { activeToolId, lassoVariant, showNotice } from '../../state/ui';
	import ToolbarColorPicker from './ToolbarColorPicker.svelte';

	interface ToolConfig {
		id: string;
		label: string;
		src?: string;
		/** Icon for the phone layout, where the wide button is one narrow column. */
		rowSrc?: string;
		glyph?: string;
		/** When true the tool is not implemented yet — clicking it just shows a notice. */
		placeholder?: boolean;
		/** When true the button spans both toolbar columns. */
		wide?: boolean;
	}

	// Order matches the Paint.NET toolbar (left column then right column, row by row).
	// The 2-column CSS grid fills in this order so the layout falls out automatically.
	const tools: ToolConfig[] = [
		// Row 1
		{ id: 'select-rect', label: 'Rectangle Select', src: selectRectIcon },
		{ id: 'move-pixels', label: 'Move Selected Pixels', src: movePixelsIcon },
		// Row 2
		{ id: 'lasso', label: 'Lasso Select', src: lassoIcon },
		{ id: 'move-selection', label: 'Move Selection', src: moveSelectionIcon },
		// Row 3
		{ id: 'select-ellipse', label: 'Ellipse Select', src: selectEllipseIcon },
		{ id: 'zoom', label: 'Zoom', src: zoomIcon },
		// Row 4
		{ id: 'wand', label: 'Magic Wand', src: wandIcon },
		{ id: 'pan', label: 'Pan', src: panIcon },
		// Row 5
		{ id: 'bucket', label: 'Paint Bucket', src: bucketIcon },
		{ id: 'gradient', label: 'Gradient', src: gradientIcon },
		// Row 6
		{ id: 'brush', label: 'Paintbrush', src: brushIcon },
		{ id: 'eraser', label: 'Eraser', src: eraserIcon },
		// Row 7
		{ id: 'pencil', label: 'Pencil', src: pencilIcon },
		{ id: 'eyedropper', label: 'Color Picker', src: eyedropperIcon },
		// Row 8
		{ id: 'clone-stamp', label: 'Clone Stamp', src: cloneStampIcon },
		{ id: 'recolor', label: 'Recolor', src: recolorIcon },
		// Row 9
		{ id: 'text', label: 'Text', src: textIcon },
		{ id: 'line', label: 'Line / Curve', src: lineIcon, placeholder: true },
		// Row 10 (Shapes spans both columns, like Paint.NET).
		{ id: 'shape', label: 'Shapes', src: shapeIcon, rowSrc: shapeSquareIcon, wide: true }
	];

	interface Props {
		/** Phone layout: two rows (mobile.css), no colour picker. */
		row?: boolean;
	}
	let { row = false }: Props = $props();

	function pickTool(id: string, label: string, placeholder?: boolean): void {
		if (placeholder) {
			showNotice(`${label} is not implemented yet.`, 'info');
		}
		// The Lasso button opens the lasso variant used last (freehand / polygon).
		activeToolId.set(id === 'lasso' ? get(lassoVariant) : id);
	}
</script>

<div class="toolbar-flex select-none" class:toolbar-row={row}>
	<div
		class={row ? 'toolbar-row-list' : 'grid w-full flex-none content-start'}
		style={row ? '' : 'grid-template-columns:repeat(2, 40px); justify-content:center; gap:4px; padding:4px;'}
	>
		{#each tools as tool (tool.id)}
			<button
				type="button"
				tabindex="-1"
				class="tool-btn"
				class:active={$activeToolId === tool.id || (tool.id === 'lasso' && $activeToolId === 'select-poly')}
				class:placeholder={tool.placeholder}
				class:wide={tool.wide}
				title={tool.placeholder ? `${tool.label} (placeholder)` : tool.label}
				aria-label={tool.label}
				onmousedown={(event) => event.preventDefault()}
				onfocus={(event) => event.currentTarget.blur()}
				onclick={() => {
					console.log('[toolbar] click →', tool.id, '(was', $activeToolId + ')');
					pickTool(tool.id, tool.label, tool.placeholder);
					(document.activeElement as HTMLElement | null)?.blur();
				}}
			>
				{#if tool.src}
					<img src={row && tool.rowSrc ? tool.rowSrc : tool.src} alt={tool.label} class={tool.wide ? 'h-6 w-12' : 'h-6 w-6'} draggable="false" />
				{:else}
					<span class="tool-glyph">{tool.glyph}</span>
				{/if}
			</button>
		{/each}
	</div>
	{#if !row}<ToolbarColorPicker />{/if}
</div>

<style>
	/* Placeholder tools (not yet implemented) are rendered with reduced opacity
	   so the user can tell at a glance which buttons are live. */
	:global(.tool-btn.placeholder) {
		opacity: 0.55;
	}
	:global(.tool-btn.placeholder:hover) {
		opacity: 0.85;
	}
</style>
