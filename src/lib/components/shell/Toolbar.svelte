<script lang="ts">
	// Layer: components. Vertical colourful tool buttons (visual active-state only).
	// The order is that of the Paint.NET toolbar (state/tools.ts); the 2-column
	// grid fills in row by row.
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

	import { activeToolId } from '../../state/ui';
	import { pickTool, TOOLS, type ToolId } from '../../state/tools';
	import { keymapVersion, withKeys } from '../../services/keymap';
	import ToolbarColorPicker from './ToolbarColorPicker.svelte';

	const ICONS: Record<ToolId, string> = {
		'select-rect': selectRectIcon,
		'move-pixels': movePixelsIcon,
		lasso: lassoIcon,
		'move-selection': moveSelectionIcon,
		'select-ellipse': selectEllipseIcon,
		zoom: zoomIcon,
		wand: wandIcon,
		pan: panIcon,
		bucket: bucketIcon,
		gradient: gradientIcon,
		brush: brushIcon,
		eraser: eraserIcon,
		pencil: pencilIcon,
		eyedropper: eyedropperIcon,
		'clone-stamp': cloneStampIcon,
		recolor: recolorIcon,
		text: textIcon,
		line: lineIcon,
		shape: shapeIcon
	};

	interface Props {
		/** Phone layout: two rows (mobile.css), no colour picker. */
		row?: boolean;
	}
	let { row = false }: Props = $props();

</script>

<div class="toolbar-flex select-none" class:toolbar-row={row}>
	<div
		class={row ? 'toolbar-row-list' : 'grid w-full flex-none content-start'}
		style={row ? '' : 'grid-template-columns:repeat(2, 40px); justify-content:center; gap:4px; padding:4px;'}
	>
		{#each TOOLS as tool (tool.id)}
			<!-- Shapes spans both columns; on the phone it is one narrow column. -->
			{@const wide = tool.id === 'shape'}
			<button
				type="button"
				tabindex="-1"
				class="tool-btn"
				class:active={$activeToolId === tool.id || (tool.id === 'lasso' && $activeToolId === 'select-poly')}
				class:wide
				title={withKeys(tool.label, `tools.${tool.id}`, $keymapVersion)}
				aria-label={tool.label}
				onmousedown={(event) => event.preventDefault()}
				onfocus={(event) => event.currentTarget.blur()}
				onclick={() => {
					pickTool(tool.id);
					(document.activeElement as HTMLElement | null)?.blur();
				}}
			>
				<img src={row && wide ? shapeSquareIcon : ICONS[tool.id]} alt="" class={wide ? 'h-6 w-12' : 'h-6 w-6'} draggable="false" />
			</button>
		{/each}
	</div>
	{#if !row}<ToolbarColorPicker />{/if}
</div>

