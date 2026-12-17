<script lang="ts">
	// Layer: components. Tool Options strip — shows settings for the active tool.
	// Brush tools: Paint.NET-style sliders + anti-alias toggle. Selection tools:
	// a Replace/Add/Subtract mode switch; the lasso family additionally exposes a
	// Freehand/Polygon mode switch and a Finish action while drawing a polygon.
	import {
		activeToolId,
		brushSize,
		brushOpacity,
		brushHardness,
		brushSpacing,
		brushMode,
		brushWarpStrength,
		brushWarpMode,
		WARP_MODES,
		foregroundColor,
		backgroundColor,
		antiAliasMode,
		moveToolMode,
		selectionMode,
		selectionRatio,
		selectionFixedRatio,
		selectionFixedSize
	} from '../../state/ui';
	import { rgbaToCss } from '../../core/color';
	import {
		textFontFamily,
		textFontSize,
		textBold,
		textItalic,
		textUnderline,
		textStrike,
		textAlign,
		setTextFontSize,
		requestTextCommit,
		requestTextCancel,
		type TextAlign
	} from '../../state/text';
	import { fontsVersion, syntheticBoldStroke } from '../../render/syntheticBold';
	import { get } from 'svelte/store';
	import { MOVE_TOOL_MODES, MOVE_TOOL_MODE_LABELS, type MoveToolMode } from '../../core/toolMode';
	import { requestPolygonFinish } from '../../state/polygon';
	import {
		moveTransformFloating
	} from '../../state/moveTransform';
	// Tool sliders: regular FilterSlider on desktop, compact chip + popover on phones.
	import FilterSlider from '../common/ToolSlider.svelte';
	import ExposureMenu from './ExposureMenu.svelte';
	import ToolMenuButton from './ToolMenuButton.svelte';
	const WARP_LABELS = { push: 'Distort', blur: 'Blur', bulge: 'Bulge', pinch: 'Shrink' } as const;
	const WARP_HINTS = {
		push: 'Pushes the pixels along the stroke.',
		blur: 'Softens what the brush passes over (keeps working while held).',
		bulge: 'Magnifies from the brush centre outwards (keeps working while held).',
		pinch: 'Pulls the pixels towards the brush centre (keeps working while held).'
	} as const;
	import BrushModeIcon from '@material-symbols/svg-400/rounded/brush.svg';
	import ExposureModeIcon from '@material-symbols/svg-400/rounded/exposure.svg';
	import WarpModeIcon from '@material-symbols/svg-400/rounded/gesture.svg';
	import CloneModeIcon from '@material-symbols/svg-400/rounded/content_copy.svg';
	import HealModeIcon from '@material-symbols/svg-400/rounded/healing.svg';
	import SpotHealModeIcon from '@material-symbols/svg-400/rounded/healing-fill.svg';
	import SegButton from '../common/SegButton.svelte';
	import IconSplitButton from '../common/IconSplitButton.svelte';
	import { OPTION_ICONS } from '../common/optionIcons';
	import FontDropdown from '../common/FontDropdown.svelte';
	import { portal } from '../common/portal';
	import AlignLeftIcon from '../../assets/FormatAlignLeft.svg';
	import AlignCenterIcon from '../../assets/FormatAlignCenter.svg';
	import AlignRightIcon from '../../assets/FormatAlignRight.svg';
	import ShapeRectangleIcon from '@material-symbols/svg-400/rounded/rectangle.svg';
	import ShapeRoundedRectIcon from '@material-symbols/svg-400/rounded/crop_square.svg';
	import ShapeEllipseIcon from '@material-symbols/svg-400/rounded/circle.svg';
	import ShapeTriangleIcon from '@material-symbols/svg-400/rounded/change_history.svg';
	import ShapeDiamondIcon from '@material-symbols/svg-400/rounded/stat_0.svg';
	import ShapePentagonIcon from '@material-symbols/svg-400/rounded/pentagon.svg';
	import ShapeHexagonIcon from '@material-symbols/svg-400/rounded/hexagon.svg';
	import ShapeStarIcon from '@material-symbols/svg-400/rounded/star.svg';
	import GradientLinearIcon from '../../assets/GradientLinear.svg';
	import GradientRadialIcon from '../../assets/GradientRadial.svg';
	import GradientDiamondIcon from '../../assets/GradientDiamond.svg';
	import GradientConicalIcon from '../../assets/GradientConical.svg';
	import { fillTolerance, fillFloodMode, wandAlgorithm } from '../../state/fill';
	import {
		SHAPE_KINDS,
		shapeKind,
		shapeWidth,
		shapeLineStyle,
		shapeDrawStyle,
		type ShapeKind
	} from '../../state/shapes';
	import {
		lineWidth,
		lineStyle as curveLineStyle,
		lineArrowStart,
		lineArrowEnd,
		requestLineCommit,
		requestLineCancel
	} from '../../state/lines';
	import {
		gradientMode,
		gradientRepeat,
		requestGradientCommit,
		requestGradientCancel
	} from '../../state/gradients';
	import { cloneSize, cloneOpacity, cloneHardness, cloneMode } from '../../state/clone';
	import { recolorSize, recolorOpacity, recolorHardness, recolorTolerance } from '../../state/recolor';
	import { eraserMode, eraserTolerance } from '../../state/eraser';
	import { eyedropperCopyHex, eyedropperIncludeAlpha, eyedropperSampleMode } from '../../state/eyedropper';
	import { commands } from '../../services/commandRegistry';
	import { selectionActive, activeLayerIsText } from '../../state/documents';
	import { convertTextToRaster } from '../../services/textService';
	import { documentRegistry } from '../../core/document/registry';

	/** Rasterizes the active text layer in place (used by the hint button). */
	function rasterizeTextLayer(): void {
		const doc = documentRegistry.active;
		if (!doc) return;
		const layer = doc.layers.find((l) => l.id === doc.activeLayerId);
		if (layer?.kind === 'text') convertTextToRaster(layer.id);
	}

	/** Material Symbols (rounded) per shape kind — black glyphs are lightened
	 * via CSS (.shape-kind-ic) for the dark strip. */
	const SHAPE_ICONS: Record<ShapeKind, string> = {
		rectangle: ShapeRectangleIcon,
		'rounded-rect': ShapeRoundedRectIcon,
		ellipse: ShapeEllipseIcon,
		triangle: ShapeTriangleIcon,
		diamond: ShapeDiamondIcon,
		pentagon: ShapePentagonIcon,
		hexagon: ShapeHexagonIcon,
		star: ShapeStarIcon
	};

	const paintTools = new Set(['brush', 'pencil', 'eraser']);
	const isPaint = $derived(paintTools.has($activeToolId));
	const isPencil = $derived($activeToolId === 'pencil');

	const selectionTools = new Set(['select-rect', 'select-ellipse', 'lasso', 'select-poly']);
	const isSelection = $derived(selectionTools.has($activeToolId));

	// Lasso family: Freehand lasso ('lasso') or Polygon lasso ('select-poly').
	const lassoTools = new Set(['lasso', 'select-poly']);
	const isLasso = $derived(lassoTools.has($activeToolId));

	const isText = $derived($activeToolId === 'text');

	const isFill = $derived($activeToolId === 'bucket');

	const isWand = $derived($activeToolId === 'wand');

	const isShape = $derived($activeToolId === 'shape');

	const isLine = $derived($activeToolId === 'line');

	const isGradient = $derived($activeToolId === 'gradient');

	const isClone = $derived($activeToolId === 'clone-stamp');

	const isRecolor = $derived($activeToolId === 'recolor');

	const isEyedropper = $derived($activeToolId === 'eyedropper');

	const isMovePixels = $derived($activeToolId === 'move-pixels');
	const isMoveSelection = $derived($activeToolId === 'move-selection');

