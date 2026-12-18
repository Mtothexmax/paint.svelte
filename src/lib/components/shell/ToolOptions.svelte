<script lang="ts">
	// Layer: components. Tool Options strip — shows settings for the active tool.
	// Brush tools: Paint.NET-style sliders + anti-alias toggle. Selection tools:
	// a Replace/Add/Subtract mode switch; the lasso family additionally exposes a
	// Freehand/Polygon mode switch and a Finish action while drawing a polygon.
	import { m as msg } from '../../i18n';
	import {
		activeToolId,
		brushSize,
		brushOpacity,
		brushHardness,
		brushSpacing,
		brushMode,
		brushTip,
		brushPressure,
		brushSmoothing,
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
	const WARP_LABELS = { push: msg.distort(), blur: msg.blur(), bulge: msg.bulge(), pinch: msg.shrink() } as const;
	const WARP_HINTS = {
		push: msg.pushes_the_pixels_along_the_stroke(),
		blur: msg.softens_what_the_brush_passes_over_keeps(),
		bulge: msg.magnifies_from_the_brush_centre_outwards(),
		pinch: msg.pulls_the_pixels_towards_the_brush_centre()
	} as const;
	import CloneModeIcon from '@material-symbols/svg-400/rounded/content_copy.svg';
	import HealModeIcon from '@material-symbols/svg-400/rounded/healing.svg';
	import SpotHealModeIcon from '@material-symbols/svg-400/rounded/healing-fill.svg';
	import SegButton from '../common/SegButton.svelte';
	import IconSplitButton from '../common/IconSplitButton.svelte';
	import { OPTION_ICONS } from '../common/optionIcons';
	import { BRUSH_TIPS, type BrushTip } from '../../core/brushTip';
	import { modePreview, tipPreview } from '../../render/brushTips';
	import { isMobile } from '../../state/mobile';
	import PressureIcon from '@material-symbols/svg-400/rounded/stylus.svg';
	import SmoothingIcon from '@material-symbols/svg-400/rounded/gesture.svg';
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
		move: msg.move_the_selection(),
		rotate: msg.rotate_in_3d_drag_the_red_green_blue_axis(),
		distort: msg.distort_drag_the_four_corners_the_image(),
		warp: msg.warp_drag_any_of_the_16_grid_points_to_bend()
	};

	const LINE_STYLE_OPTIONS = [
		{
			id: 'solid',
			icon: OPTION_ICONS.solid,
			label: msg.solid(),
			description: msg.continuous_line()
		},
		{
			id: 'dashed',
			icon: OPTION_ICONS.dashed,
			label: msg.dashed(),
			description: msg.dashed_line()
		},
		{
			id: 'dotted',
			icon: OPTION_ICONS.dotted,
			label: msg.dotted(),
			description: msg.dotted_line()
		}
	];

	const ARROW_START_OPTIONS = [
		{
			id: 'off',
			icon: OPTION_ICONS.startPlain,
			label: msg.no_start_arrow(),
			description: msg.plain_start_point()
		},
		{
			id: 'on',
			icon: OPTION_ICONS.startArrow,
			label: msg.start_arrow(),
			description: msg.arrow_head_at_the_start_point()
		}
	];

	const ARROW_END_OPTIONS = [
		{
			id: 'off',
			icon: OPTION_ICONS.endPlain,
			label: msg.no_end_arrow(),
			description: msg.plain_end_point()
		},
		{
			id: 'on',
			icon: OPTION_ICONS.endArrow,
			label: msg.end_arrow(),
			description: msg.arrow_head_at_the_end_point()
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
			label: msg.pixel_perfect(),
			description: msg.hard_pixel_edges_no_anti_aliasing_when()
		},
		{
			id: 'smooth',
			icon: OPTION_ICONS.smooth,
			label: msg.smooth(),
			description: msg.soft_anti_aliased_edges_uses_hardness()
		}
	];

	const RATIO_OPTIONS = [
		{
			id: 'normal',
			icon: OPTION_ICONS.freeRatio,
			label: msg.free_ratio(),
			description: msg.unconstrained_rectangle_size()
		},
		{
			id: 'fixedRatio',
			icon: OPTION_ICONS.fixedRatio,
			label: msg.fixed_ratio(),
			description: msg.keep_a_fixed_width_to_height_ratio()
		},
		{
			id: 'fixedSize',
			icon: OPTION_ICONS.fixedSize,
			label: msg.fixed_size(),
			description: msg.always_select_the_same_size()
		}
	];

	// Brush: one dropdown for the tips and the two other brush modes
	// (exposure, warp), like the anti-alias one.
	const TIP_OPTIONS: Record<BrushTip, [string, string, string]> = {
		round: [OPTION_ICONS.brushRound, msg.brush_round(), msg.brush_round_hint()],
		pencil: [OPTION_ICONS.brushPencil, msg.brush_pencil(), msg.brush_pencil_hint()],
		ink: [OPTION_ICONS.brushInk, msg.brush_ink(), msg.brush_ink_hint()],
		calligraphy: [OPTION_ICONS.brushCalligraphy, msg.brush_calligraphy(), msg.brush_calligraphy_hint()],
		airbrush: [OPTION_ICONS.brushAirbrush, msg.brush_airbrush(), msg.brush_airbrush_hint()],
		charcoal: [OPTION_ICONS.brushCharcoal, msg.brush_charcoal(), msg.brush_charcoal_hint()],
		spray: [OPTION_ICONS.brushSpray, msg.brush_spray(), msg.brush_spray_hint()],
		bristle: [OPTION_ICONS.brushBristle, msg.brush_bristle(), msg.brush_bristle_hint()]
	};
	const BRUSH_OPTIONS = [
		...BRUSH_TIPS.map((id) => ({ id, icon: TIP_OPTIONS[id][0], label: TIP_OPTIONS[id][1], description: TIP_OPTIONS[id][2], preview: () => tipPreview(id) })),
		{ id: 'exposure', icon: OPTION_ICONS.brushExposure, label: msg.exposure_brush_2(), description: msg.exposure_brightens_positive_or_darkens(), preview: () => modePreview('exposure') },
		{ id: 'warp', icon: OPTION_ICONS.brushWarp, label: msg.warp_brush_2(), description: msg.warp_pushes_the_pixels_along_the_stroke(), preview: () => modePreview('warp') }
	];

	let brushKind = $state<string>('round');
	$effect(() => {
		brushKind = $brushMode === 'paint' ? $brushTip : $brushMode;
	});
	$effect(() => {
		const k = brushKind;
		if (k === 'exposure' || k === 'warp') brushMode.set(k);
		else if ((BRUSH_TIPS as readonly string[]).includes(k)) {
			brushTip.set(k as BrushTip);
			brushMode.set('paint');
		}
	});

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
			label: msg.hex_without_alpha(),
			description: msg.sampled_hex_excludes_alpha_rrggbb()
		},
		{
			id: 'include',
			icon: OPTION_ICONS.alpha,
			label: msg.hex_with_alpha(),
			description: msg.sampled_hex_includes_alpha_rrggbbaa()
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
			title={msg.brush_preview()}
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
		<span class="hint">{msg.this_is_a_text_layer_rasterize_it_before()}</span>
		<button
			class="tb-btn primary"
			title={msg.convert_this_text_layer_to_a_plain_raster()}
			onclick={rasterizeTextLayer}
		>
			{msg.render_layer_to_raster_layer()}
		</button>
	{:else if isPaint && !isPencil}
		{#if $activeToolId === 'brush'}
			<IconSplitButton options={BRUSH_OPTIONS} bind:value={brushKind} title={msg.brush_mode()} titleInButton={!$isMobile} compact={$isMobile}>
				{#snippet header()}
					<!-- Two switches side by side: named on a computer, only an
					     icon on a phone (keeps the menu small there). -->
					<div class="isp-switches">
						{#each [{ store: brushPressure, on: $brushPressure, icon: PressureIcon, label: msg.pressure(), hint: msg.pen_pressure_and_finger_size_change_the_stroke() }, { store: brushSmoothing, on: $brushSmoothing, icon: SmoothingIcon, label: msg.stroke_smoothing(), hint: msg.stroke_smoothing_hint() }] as sw (sw.label)}
							<button
								type="button"
								class="isp-switch"
								role="switch"
								aria-checked={sw.on}
								aria-label={sw.label}
								title={sw.hint}
								onclick={() => sw.store.update((v) => !v)}
							>
								{#if $isMobile}
									<img src={sw.icon} alt="" draggable="false" />
								{:else}
									<span class="isp-switch-label">{sw.label}</span>
								{/if}
								<span class="isp-switch-track" aria-hidden="true"></span>
							</button>
						{/each}
					</div>
				{/snippet}
			</IconSplitButton>
			{#if $brushMode === 'exposure'}
				<ExposureMenu />
			{:else if $brushMode === 'warp'}
				<ToolMenuButton
					label={WARP_LABELS[$brushWarpMode]}
					labelChars={7}
					value="{$brushWarpStrength}%"
					valueChars={5}
					title={msg.warp_settings_what_the_brush_does_and_how()}
				>
					<div class="seg" role="group" aria-label={msg.warp_mode()}>
						{#each WARP_MODES as m (m)}
							<SegButton on={$brushWarpMode === m} onclick={() => brushWarpMode.set(m)} label={WARP_LABELS[m]} title={WARP_HINTS[m]} />
						{/each}
					</div>
					<p class="tmb-hint">{WARP_HINTS[$brushWarpMode]}</p>
					<FilterSlider label={msg.strength()} min={0} max={100} step={1} unit="%" default={50} bind:value={$brushWarpStrength} />
				</ToolMenuButton>
			{/if}
			<span class="tb-divider" aria-hidden="true"></span>
		{:else if $activeToolId === 'eraser'}
			<div class="seg" role="group" aria-label={msg.eraser_mode()} style="flex: 0 0 auto">
				<SegButton
					on={$eraserMode === 'normal'}
					title={msg.eraser_removes_everything_under_the_brush()}
					onclick={() => eraserMode.set('normal')}
					icon="🧽"
					label={msg.normal()}
				/>
				<SegButton
					on={$eraserMode === 'smart'}
					title={msg.smart_eraser_removes_only_the_colour_under()}
					onclick={() => eraserMode.set('smart')}
					icon="✨"
					label={msg.smart()}
				/>
			</div>
			{#if $eraserMode === 'smart'}
				<FilterSlider
					label={msg.tolerance()}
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
				label={msg.size()}
				min={1}
				max={300}
				step={1}
				bind:value={$brushSize}
				ondragchange={(d) => previewDrag(anchorSize, d)}
			/>
		</span>
		<span class="brush-preview-anchor" bind:this={anchorOpacity}>
			<FilterSlider
				label={msg.opacity()}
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
				label={msg.hardness()}
				min={0}
				max={100}
				step={1}
				unit="%"
				bind:value={$brushHardness}
				ondragchange={(d) => previewDrag(anchorHardness, d)}
			/>
		</span>
		{@render dabPreview()}
		<FilterSlider label={msg.spacing()} min={1} max={300} step={1} unit="%" default={15} bind:value={$brushSpacing} />
		<span class="tb-divider" aria-hidden="true"></span>
		<span class="aa-label">{msg.anti_alias()}</span>
		<IconSplitButton options={AA_OPTIONS} bind:value={aa} title={msg.anti_aliased_rendering()} />
	{:else if isPencil}
		<span class="tooloptions-placeholder">{msg.pencil_1_px_hard_edged_foreground_color_only()}</span>
	{:else if isSelection}
		<span class="aa-label">{msg.mode()}</span>
		<div class="seg">
			<SegButton
				on={$selectionMode === 'replace'}
				title={msg.replace_the_selection()}
				onclick={() => selectionMode.set('replace')}
				icon="⛶"
				label={msg.replace()}
			/>
			<SegButton
				on={$selectionMode === 'add'}
				title={msg.add_to_the_selection()}
				onclick={() => selectionMode.set('add')}
				icon="+"
				label={msg.add_to_selection_short()}
			/>
			<SegButton
				on={$selectionMode === 'subtract'}
				title={msg.subtract_from_the_selection()}
				onclick={() => selectionMode.set('subtract')}
				icon="−"
				label={msg.subtract()}
			/>
		</div>
		<span class="tb-divider" aria-hidden="true"></span>
		{#if $activeToolId === 'select-rect'}
			<span class="aa-label">{msg.ratio()}</span>
			<IconSplitButton
				options={RATIO_OPTIONS}
				titleInButton
				bind:value={ratio}
				title={msg.rectangle_aspect_ratio()}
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
					title={msg.swap_width_and_height()}
					aria-label={msg.swap_width_and_height()}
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
					title={msg.swap_width_and_height()}
					aria-label={msg.swap_width_and_height()}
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
			<span class="hint" title={msg.hold_shift_while_dragging_to_constrain_to()}>{msg.shift_square()}</span>
		{/if}
		{#if isLasso}
			<span class="tb-divider" aria-hidden="true"></span>
			<span class="aa-label">{msg.tool()}</span>
			<div class="seg">
				<SegButton
					on={$activeToolId === 'lasso'}
					onclick={() => activeToolId.set('lasso')}
					label={msg.freehand()}
				/>
				<SegButton
					on={$activeToolId === 'select-poly'}
					onclick={() => activeToolId.set('select-poly')}
					label={msg.polygon()}
				/>
			</div>
			{#if $activeToolId === 'select-poly'}
				<button class="tb-btn" onclick={requestPolygonFinish} title={msg.finish_the_polygon_selection()}>
					{msg.finish()}
				</button>
			{/if}
		{/if}
		{#if $selectionActive}
			<button
				class="tb-btn primary"
				title={msg.crop_the_image_to_the_selection_bounding_box()}
				onclick={() => commands.run('image.cropToSelection')}
			>
				{msg.crop_to_selection()}
			</button>
			<!-- Icon only (the name is in the tooltip) to keep the strip short. -->
			<button
				class="tb-btn tb-icon-only"
				title={msg.update_selection_expand_or_shrink_the()}
				aria-label={msg.update_selection()}
				onclick={() => commands.run('edit.updateSelection')}
			>
				⬚
			</button>
			<button
				class="tb-btn tb-icon-only"
				title={msg.content_aware_fill_fill_the_selection_with()}
				aria-label={msg.content_aware_fill()}
				onclick={() => commands.run('effects.contentAwareFill')}
			>
				🩹
			</button>
		{/if}
	{:else if isText}
		<span class="aa-label">{msg.font_2()}</span>
		<FontDropdown bind:value={$textFontFamily} />
		<!-- Same slider (desktop) / tap tile + slider bar (phone) as the brush
		     size, with a live "Ag" preview while dragging. -->
		<span class="brush-preview-anchor" bind:this={anchorTextSize}>
			<FilterSlider
				label={msg.size()}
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
				title={msg.text_size_preview()}
				style="left:{textPreviewPos.left}px; top:{textPreviewPos.top}px;"
			>
				<span class="text-preview-sample" style={textPreviewStyle}>Ag</span>
			</span>
		{/if}
		<span class="tb-divider" aria-hidden="true"></span>
		<div class="seg" role="group" aria-label={msg.weight_and_decorations()}>
			<SegButton
				on={$textBold}
				labelStyle="font-weight:bold;"
				title={msg.bold()}
				onclick={() => textBold.update((v) => !v)}
				label="B"
			/>
			<SegButton
				on={$textItalic}
				labelStyle="font-style:italic;"
				title={msg.italic()}
				onclick={() => textItalic.update((v) => !v)}
				label="I"
			/>
			<SegButton
				on={$textUnderline}
				labelStyle="text-decoration:underline;"
				title={msg.underline()}
				onclick={() => textUnderline.update((v) => !v)}
				label="U"
			/>
			<SegButton
				on={$textStrike}
				labelStyle="text-decoration:line-through;"
				title={msg.strikethrough()}
				onclick={() => textStrike.update((v) => !v)}
				label="S"
			/>
		</div>
		<span class="tb-divider" aria-hidden="true"></span>
		<div class="seg" role="group" aria-label={msg.text_alignment()}>
			<SegButton
				on={$textAlign === 'left'}
				title={msg.align_left()}
				ariaLabel={msg.align_left()}
				onclick={() => setAlign('left')}
				img={AlignLeftIcon}
			/>
			<SegButton
				on={$textAlign === 'center'}
				title={msg.align_center()}
				ariaLabel={msg.align_center()}
				onclick={() => setAlign('center')}
				img={AlignCenterIcon}
			/>
			<SegButton
				on={$textAlign === 'right'}
				title={msg.align_right()}
				ariaLabel={msg.align_right()}
				onclick={() => setAlign('right')}
				img={AlignRightIcon}
			/>
		</div>
		<button class="tb-btn primary" onclick={requestTextCommit} title={msg.render_the_text_into_the_layer()}> {msg.finish()} </button>
		<button class="tb-btn" onclick={requestTextCancel} title={msg.discard_the_text_draft()}> ✕ </button>
	{:else if isFill}
		<FilterSlider label={msg.tolerance()} min={0} max={100} step={1} unit="%" bind:value={$fillTolerance} />
		<span class="tb-divider" aria-hidden="true"></span>
		<span class="aa-label">{msg.flood_mode()}</span>
		<div class="seg" role="group" aria-label={msg.flood_mode_2()}>
			<SegButton
				on={$fillFloodMode === 'contiguous'}
				title={msg.fill_the_connected_region_around_the_click()}
				onclick={() => fillFloodMode.set('contiguous')}
				icon="⛶"
				label={msg.contiguous()}
			/>
			<SegButton
				on={$fillFloodMode === 'global'}
				title={msg.fill_every_matching_pixel_on_the_layer()}
				onclick={() => fillFloodMode.set('global')}
				icon="🌐"
				label={msg.global()}
			/>
		</div>
		<span class="hint" title={msg.changing_tolerance_or_flood_mode_re_applies()}>
			{msg.tolerance_edits_re_apply_the_last_fill()}
		</span>
	{:else if isWand}
		<span class="aa-label">{msg.algorithm()}</span>
		<div class="seg" role="group" aria-label={msg.magic_wand_algorithm()}>
			<SegButton
				on={$wandAlgorithm === 'classic'}
				title={msg.classic_every_pixel_close_to_the_clicked()}
				onclick={() => wandAlgorithm.set('classic')}
				icon="🪄"
				label={msg.classic()}
			/>
			<SegButton
				on={$wandAlgorithm === 'smart'}
				title={msg.smart_like_classic_but_compares_colours_as()}
				onclick={() => wandAlgorithm.set('smart')}
				icon="✨"
				label={msg.smart()}
			/>
			<SegButton
				on={$wandAlgorithm === 'supersmart'}
				title={msg.super_smart_selects_the_clicked_material()}
				onclick={() => wandAlgorithm.set('supersmart')}
				icon="🧠"
				label={msg.super_action()}
			/>
		</div>
		<span class="tb-divider" aria-hidden="true"></span>
		<FilterSlider
			label={msg.tolerance()}
			min={0}
			max={100}
			step={1}
			unit="%"
			bind:value={$fillTolerance}
		/>
		<span class="tb-divider" aria-hidden="true"></span>
		<span class="aa-label">{msg.flood_mode()}</span>
		<div class="seg" role="group" aria-label={msg.flood_mode_2()}>
			<SegButton
				on={$fillFloodMode === 'contiguous'}
				title={msg.select_the_connected_region_around_the_click()}
				onclick={() => fillFloodMode.set('contiguous')}
				icon="⛶"
				label={msg.contiguous()}
			/>
			<SegButton
				on={$fillFloodMode === 'global'}
				title={msg.select_every_matching_pixel_on_the_layer()}
				onclick={() => fillFloodMode.set('global')}
				icon="🌐"
				label={msg.global()}
			/>
		</div>
		{#if $selectionActive}
			<button
				class="tb-btn primary"
				title={msg.crop_the_image_to_the_selection_bounding_box()}
				onclick={() => commands.run('image.cropToSelection')}
			>
				{msg.crop_to_selection()}
			</button>
			<!-- Icon only (the name is in the tooltip) to keep the strip short. -->
			<button
				class="tb-btn tb-icon-only"
				title={msg.update_selection_expand_or_shrink_the()}
				aria-label={msg.update_selection()}
				onclick={() => commands.run('edit.updateSelection')}
			>
				⬚
			</button>
			<button
				class="tb-btn tb-icon-only"
				title={msg.content_aware_fill_fill_the_selection_with()}
				aria-label={msg.content_aware_fill()}
				onclick={() => commands.run('effects.contentAwareFill')}
			>
				🩹
			</button>
		{/if}
	{:else if isShape}
		<span class="aa-label">{msg.shape()}</span>
		<div class="seg" role="group" aria-label={msg.shape_type()}>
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
		<FilterSlider label={msg.brush_width()} min={1} max={50} step={1} bind:value={$shapeWidth} />
		<span class="aa-label">{msg.line_style()}</span>
		<IconSplitButton options={LINE_STYLE_OPTIONS} bind:value={lineStyle} title={msg.line_style_2()} />
		<div class="seg" role="group" aria-label={msg.draw_style()}>
			<SegButton
				on={$shapeDrawStyle === 'outline'}
				title={msg.draw_shape_outline_foreground()}
				onclick={() => shapeDrawStyle.set('outline')}
				icon="☐"
				label={msg.outline()}
			/>
			<SegButton
				on={$shapeDrawStyle === 'fill'}
				title={msg.draw_filled_shape_background()}
				onclick={() => shapeDrawStyle.set('fill')}
				icon="■"
				label={msg.filled()}
			/>
			<SegButton
				on={$shapeDrawStyle === 'fill-outline'}
				title={msg.draw_filled_shape_with_outline()}
				onclick={() => shapeDrawStyle.set('fill-outline')}
				icon="❚"
				label={msg.both()}
			/>
		</div>
		<span class="hint" title={msg.hold_shift_while_dragging_to_constrain_to()}>{msg.shift_square()}</span>
	{:else if isLine}
		<FilterSlider label={msg.brush_width()} min={1} max={50} step={1} bind:value={$lineWidth} />
		<IconSplitButton options={ARROW_START_OPTIONS} bind:value={startArrowState} title={msg.start_arrow_2()} />
		<IconSplitButton options={LINE_STYLE_OPTIONS} bind:value={curveStyle} title={msg.line_style_2()} />
		<IconSplitButton options={ARROW_END_OPTIONS} bind:value={endArrowState} title={msg.end_arrow_2()} />
		<span class="tb-divider" aria-hidden="true"></span>
		<button class="tb-btn primary" onclick={requestLineCommit} title={msg.render_the_line_into_the_layer()}> {msg.finish()} </button>
		<button class="tb-btn" onclick={requestLineCancel} title={msg.discard_the_line_draft()}> ✕ </button>
	{:else if isGradient}
		<span class="aa-label">{msg.mode()}</span>
		<div class="seg" role="group" aria-label={msg.gradient_mode()}>
			<SegButton
				on={$gradientMode === 'linear'}
				title={msg.linear_gradient()}
				onclick={() => gradientMode.set('linear')}
				img={GradientLinearIcon}
			/>
			<SegButton
				on={$gradientMode === 'radial'}
				title={msg.radial_gradient()}
				onclick={() => gradientMode.set('radial')}
				img={GradientRadialIcon}
			/>
			<SegButton
				on={$gradientMode === 'diamond'}
				title={msg.diamond_gradient()}
				onclick={() => gradientMode.set('diamond')}
				img={GradientDiamondIcon}
			/>
			<SegButton
				on={$gradientMode === 'conical'}
				title={msg.conical_gradient()}
				onclick={() => gradientMode.set('conical')}
				img={GradientConicalIcon}
			/>
		</div>
		<span class="tb-divider" aria-hidden="true"></span>
		<span class="aa-label">{msg.repeat_2()}</span>
		<div class="seg" role="group" aria-label={msg.gradient_repeat()}>
			<SegButton
				on={$gradientRepeat === 'none'}
				title={msg.no_repeat_clamped()}
				onclick={() => gradientRepeat.set('none')}
				label={msg.none()}
			/>
			<SegButton
				on={$gradientRepeat === 'wrapped'}
				title={msg.repeat_wrapped_tiled()}
				onclick={() => gradientRepeat.set('wrapped')}
				label={msg.wrapped()}
			/>
			<SegButton
				on={$gradientRepeat === 'mirrored'}
				title={msg.repeat_mirrored()}
				onclick={() => gradientRepeat.set('mirrored')}
				label={msg.mirrored()}
			/>
		</div>
		<span class="tb-divider" aria-hidden="true"></span>
		<button class="tb-btn primary" onclick={requestGradientCommit} title={msg.render_the_gradient_into_the_layer()}> {msg.finish()} </button>
		<button class="tb-btn" onclick={requestGradientCancel} title={msg.discard_the_gradient_draft()}> ✕ </button>
	{:else if isClone}
		<div class="seg" role="group" aria-label={msg.stamp_mode()} style="flex: 0 0 auto">
			<SegButton
				on={$cloneMode === 'clone'}
				title={msg.clone_stamp_copies_the_source_exactly_alt()}
				ariaLabel={msg.clone_stamp()}
				onclick={() => cloneMode.set('clone')}
				img={CloneModeIcon}
				imgClass="shape-kind-ic"
			/>
			<SegButton
				on={$cloneMode === 'heal'}
				title={msg.healing_brush_copies_the_sources_texture()}
				ariaLabel={msg.healing_brush()}
				onclick={() => cloneMode.set('heal')}
				img={HealModeIcon}
				imgClass="shape-kind-ic"
			/>
			<SegButton
				on={$cloneMode === 'spot'}
				title={msg.spot_healing_brush_no_source_needed_paint()}
				ariaLabel={msg.spot_healing_brush()}
				onclick={() => cloneMode.set('spot')}
				img={SpotHealModeIcon}
				imgClass="shape-kind-ic"
			/>
		</div>
		<span class="tb-divider" aria-hidden="true"></span>
		<span class="brush-preview-anchor" bind:this={anchorCloneSize}>
			<FilterSlider label={msg.size()} min={1} max={400} step={1} bind:value={$cloneSize} ondragchange={(d) => previewDrag(anchorCloneSize, d)} />
		</span>
		<span class="brush-preview-anchor" bind:this={anchorCloneOpacity}>
			<FilterSlider label={msg.opacity()} min={0} max={100} step={1} unit="%" bind:value={$cloneOpacity} ondragchange={(d) => previewDrag(anchorCloneOpacity, d)} />
		</span>
		<span class="brush-preview-anchor" bind:this={anchorCloneHardness}>
			<FilterSlider label={msg.hardness()} min={0} max={100} step={1} unit="%" bind:value={$cloneHardness} ondragchange={(d) => previewDrag(anchorCloneHardness, d)} />
		</span>
		{@render dabPreview()}
		<span class="tb-divider" aria-hidden="true"></span>
		{#if $cloneMode === 'spot'}
			<span class="hint" title={msg.paint_over_the_spot_it_is_filled_from_its()}>
				{msg.paint_over_the_spot()}
			</span>
		{:else}
			<span class="hint" title={msg.hold_alt_and_click_to_set_the_source_shown()}>
				{msg.alt_click_sets_the_source()}
			</span>
		{/if}
	{:else if isRecolor}
		<span class="brush-preview-anchor" bind:this={anchorRecolorSize}>
			<FilterSlider label={msg.size()} min={1} max={400} step={1} bind:value={$recolorSize} ondragchange={(d) => previewDrag(anchorRecolorSize, d)} />
		</span>
		<span class="brush-preview-anchor" bind:this={anchorRecolorOpacity}>
			<FilterSlider label={msg.opacity()} min={0} max={100} step={1} unit="%" bind:value={$recolorOpacity} ondragchange={(d) => previewDrag(anchorRecolorOpacity, d)} />
		</span>
		<span class="brush-preview-anchor" bind:this={anchorRecolorHardness}>
			<FilterSlider label={msg.hardness()} min={0} max={100} step={1} unit="%" bind:value={$recolorHardness} ondragchange={(d) => previewDrag(anchorRecolorHardness, d)} />
		</span>
		<FilterSlider label={msg.tolerance()} min={0} max={100} step={1} unit="%" bind:value={$recolorTolerance} />
		{@render dabPreview()}
		<span class="tb-divider" aria-hidden="true"></span>
		<span
			class="hint rc-swap"
			title={msg.left_button_the_background_colour_becomes()}
		>
			<span class="rc-chip" style="background:{rgbaToCss({ ...$backgroundColor, a: 255 })}"></span>
			<span aria-hidden="true">→</span>
			<span class="rc-chip" style="background:{rgbaToCss({ ...$foregroundColor, a: 255 })}"></span>
			<span>{msg.right_click_reverses()}</span>
		</span>
	{:else if isEyedropper}
		<label class="radio" title={msg.also_copy_the_sampled_colour_to_the_system()}>
			<input
				type="checkbox"
				bind:checked={$eyedropperCopyHex}
			/>
			{msg.copy_color_to_clipboard_as_hex()}
		</label>
		<span class="tb-divider" aria-hidden="true"></span>
		<span class="aa-label">{msg.sample()}</span>
		<div class="seg" role="group" aria-label={msg.eyedropper_sample_source()}>
			<SegButton
				on={$eyedropperSampleMode === 'merged'}
				title={msg.sample_the_merged_composite_the_colour_you()}
				onclick={() => eyedropperSampleMode.set('merged')}
				icon="▦"
				label={msg.merged()}
			/>
			<SegButton
				on={$eyedropperSampleMode === 'layer'}
				title={msg.sample_the_active_layer_alone_at_that()}
				onclick={() => eyedropperSampleMode.set('layer')}
				icon="▤"
				label={msg.layer()}
			/>
		</div>
		<span class="aa-label">{msg.alpha_3()}</span>
		<IconSplitButton
			options={ALPHA_OPTIONS}
			titleInButton
			bind:value={alphaMode}
			title={msg.include_alpha_in_sampled_hex()}
		/>
		<span class="tb-divider" aria-hidden="true"></span>
		<span class="hint" title={msg.left_click_samples_the_foreground_slot_right()}>
			{msg.left_click_foreground_right_click_background()}
		</span>
	{:else if isMovePixels}
		<span class="aa-label">{msg.transform()}</span>
		<div class="seg" role="group" aria-label={msg.transform_mode()}>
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
			<span class="hint" title={msg.enter_escape_ctrl_d_or_any_other_action()}>
				{msg.floating_enter_places_it_ctrl_z_undoes()}
			</span>
			<span class="tb-divider" aria-hidden="true"></span>
		{/if}
		{#if $selectionActive}
			<button
				class="tb-btn primary"
				title={msg.crop_the_image_to_the_selection_bounding_box()}
				onclick={() => commands.run('image.cropToSelection')}
			>
				{msg.crop_to_selection()}
			</button>
			<!-- Icon only (the name is in the tooltip) to keep the strip short. -->
			<button
				class="tb-btn tb-icon-only"
				title={msg.update_selection_expand_or_shrink_the()}
				aria-label={msg.update_selection()}
				onclick={() => commands.run('edit.updateSelection')}
			>
				⬚
			</button>
			<button
				class="tb-btn tb-icon-only"
				title={msg.content_aware_fill_fill_the_selection_with()}
				aria-label={msg.content_aware_fill()}
				onclick={() => commands.run('effects.contentAwareFill')}
			>
				🩹
			</button>
		{/if}
	{:else if isMoveSelection}
		<span class="hint">{msg.drag_inside_the_selection_to_move_its()}</span>
		{#if $selectionActive}
			<button
				class="tb-btn primary"
				title={msg.crop_the_image_to_the_selection_bounding_box()}
				onclick={() => commands.run('image.cropToSelection')}
			>
				{msg.crop_to_selection()}
			</button>
			<!-- Icon only (the name is in the tooltip) to keep the strip short. -->
			<button
				class="tb-btn tb-icon-only"
				title={msg.update_selection_expand_or_shrink_the()}
				aria-label={msg.update_selection()}
				onclick={() => commands.run('edit.updateSelection')}
			>
				⬚
			</button>
			<button
				class="tb-btn tb-icon-only"
				title={msg.content_aware_fill_fill_the_selection_with()}
				aria-label={msg.content_aware_fill()}
				onclick={() => commands.run('effects.contentAwareFill')}
			>
				🩹
			</button>
		{/if}
	{:else}
		<span class="tooloptions-placeholder no-options">{msg.no_tool_options_for_the_selected_tool_yet()}</span>
	{/if}
</div>