// Move-Pixels sub-modes (todo3): Move / Rotate / Distort. Rotate is the old
// "Transform" option renamed and now uses the Blender-style 3D axis gizmo;
// Distort is the 4-dragger corner-pin warp.
	const MOVE_MODE_ICONS: Record<MoveToolMode, string> = {
		move: '⤢',
		rotate: '⟳',
		distort: '◩',
		warp: '⌗'
	};
	const MOVE_MODE_TITLES: Record<MoveToolMode, string> = {
		move: 'Move the selection',
		rotate: 'Rotate in 3D — drag the red / green / blue axis rings',
		distort: 'Distort — drag the four corners; the image stretches to match',
		warp: 'Warp — drag any of the 16 grid points to bend the image (like Free Transform ▸ Warp)'
	};

	const LINE_STYLE_OPTIONS = [
		{
			id: 'solid',
			icon: OPTION_ICONS.solid,
			label: 'Solid',
			description: 'Continuous line'
		},
		{
			id: 'dashed',
			icon: OPTION_ICONS.dashed,
			label: 'Dashed',
			description: 'Dashed line'
		},
		{
			id: 'dotted',
			icon: OPTION_ICONS.dotted,
			label: 'Dotted',
			description: 'Dotted line'
		}
	];

	const ARROW_START_OPTIONS = [
		{
			id: 'off',
			icon: OPTION_ICONS.startPlain,
			label: 'No Start Arrow',
			description: 'Plain start point'
		},
		{
			id: 'on',
			icon: OPTION_ICONS.startArrow,
			label: 'Start Arrow',
			description: 'Arrow head at the start point'
		}
	];

	const ARROW_END_OPTIONS = [
		{
			id: 'off',
			icon: OPTION_ICONS.endPlain,
			label: 'No End Arrow',
			description: 'Plain end point'
		},
		{
			id: 'on',
			icon: OPTION_ICONS.endArrow,
			label: 'End Arrow',
			description: 'Arrow head at the end point'
		}
	];

	let lineStyle = $state<string>('solid');
	$effect(() => {
		lineStyle = get(shapeLineStyle);
	});
	$effect(() => {
		shapeLineStyle.set(lineStyle as 'solid' | 'dashed' | 'dotted');
	});

	let curveStyle = $state<string>('solid');
	$effect(() => {
		curveStyle = get(curveLineStyle);
	});
	$effect(() => {
		curveLineStyle.set(curveStyle as 'solid' | 'dashed' | 'dotted');
	});

	let startArrowState = $state<string>('off');
	$effect(() => {
		startArrowState = get(lineArrowStart) ? 'on' : 'off';
	});
	$effect(() => {
		lineArrowStart.set(startArrowState === 'on');
	});

	let endArrowState = $state<string>('off');
	$effect(() => {
		endArrowState = get(lineArrowEnd) ? 'on' : 'off';
	});
	$effect(() => {
		lineArrowEnd.set(endArrowState === 'on');
	});

	function setAlign(a: TextAlign): void {
		textAlign.set(a);
	}

	const AA_OPTIONS = [
		{
			id: 'pixel',
			icon: OPTION_ICONS.pixel,
			label: 'Pixel-Perfect',
			description: 'Hard pixel edges — no anti-aliasing when painting'
		},
		{
			id: 'smooth',
			icon: OPTION_ICONS.smooth,
			label: 'Smooth',
			description: 'Soft anti-aliased edges (uses hardness)'
		}
	];

	const RATIO_OPTIONS = [
		{
			id: 'normal',
			icon: OPTION_ICONS.freeRatio,
			label: 'Free Ratio',
			description: 'Unconstrained rectangle size'
		},
		{
			id: 'fixedRatio',
			icon: OPTION_ICONS.fixedRatio,
			label: 'Fixed Ratio',
			description: 'Keep a fixed width-to-height ratio'
		},
		{
			id: 'fixedSize',
			icon: OPTION_ICONS.fixedSize,
			label: 'Fixed Size',
			description: 'Always select the same size'
		}
	];

	let aa = $state<string>('pixel');
	$effect(() => {
		aa = get(antiAliasMode);
	});
	$effect(() => {
		antiAliasMode.set(aa as 'pixel' | 'smooth');
	});

	let ratio = $state<string>('normal');
	$effect(() => {
		ratio = get(selectionRatio);
	});
	$effect(() => {
		selectionRatio.set(ratio as 'normal' | 'fixedRatio' | 'fixedSize');
	});

	// Eyedropper hex alpha: same IconSplitButton control language as the
	// rectangle ratio button above (icon click toggles, ▾ lists both states).
	const ALPHA_OPTIONS = [
		{
			id: 'exclude',
			icon: OPTION_ICONS.noAlpha,
			label: 'Hex without alpha',
			description: 'Sampled hex excludes alpha (#RRGGBB)'
		},
		{
			id: 'include',
			icon: OPTION_ICONS.alpha,
			label: 'Hex with alpha',
			description: 'Sampled hex includes alpha (#RRGGBBAA)'
		}
	];

	let alphaMode = $state<string>('exclude');
	$effect(() => {
		alphaMode = get(eyedropperIncludeAlpha) ? 'include' : 'exclude';
	});
	$effect(() => {
		eyedropperIncludeAlpha.set(alphaMode === 'include');
	});

	function setSizeField(
		store: 'ratio' | 'size',
		key: 'width' | 'height',
		raw: string
	): void {
		const n = Math.max(1, Math.round(parseFloat(raw) || 0));
		if (store === 'ratio') selectionFixedRatio.update((o) => ({ ...o, [key]: n }));
		else selectionFixedSize.update((o) => ({ ...o, [key]: n }));
	}

	/** Swap width and height (portrait ⇄ landscape) of the fixed ratio / fixed size. */
	function swapSizeFields(store: 'ratio' | 'size'): void {
		const target = store === 'ratio' ? selectionFixedRatio : selectionFixedSize;
		target.update((o) => ({ ...o, width: o.height, height: o.width }));
	}

	// Brush-circle preview popup while dragging a brush slider (Size / Opacity / Hardness).
	// Single fixed-position popup, docked next to the dragged slider but never over the
	// left toolbar: if the slider sits above the toolbar, the popup starts at its right edge.
	// Shared by the brush preview (dab circle) and the text-size preview ("Ag").
	let showBrushPreview = $state(false);
	let anchorTextSize: HTMLElement | undefined = $state();
	/** Where the preview opens: the reference rect (slider or phone bar) and the
	 * left toolbar's right edge, kept so the popup can re-place itself while
	 * it grows with the brush size. */
	let previewRef = $state<{ left: number; top: number; bottom: number; height: number; minLeft: number }>({
		left: 0,
		top: 0,
		bottom: 0,
		height: 0,
		minLeft: 8
	});
	let anchorSize: HTMLElement | undefined = $state();
	let anchorOpacity: HTMLElement | undefined = $state();
	let anchorHardness: HTMLElement | undefined = $state();
	let anchorCloneSize: HTMLElement | undefined = $state();
	let anchorCloneOpacity: HTMLElement | undefined = $state();
	let anchorCloneHardness: HTMLElement | undefined = $state();
	let anchorRecolorSize: HTMLElement | undefined = $state();
	let anchorRecolorOpacity: HTMLElement | undefined = $state();
	let anchorRecolorHardness: HTMLElement | undefined = $state();
	function openBrushPreview(anchor: HTMLElement | undefined): void {
		showBrushPreview = true;
		viewZoom = documentRegistry.active?.view.zoom ?? 1;
		if (!anchor) return;
		// Phone layout: the slider sits in a popover bar next to the chip (see
		// ToolSlider) — position the preview relative to that bar, on its far
		// side, so the finger-operated slider stays uncovered.
		const r = (document.querySelector('.ts-pop') ?? anchor).getBoundingClientRect();
		const tb = document.querySelector('.toolbar-flex')?.getBoundingClientRect();
		previewRef = { left: r.left, top: r.top, bottom: r.bottom, height: r.height, minLeft: (tb ? tb.right : 0) + 8 };
	}
	/** Active document zoom, read when the preview opens (the document view
	 * itself is not reactive). */
	let viewZoom = $state(1);
	/** Size / hardness / opacity of the dab the active tool paints with
	 * (brush, clone stamp or recolor) — what the preview shows. */
	const dab = $derived(
		isClone
			? { size: $cloneSize, hardness: $cloneHardness, opacity: $cloneOpacity }
			: isRecolor
				? { size: $recolorSize, hardness: $recolorHardness, opacity: $recolorOpacity }
				: { size: $brushSize, hardness: $brushHardness, opacity: $brushOpacity }
	);
	/** Preview circle diameter: the brush as it appears on the canvas at the
	 * current zoom, capped so the popup still fits the window. */
	const brushPreviewSize = $derived(
		Math.max(
			2,
			Math.min(
				Math.round(Math.min(window.innerWidth, window.innerHeight) * 0.8) - 48,
				Math.round(dab.size * viewZoom)
			)
		)
	);
	/** Popup edge length: fits the preview circle plus padding (min 152). */
	const previewPopSize = $derived(Math.max(152, brushPreviewSize + 32));
	function placePreview(W: number, H: number): { left: number; top: number } {
		const r = previewRef;
		let left = Math.max(r.left, r.minLeft);
		left = Math.max(8, Math.min(left, window.innerWidth - W - 8));
		// Open towards the free side: below a reference in the upper half of the
		// screen, above one in the lower half (phone bars sit at the bottom).
		const lowerHalf = r.top + r.height / 2 > window.innerHeight / 2;
		let top = lowerHalf ? r.top - H - 8 : r.bottom + 8;
		if (top + H > window.innerHeight - 8) top = r.top - H - 8;
		top = Math.max(8, top);
		return { left: Math.round(left), top: Math.round(top) };
	}
	const brushPreviewPos = $derived(placePreview(previewPopSize, previewPopSize));
	const textPreviewPos = $derived(placePreview(152, 170));
	function previewDrag(anchor: HTMLElement | undefined, dragging: boolean): void {
		if (dragging) openBrushPreview(anchor);
		else showBrushPreview = false;
	}
	/** Text-size preview: sample glyphs at the font size (capped to the popup). */
	const textPreviewPx = $derived(Math.max(8, Math.min(110, Math.round($textFontSize))));
	const textPreviewStroke = $derived.by(() => {
		void $fontsVersion;
		return syntheticBoldStroke($textFontFamily, textPreviewPx, $textBold, $textItalic);
	});
	const textPreviewStyle = $derived(
		[
			`font-family:${$textFontFamily}`,
			`font-size:${textPreviewPx}px`,
			`color:${rgbaToCss({ ...$foregroundColor, a: 255 })}`,
			$textBold ? `font-weight:bold;-webkit-text-stroke:${textPreviewStroke}px currentColor` : '',
			$textItalic ? 'font-style:italic' : '',
			[$textUnderline && 'underline', $textStrike && 'line-through'].filter(Boolean).length
				? `text-decoration:${[$textUnderline && 'underline', $textStrike && 'line-through'].filter(Boolean).join(' ')}`
				: ''
		]
			.filter(Boolean)
			.join(';')
	);
	/** Dab falloff mirrored from getDabAlpha (BrushEngine, read-only): solid core
	 * to h%, then smoothstep falloff to 0 at the dab edge. `circle
	 * closest-side` puts the 100% stop exactly on the visible rim — the default
	 * farthest-corner would cut the fade at ~71%, leaving a hard rim. */
	/** Colour the preview dab is drawn in: the eraser has none of its own, so
	 * it shows black (a white foreground made it invisible on the white popup). */
	const previewColor = $derived($activeToolId === 'eraser' ? { r: 0, g: 0, b: 0, a: 255 } : $foregroundColor);
	/** A very light dab gets a dark popup so it stays visible. */
	const previewOnDark = $derived(
		(0.2126 * previewColor.r + 0.7152 * previewColor.g + 0.0722 * previewColor.b) / 255 > 0.8
	);
	const brushPreviewBg = $derived.by(() => {
		const fg = previewColor;
		const css = (a: number) => rgbaToCss({ r: fg.r, g: fg.g, b: fg.b, a });
		const h = Math.max(0, Math.min(100, dab.hardness));
		const stops = [`${css(255)} 0%`, `${css(255)} ${h}%`];
		const falloff: Array<readonly [number, number]> = [
			[0.25, 215],
			[0.5, 128],
			[0.75, 40]
		];
		for (const [t, a] of falloff) stops.push(`${css(a)} ${(h + (100 - h) * t).toFixed(2)}%`);
		stops.push(`${css(0)} 100%`);
		return `radial-gradient(circle closest-side, ${stops.join(', ')})`;
	});
</script>

{#snippet dabPreview()}
	{#if showBrushPreview}
		<span
			use:portal
			class="brush-preview-pop"
			class:on-dark={previewOnDark}
			role="presentation"
			title="Brush preview"
			style="left:{brushPreviewPos.left}px; top:{brushPreviewPos.top}px; width:{previewPopSize}px; height:{previewPopSize}px;"
		>
			<span
				class="brush-preview-circle"
				style="width:{brushPreviewSize}px; height:{brushPreviewSize}px; background:{brushPreviewBg}; opacity:{dab.opacity / 100};"
			></span>
		</span>
	{/if}
{/snippet}

<style>
	.tb-icon-only {
		min-width: 30px;
		padding-left: 6px;
		padding-right: 6px;
		justify-content: center;
		font-size: 14px;
	}
	.rc-swap {
		display: inline-flex;
		align-items: center;
		gap: 5px;
	}
	.rc-chip {
		width: 14px;
		height: 14px;
		border-radius: 3px;
		border: 1px solid var(--border);
		flex: 0 0 auto;
	}
	.brush-preview-anchor {
		position: relative;
		display: inline-flex;
	}
	.brush-preview-pop {
		position: fixed;
		z-index: 100;
		width: 152px;
		box-sizing: border-box;
		padding: 12px;
		background: #fff;
		border: 1px solid var(--border);
		border-radius: 8px;
		box-shadow: 0 14px 40px rgba(0, 0, 0, 0.55);
		display: flex;
		align-items: center;
		justify-content: center;
		pointer-events: none;
	}
	.brush-preview-pop.on-dark {
		background: #2a2d31;
	}
	.brush-preview-circle {
		flex-shrink: 0;
		border-radius: 50%;
	}
	.text-preview-sample {
		line-height: 1;
		white-space: nowrap;
	}
</style>

	<div class="flex h-full w-full items-center gap-4 px-2 text-xs select-none" style="color:var(--text-dim);">
	{#if isPaint && $activeLayerIsText}
		<span class="hint">This is a text layer — rasterize it before painting on it.</span>
		<button
			class="tb-btn primary"
			title="Convert this text layer to a plain raster layer so paint tools can edit it"
			onclick={rasterizeTextLayer}
		>
			Render Layer to Raster Layer
		</button>
	{:else if isPaint && !isPencil}
		{#if $activeToolId === 'brush'}
			<div class="seg" role="group" aria-label="Brush mode" style="flex: 0 0 auto">
				<SegButton
					on={$brushMode === 'paint'}
					title="Brush: paints with the foreground colour (right button: background colour)"
					ariaLabel="Paint brush"
					onclick={() => brushMode.set('paint')}
					img={BrushModeIcon}
					imgClass="shape-kind-ic"
				/>
				<SegButton
					on={$brushMode === 'exposure'}
					title="Exposure: brightens (positive) or darkens (negative) what you paint over (right button: the opposite)"
					ariaLabel="Exposure brush"
					onclick={() => brushMode.set('exposure')}
					img={ExposureModeIcon}
					imgClass="shape-kind-ic"
				/>
				<SegButton
					on={$brushMode === 'warp'}
					title="Warp: pushes the pixels along the stroke"
					ariaLabel="Warp brush"
					onclick={() => brushMode.set('warp')}
					img={WarpModeIcon}
					imgClass="shape-kind-ic"
				/>
			</div>
			{#if $brushMode === 'exposure'}
				<ExposureMenu />
			{:else if $brushMode === 'warp'}
				<ToolMenuButton
					label={WARP_LABELS[$brushWarpMode]}
					labelChars={7}
					value="{$brushWarpStrength}%"
					valueChars={5}
					title="Warp settings: what the brush does and how strongly"
				>
					<div class="seg" role="group" aria-label="Warp mode">
						{#each WARP_MODES as m (m)}
							<SegButton on={$brushWarpMode === m} onclick={() => brushWarpMode.set(m)} label={WARP_LABELS[m]} title={WARP_HINTS[m]} />
						{/each}
					</div>
					<p class="tmb-hint">{WARP_HINTS[$brushWarpMode]}</p>
					<FilterSlider label="Strength" min={0} max={100} step={1} unit="%" default={50} bind:value={$brushWarpStrength} />
				</ToolMenuButton>
			{/if}
			<span class="tb-divider" aria-hidden="true"></span>
		{:else if $activeToolId === 'eraser'}
			<div class="seg" role="group" aria-label="Eraser mode" style="flex: 0 0 auto">
				<SegButton
					on={$eraserMode === 'normal'}
					title="Eraser: removes everything under the brush"
					onclick={() => eraserMode.set('normal')}
					icon="🧽"
					label="Normal"
				/>
				<SegButton
					on={$eraserMode === 'smart'}
					title="Smart Eraser: removes only the colour under the brush centre and keeps everything else; edges (hair, anti-aliasing) are decided with a Random Walker, so they come out soft. Run along an object's edge to remove its background."
					onclick={() => eraserMode.set('smart')}
					icon="✨"
					label="Smart"
				/>
			</div>
			{#if $eraserMode === 'smart'}
				<FilterSlider
					label="Tolerance"
					min={0}
					max={100}
					step={1}
					unit="%"
					default={35}
					bind:value={$eraserTolerance}
				/>
			{/if}
			<span class="tb-divider" aria-hidden="true"></span>
		{/if}
		<span class="brush-preview-anchor" bind:this={anchorSize}>
			<FilterSlider
				label="Size"
				min={1}
				max={300}
				step={1}
				bind:value={$brushSize}
				ondragchange={(d) => previewDrag(anchorSize, d)}
			/>
		</span>
		<span class="brush-preview-anchor" bind:this={anchorOpacity}>
			<FilterSlider
				label="Opacity"
				min={0}
				max={100}
				step={1}
				unit="%"
				bind:value={$brushOpacity}
				ondragchange={(d) => previewDrag(anchorOpacity, d)}
			/>
		</span>
		<span class="brush-preview-anchor" bind:this={anchorHardness}>
			<FilterSlider
				label="Hardness"
				min={0}
				max={100}
				step={1}
				unit="%"
				bind:value={$brushHardness}
				ondragchange={(d) => previewDrag(anchorHardness, d)}
			/>
		</span>
		{@render dabPreview()}
		<FilterSlider label="Spacing" min={1} max={300} step={1} unit="%" default={15} bind:value={$brushSpacing} />
		<span class="tb-divider" aria-hidden="true"></span>
		<span class="aa-label">Anti-alias:</span>
		<IconSplitButton options={AA_OPTIONS} bind:value={aa} title="Anti-aliased rendering" />
	{:else if isPencil}
		<span class="tooloptions-placeholder">Pencil — 1 px, hard-edged, foreground color only.</span>
	{:else if isSelection}
		<span class="aa-label">Mode:</span>
		<div class="seg">
			<SegButton
				on={$selectionMode === 'replace'}
				title="Replace the selection"
				onclick={() => selectionMode.set('replace')}
				icon="⛶"
				label="Replace"
			/>
			<SegButton
				on={$selectionMode === 'add'}
				title="Add to the selection"
				onclick={() => selectionMode.set('add')}
				icon="+"
				label="Add"
			/>
			<SegButton
				on={$selectionMode === 'subtract'}
				title="Subtract from the selection"
				onclick={() => selectionMode.set('subtract')}
				icon="−"
				label="Subtract"
			/>
		</div>
		<span class="tb-divider" aria-hidden="true"></span>
		{#if $activeToolId === 'select-rect'}
			<span class="aa-label">Ratio:</span>
			<IconSplitButton
				options={RATIO_OPTIONS}
				titleInButton
				bind:value={ratio}
				title="Rectangle aspect ratio"
			/>
			{#if ratio === 'fixedRatio'}
				<span class="aa-label">W:</span>
				<input
					class="fsl-num"
					type="number"
					min="1"
					step="1"
					value={$selectionFixedRatio.width}
					onchange={(e) => setSizeField('ratio', 'width', (e.currentTarget as HTMLInputElement).value)}
				/>
				<button
					class="tb-btn tb-icon-only"
					title="Swap width and height"
					aria-label="Swap width and height"
					onclick={() => swapSizeFields('ratio')}
				>
					⇄
				</button>
				<span class="aa-label">H:</span>
				<input
					class="fsl-num"
					type="number"
					min="1"
					step="1"
					value={$selectionFixedRatio.height}
					onchange={(e) => setSizeField('ratio', 'height', (e.currentTarget as HTMLInputElement).value)}
				/>
			{:else if ratio === 'fixedSize'}
				<span class="aa-label">W:</span>
				<input
					class="fsl-num"
					type="number"
					min="1"
					step="1"
					value={$selectionFixedSize.width}
					onchange={(e) => setSizeField('size', 'width', (e.currentTarget as HTMLInputElement).value)}
				/>
				<button
					class="tb-btn tb-icon-only"
					title="Swap width and height"
					aria-label="Swap width and height"
					onclick={() => swapSizeFields('size')}
				>
					⇄
				</button>
				<span class="aa-label">H:</span>
				<input
					class="fsl-num"
					type="number"
					min="1"
					step="1"
					value={$selectionFixedSize.height}
					onchange={(e) => setSizeField('size', 'height', (e.currentTarget as HTMLInputElement).value)}
				/>
			{/if}
		{/if}
		{#if $activeToolId === 'select-rect' || $activeToolId === 'select-ellipse'}
			<span class="hint" title="Hold Shift while dragging to constrain to square proportions">Shift: square</span>
		{/if}
		{#if isLasso}
			<span class="tb-divider" aria-hidden="true"></span>
			<span class="aa-label">Tool:</span>
			<div class="seg">
				<SegButton
					on={$activeToolId === 'lasso'}
					onclick={() => activeToolId.set('lasso')}
					label="Freehand"
				/>
				<SegButton
					on={$activeToolId === 'select-poly'}
					onclick={() => activeToolId.set('select-poly')}
					label="Polygon"
				/>
			</div>
			{#if $activeToolId === 'select-poly'}
				<button class="tb-btn" onclick={requestPolygonFinish} title="Finish the polygon selection">
					✓ Finish
				</button>
			{/if}
		{/if}
		{#if $selectionActive}
			<button
				class="tb-btn primary"
				title="Crop the image to the selection bounding box"
				onclick={() => commands.run('image.cropToSelection')}
			>
				✂ Crop to Selection
			</button>
			<!-- Icon only (the name is in the tooltip) to keep the strip short. -->
			<button
				class="tb-btn tb-icon-only"
				title="Update Selection — expand or shrink the selection by a number of pixels"
				aria-label="Update Selection"
				onclick={() => commands.run('edit.updateSelection')}
			>
				⬚
			</button>
			<button
				class="tb-btn tb-icon-only"
				title="Content-Aware Fill — fill the selection with structure and texture from its surroundings"
				aria-label="Content-Aware Fill"
				onclick={() => commands.run('effects.contentAwareFill')}
			>
				🩹
			</button>
		{/if}
	{:else if isText}
		<span class="aa-label">Font:</span>
		<FontDropdown bind:value={$textFontFamily} />
		<!-- Same slider (desktop) / tap tile + slider bar (phone) as the brush
		     size, with a live "Ag" preview while dragging. -->
		<span class="brush-preview-anchor" bind:this={anchorTextSize}>
			<FilterSlider
				label="Size"
				min={8}
				max={200}
				step={1}
				unit="px"
				bind:value={$textFontSize}
				onCommit={() => setTextFontSize($textFontSize)}
				ondragchange={(d) => previewDrag(anchorTextSize, d)}
			/>
		</span>
		{#if showBrushPreview}
			<span
				use:portal
				class="brush-preview-pop"
				role="presentation"
				title="Text size preview"
				style="left:{textPreviewPos.left}px; top:{textPreviewPos.top}px;"
			>
				<span class="text-preview-sample" style={textPreviewStyle}>Ag</span>
			</span>
		{/if}
		<span class="tb-divider" aria-hidden="true"></span>
		<div class="seg" role="group" aria-label="Weight and decorations">
			<SegButton
				on={$textBold}
				labelStyle="font-weight:bold;"
				title="Bold"
				onclick={() => textBold.update((v) => !v)}
				label="B"
			/>
			<SegButton
				on={$textItalic}
				labelStyle="font-style:italic;"
				title="Italic"
				onclick={() => textItalic.update((v) => !v)}
				label="I"
			/>
			<SegButton
				on={$textUnderline}
				labelStyle="text-decoration:underline;"
				title="Underline"
				onclick={() => textUnderline.update((v) => !v)}
				label="U"
			/>
			<SegButton
				on={$textStrike}
				labelStyle="text-decoration:line-through;"
				title="Strikethrough"
				onclick={() => textStrike.update((v) => !v)}
				label="S"
			/>
		</div>
		<span class="tb-divider" aria-hidden="true"></span>
		<div class="seg" role="group" aria-label="Text alignment">
			<SegButton
				on={$textAlign === 'left'}
				title="Align left"
				ariaLabel="Align left"
				onclick={() => setAlign('left')}
				img={AlignLeftIcon}
			/>
			<SegButton
				on={$textAlign === 'center'}
				title="Align center"
				ariaLabel="Align center"
				onclick={() => setAlign('center')}
				img={AlignCenterIcon}
			/>
			<SegButton
				on={$textAlign === 'right'}
				title="Align right"
				ariaLabel="Align right"
				onclick={() => setAlign('right')}
				img={AlignRightIcon}
			/>
		</div>
		<button class="tb-btn primary" onclick={requestTextCommit} title="Render the text into the layer"> ✓ Finish </button>
		<button class="tb-btn" onclick={requestTextCancel} title="Discard the text draft"> ✕ </button>
	{:else if isFill}
		<FilterSlider label="Tolerance" min={0} max={100} step={1} unit="%" bind:value={$fillTolerance} />
		<span class="tb-divider" aria-hidden="true"></span>
		<span class="aa-label">Flood Mode:</span>
		<div class="seg" role="group" aria-label="Flood mode">
			<SegButton
				on={$fillFloodMode === 'contiguous'}
				title="Fill the connected region around the click"
				onclick={() => fillFloodMode.set('contiguous')}
				icon="⛶"
				label="Contiguous"
			/>
			<SegButton
				on={$fillFloodMode === 'global'}
				title="Fill every matching pixel on the layer"
				onclick={() => fillFloodMode.set('global')}
				icon="🌐"
				label="Global"
			/>
		</div>
		<span class="hint" title="Changing tolerance or flood mode re-applies the last fill">
			Tolerance edits re-apply the last fill.
		</span>
	{:else if isWand}
		<span class="aa-label">Algorithm:</span>
		<div class="seg" role="group" aria-label="Magic wand algorithm">
			<SegButton
				on={$wandAlgorithm === 'classic'}
				title="Classic — every pixel close to the clicked colour (like the paint bucket)"
				onclick={() => wandAlgorithm.set('classic')}
				icon="🪄"
				label="Classic"
			/>
			<SegButton
				on={$wandAlgorithm === 'smart'}
				title="Smart — like Classic, but compares colours as the eye sees them (CIELAB, ΔE 2000) instead of in RGB"
				onclick={() => wandAlgorithm.set('smart')}
				icon="✨"
				label="Smart"
			/>
			<SegButton
				on={$wandAlgorithm === 'supersmart'}
				title="Super Smart — selects the clicked MATERIAL: groups the image into superpixels, learns the clicked colours (textures count as one), follows smooth gradients, decides with a random walker and gives soft, matted edges"
				onclick={() => wandAlgorithm.set('supersmart')}
				icon="🧠"
				label="Super"
			/>
		</div>
		<span class="tb-divider" aria-hidden="true"></span>
		<FilterSlider
			label="Tolerance"
			min={0}
			max={100}
			step={1}
			unit="%"
			bind:value={$fillTolerance}
		/>
		<span class="tb-divider" aria-hidden="true"></span>
		<span class="aa-label">Flood Mode:</span>
		<div class="seg" role="group" aria-label="Flood mode">
			<SegButton
				on={$fillFloodMode === 'contiguous'}
				title="Select the connected region around the click"
				onclick={() => fillFloodMode.set('contiguous')}
				icon="⛶"
				label="Contiguous"
			/>
			<SegButton
				on={$fillFloodMode === 'global'}
				title="Select every matching pixel on the layer"
				onclick={() => fillFloodMode.set('global')}
				icon="🌐"
				label="Global"
			/>
		</div>
		{#if $selectionActive}
			<button
				class="tb-btn primary"
				title="Crop the image to the selection bounding box"
				onclick={() => commands.run('image.cropToSelection')}
			>
				✂ Crop to Selection
			</button>
			<!-- Icon only (the name is in the tooltip) to keep the strip short. -->
			<button
				class="tb-btn tb-icon-only"
				title="Update Selection — expand or shrink the selection by a number of pixels"
				aria-label="Update Selection"
				onclick={() => commands.run('edit.updateSelection')}
			>
				⬚
			</button>
			<button
				class="tb-btn tb-icon-only"
				title="Content-Aware Fill — fill the selection with structure and texture from its surroundings"
				aria-label="Content-Aware Fill"
				onclick={() => commands.run('effects.contentAwareFill')}
			>
				🩹
			</button>
		{/if}
	{:else if isShape}
		<span class="aa-label">Shape:</span>
		<div class="seg" role="group" aria-label="Shape type">
			{#each SHAPE_KINDS as k (k.id)}
				<SegButton
					on={$shapeKind === k.id}
					title={k.label}
					ariaLabel={k.label}
					onclick={() => shapeKind.set(k.id)}
					img={SHAPE_ICONS[k.id]}
					imgClass="shape-kind-ic"
				/>
			{/each}
		</div>
		<span class="tb-divider" aria-hidden="true"></span>
		<FilterSlider label="Brush Width" min={1} max={50} step={1} bind:value={$shapeWidth} />
		<span class="aa-label">Line Style:</span>
		<IconSplitButton options={LINE_STYLE_OPTIONS} bind:value={lineStyle} title="Line style" />
		<div class="seg" role="group" aria-label="Draw style">
			<SegButton
				on={$shapeDrawStyle === 'outline'}
				title="Draw shape outline (foreground)"
				onclick={() => shapeDrawStyle.set('outline')}
				icon="☐"
				label="Outline"
			/>
			<SegButton
				on={$shapeDrawStyle === 'fill'}
				title="Draw filled shape (background)"
				onclick={() => shapeDrawStyle.set('fill')}
				icon="■"
				label="Filled"
			/>
			<SegButton
				on={$shapeDrawStyle === 'fill-outline'}
				title="Draw filled shape with outline"
				onclick={() => shapeDrawStyle.set('fill-outline')}
				icon="❚"
				label="Both"
			/>
		</div>
		<span class="hint" title="Hold Shift while dragging to constrain to square proportions">Shift: square</span>
	{:else if isLine}
		<FilterSlider label="Brush Width" min={1} max={50} step={1} bind:value={$lineWidth} />
		<IconSplitButton options={ARROW_START_OPTIONS} bind:value={startArrowState} title="Start arrow" />
		<IconSplitButton options={LINE_STYLE_OPTIONS} bind:value={curveStyle} title="Line style" />
		<IconSplitButton options={ARROW_END_OPTIONS} bind:value={endArrowState} title="End arrow" />
		<span class="tb-divider" aria-hidden="true"></span>
		<button class="tb-btn primary" onclick={requestLineCommit} title="Render the line into the layer"> ✓ Finish </button>
		<button class="tb-btn" onclick={requestLineCancel} title="Discard the line draft"> ✕ </button>
	{:else if isGradient}
		<span class="aa-label">Mode:</span>
		<div class="seg" role="group" aria-label="Gradient mode">
			<SegButton
				on={$gradientMode === 'linear'}
				title="Linear gradient"
				onclick={() => gradientMode.set('linear')}
				img={GradientLinearIcon}
			/>
			<SegButton
				on={$gradientMode === 'radial'}
				title="Radial gradient"
				onclick={() => gradientMode.set('radial')}
				img={GradientRadialIcon}
			/>
			<SegButton
				on={$gradientMode === 'diamond'}
				title="Diamond gradient"
				onclick={() => gradientMode.set('diamond')}
				img={GradientDiamondIcon}
			/>
			<SegButton
				on={$gradientMode === 'conical'}
				title="Conical gradient"
				onclick={() => gradientMode.set('conical')}
				img={GradientConicalIcon}
			/>
		</div>
		<span class="tb-divider" aria-hidden="true"></span>
		<span class="aa-label">Repeat:</span>
		<div class="seg" role="group" aria-label="Gradient repeat">
			<SegButton
				on={$gradientRepeat === 'none'}
				title="No repeat (clamped)"
				onclick={() => gradientRepeat.set('none')}
				label="None"
			/>
			<SegButton
				on={$gradientRepeat === 'wrapped'}
				title="Repeat wrapped (tiled)"
				onclick={() => gradientRepeat.set('wrapped')}
				label="Wrapped"
			/>
			<SegButton
				on={$gradientRepeat === 'mirrored'}
				title="Repeat mirrored"
				onclick={() => gradientRepeat.set('mirrored')}
				label="Mirrored"
			/>
		</div>
		<span class="tb-divider" aria-hidden="true"></span>
		<button class="tb-btn primary" onclick={requestGradientCommit} title="Render the gradient into the layer"> ✓ Finish </button>
		<button class="tb-btn" onclick={requestGradientCancel} title="Discard the gradient draft"> ✕ </button>
	{:else if isClone}
		<div class="seg" role="group" aria-label="Stamp mode" style="flex: 0 0 auto">
			<SegButton
				on={$cloneMode === 'clone'}
				title="Clone Stamp: copies the source exactly (Alt+click sets the source)"
				ariaLabel="Clone Stamp"
				onclick={() => cloneMode.set('clone')}
				img={CloneModeIcon}
				imgClass="shape-kind-ic"
			/>
			<SegButton
				on={$cloneMode === 'heal'}
				title="Healing Brush: copies the source's texture, then matches colour and brightness to the painted spot (Alt+click sets the source)"
				ariaLabel="Healing Brush"
				onclick={() => cloneMode.set('heal')}
				img={HealModeIcon}
				imgClass="shape-kind-ic"
			/>
			<SegButton
				on={$cloneMode === 'spot'}
				title="Spot Healing Brush: no source needed — paint over a blemish and it is filled from its surroundings"
				ariaLabel="Spot Healing Brush"
				onclick={() => cloneMode.set('spot')}
				img={SpotHealModeIcon}
				imgClass="shape-kind-ic"
			/>
		</div>
		<span class="tb-divider" aria-hidden="true"></span>
		<span class="brush-preview-anchor" bind:this={anchorCloneSize}>
			<FilterSlider label="Size" min={1} max={400} step={1} bind:value={$cloneSize} ondragchange={(d) => previewDrag(anchorCloneSize, d)} />
		</span>
		<span class="brush-preview-anchor" bind:this={anchorCloneOpacity}>
			<FilterSlider label="Opacity" min={0} max={100} step={1} unit="%" bind:value={$cloneOpacity} ondragchange={(d) => previewDrag(anchorCloneOpacity, d)} />
		</span>
		<span class="brush-preview-anchor" bind:this={anchorCloneHardness}>
			<FilterSlider label="Hardness" min={0} max={100} step={1} unit="%" bind:value={$cloneHardness} ondragchange={(d) => previewDrag(anchorCloneHardness, d)} />
		</span>
		{@render dabPreview()}
		<span class="tb-divider" aria-hidden="true"></span>
		{#if $cloneMode === 'spot'}
			<span class="hint" title="Paint over the spot; it is filled from its surroundings when you release">
				Paint over the spot.
			</span>
		{:else}
			<span class="hint" title="Hold Alt and click to set the source (shown as a dashed ring)">
				Alt+click sets the source.
			</span>
		{/if}
	{:else if isRecolor}
		<span class="brush-preview-anchor" bind:this={anchorRecolorSize}>
			<FilterSlider label="Size" min={1} max={400} step={1} bind:value={$recolorSize} ondragchange={(d) => previewDrag(anchorRecolorSize, d)} />
		</span>
		<span class="brush-preview-anchor" bind:this={anchorRecolorOpacity}>
			<FilterSlider label="Opacity" min={0} max={100} step={1} unit="%" bind:value={$recolorOpacity} ondragchange={(d) => previewDrag(anchorRecolorOpacity, d)} />
		</span>
		<span class="brush-preview-anchor" bind:this={anchorRecolorHardness}>
			<FilterSlider label="Hardness" min={0} max={100} step={1} unit="%" bind:value={$recolorHardness} ondragchange={(d) => previewDrag(anchorRecolorHardness, d)} />
		</span>
		<FilterSlider label="Tolerance" min={0} max={100} step={1} unit="%" bind:value={$recolorTolerance} />
		{@render dabPreview()}
		<span class="tb-divider" aria-hidden="true"></span>
		<span
			class="hint rc-swap"
			title="Left button: the background colour becomes the foreground colour. Right button: the other way round. Shading and alpha are kept."
		>
			<span class="rc-chip" style="background:{rgbaToCss({ ...$backgroundColor, a: 255 })}"></span>
			<span aria-hidden="true">→</span>
			<span class="rc-chip" style="background:{rgbaToCss({ ...$foregroundColor, a: 255 })}"></span>
			<span>Right-click reverses</span>
		</span>
	{:else if isEyedropper}
		<label class="radio" title="Also copy the sampled colour to the system clipboard as a hex string">
			<input
				type="checkbox"
				bind:checked={$eyedropperCopyHex}
			/>
			Copy color to clipboard as hex
		</label>
		<span class="tb-divider" aria-hidden="true"></span>
		<span class="aa-label">Sample:</span>
		<div class="seg" role="group" aria-label="Eyedropper sample source">
			<SegButton
				on={$eyedropperSampleMode === 'merged'}
				title="Sample the merged composite — the colour you see under the pointer (WYSIWYG)"
				onclick={() => eyedropperSampleMode.set('merged')}
				icon="▦"
				label="Merged"
			/>
			<SegButton
				on={$eyedropperSampleMode === 'layer'}
				title="Sample the active layer alone at that position (live effects included)"
				onclick={() => eyedropperSampleMode.set('layer')}
				icon="▤"
				label="Layer"
			/>
		</div>
		<span class="aa-label">Alpha:</span>
		<IconSplitButton
			options={ALPHA_OPTIONS}
			titleInButton
			bind:value={alphaMode}
			title="Include alpha in sampled hex"
		/>
		<span class="tb-divider" aria-hidden="true"></span>
		<span class="hint" title="Left click samples the foreground slot, right click the background slot">
			Left click → foreground, right click → background.
		</span>
	{:else if isMovePixels}
		<span class="aa-label">Transform:</span>
		<div class="seg" role="group" aria-label="Transform mode">
			{#each MOVE_TOOL_MODES as mode (mode)}
				<SegButton
					on={$moveToolMode === mode}
					title={MOVE_MODE_TITLES[mode]}
					onclick={() => moveToolMode.set(mode)}
					icon={MOVE_MODE_ICONS[mode]}
					label={MOVE_TOOL_MODE_LABELS[mode]}
				/>
			{/each}
		</div>
		<span class="tb-divider" aria-hidden="true"></span>
		{#if $moveTransformFloating}
			<!-- No Apply / Cancel: the float stays until it is finished by
			     Deselect / Enter / Escape / any other action; Undo steps back. -->
			<span class="hint" title="Enter, Escape, Ctrl+D or any other action places the pixels; Ctrl+Z steps back">
				Floating — Enter places it, Ctrl+Z undoes.
			</span>
			<span class="tb-divider" aria-hidden="true"></span>
		{/if}
		{#if $selectionActive}
			<button
				class="tb-btn primary"
				title="Crop the image to the selection bounding box"
				onclick={() => commands.run('image.cropToSelection')}
			>
				✂ Crop to Selection
			</button>
			<!-- Icon only (the name is in the tooltip) to keep the strip short. -->
			<button
				class="tb-btn tb-icon-only"
				title="Update Selection — expand or shrink the selection by a number of pixels"
				aria-label="Update Selection"
				onclick={() => commands.run('edit.updateSelection')}
			>
				⬚
			</button>
			<button
				class="tb-btn tb-icon-only"
				title="Content-Aware Fill — fill the selection with structure and texture from its surroundings"
				aria-label="Content-Aware Fill"
				onclick={() => commands.run('effects.contentAwareFill')}
			>
				🩹
			</button>
		{/if}
	{:else if isMoveSelection}
		<span class="hint">Drag inside the selection to move its outline.</span>
		{#if $selectionActive}
			<button
				class="tb-btn primary"
				title="Crop the image to the selection bounding box"
				onclick={() => commands.run('image.cropToSelection')}
			>
				✂ Crop to Selection
			</button>
			<!-- Icon only (the name is in the tooltip) to keep the strip short. -->
			<button
				class="tb-btn tb-icon-only"
				title="Update Selection — expand or shrink the selection by a number of pixels"
				aria-label="Update Selection"
				onclick={() => commands.run('edit.updateSelection')}
			>
				⬚
			</button>
			<button
				class="tb-btn tb-icon-only"
				title="Content-Aware Fill — fill the selection with structure and texture from its surroundings"
				aria-label="Content-Aware Fill"
				onclick={() => commands.run('effects.contentAwareFill')}
			>
				🩹
			</button>
		{/if}
	{:else}
		<span class="tooloptions-placeholder no-options">No tool options for the selected tool yet.</span>
	{/if}
</div>
