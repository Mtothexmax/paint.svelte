<script lang="ts">
	// Layer: components/shell. Exposure brush settings in one compact button:
	// shows the current exposure; a click opens a small panel with the
	// Exposure slider and how strongly shadows / midtones / highlights react.
	// Closes on Escape or a click outside.
	import { m } from '../../i18n';
	import { onDestroy } from 'svelte';
	import FilterSlider from '../common/FilterSlider.svelte';
	import EffectSelect from '../common/EffectSelect.svelte';
	import {
		EXPOSURE_BLENDS,
		brushExposureBlend,
		brushExposure,
		brushExposureShadows,
		brushExposureMidtones,
		brushExposureHighlights
	} from '../../state/ui';

	let open = $state(false);
	let btn: HTMLButtonElement | undefined = $state();
	let panel: HTMLDivElement | undefined = $state();
	/** Panel placement: below the button, or ABOVE it when the button sits in
	 * the lower half of the window (phone layout: the tool bar is at the
	 * bottom). `top` / `bottom` are viewport px; the unused one is null. */
	let pos = $state<{ left: number; top: number | null; bottom: number | null; maxH: number }>({
		left: 0,
		top: 0,
		bottom: null,
		maxH: 600
	});

	const PANEL_W = 300;

	function toggle(): void {
		if (open) {
			close();
			return;
		}
		const r = btn?.getBoundingClientRect();
		if (r) {
			const left = Math.round(Math.max(8, Math.min(r.left, window.innerWidth - PANEL_W - 8)));
			const up = r.top + r.height / 2 > window.innerHeight / 2;
			pos = up
				? { left, top: null, bottom: Math.round(window.innerHeight - r.top + 6), maxH: Math.round(r.top - 14) }
				: { left, top: Math.round(r.bottom + 6), bottom: null, maxH: Math.round(window.innerHeight - r.bottom - 14) };
		}
		open = true;
		window.addEventListener('pointerdown', onOutside, true);
		window.addEventListener('keydown', onKey, true);
	}
	function close(): void {
		open = false;
		window.removeEventListener('pointerdown', onOutside, true);
		window.removeEventListener('keydown', onKey, true);
	}
	function onOutside(e: PointerEvent): void {
		const t = e.target as Node | null;
		if (t && (panel?.contains(t) || btn?.contains(t))) return;
		close();
	}
	function onKey(e: KeyboardEvent): void {
		if (e.key === 'Escape') close();
	}
	onDestroy(close);

	const BLEND_OPTIONS = [
		{ value: 0, label: m.exposure_stops() },
		{ value: 1, label: m.add_subtract() },
		{ value: 2, label: m.screen_multiply() },
		{ value: 3, label: m.soft_light() },
		{ value: 4, label: m.overlay() },
		{ value: 5, label: m.color_dodge_burn() }
	];
	let blendIndex = $state(Math.max(0, EXPOSURE_BLENDS.indexOf($brushExposureBlend)));
	$effect(() => {
		brushExposureBlend.set(EXPOSURE_BLENDS[blendIndex] ?? 'exposure');
	});

	const label = $derived(`${$brushExposure > 0 ? '+' : ''}${$brushExposure}`);

	/** Renders the panel at the end of <body>, so no ancestor's stacking
	 * context (the phone tool bar) can put other floating controls above it. */
	function portal(node: HTMLElement) {
		document.body.appendChild(node);
		return {
			destroy() {
				node.remove();
			}
		};
	}
</script>

<button
	bind:this={btn}
	type="button"
	class="tb-btn exp-btn"
	class:on={open}
	aria-expanded={open}
	aria-haspopup="dialog"
	title={m.exposure_settings_amount_and_which_tones_it()}
	onclick={toggle}
>
	{m.exposure()} <span class="exp-val">{label}</span> ▾
</button>

{#if open}
	<div
		bind:this={panel}
		use:portal
		class="exp-panel"
		role="dialog"
		aria-label={m.exposure_settings()}
		style="left:{pos.left}px; {pos.top !== null ? `top:${pos.top}px;` : `bottom:${pos.bottom}px;`} width:{PANEL_W}px; max-height:{pos.maxH}px;"
	>
		<FilterSlider label={m.exposure()} min={-100} max={100} step={1} default={30} centerTick bind:value={$brushExposure} />
		<p class="exp-hint">{m.positive_brightens_negative_darkens_right()}</p>
		<EffectSelect label={m.blend_mode_2()} options={BLEND_OPTIONS} default={0} bind:value={blendIndex} />
		<p class="exp-hint">{m.paired_modes_the_first_one_brightens_the()}</p>
		<div class="exp-head">{m.affects()}</div>
		<FilterSlider label={m.shadows()} min={0} max={100} step={1} unit="%" default={100} bind:value={$brushExposureShadows} />
		<FilterSlider label={m.midtones()} min={0} max={100} step={1} unit="%" default={100} bind:value={$brushExposureMidtones} />
		<FilterSlider label={m.highlights()} min={0} max={100} step={1} unit="%" default={100} bind:value={$brushExposureHighlights} />
	</div>
{/if}

<style>
	.exp-btn {
		flex: 0 0 auto;
		white-space: nowrap;
	}
	.exp-val {
		/* Fixed width (room for "+100" / "-100") so the button never changes
		   size while the value changes. */
		display: inline-block;
		min-width: 5ch;
		text-align: right;
		font-variant-numeric: tabular-nums;
		color: var(--accent-text);
	}
	.exp-panel {
		position: fixed;
		z-index: 2500;
		overflow-y: auto;
		display: flex;
		flex-direction: column;
		gap: 8px;
		padding: 12px;
		border-radius: 9px;
		border: 1px solid rgba(0, 0, 0, 0.6);
		background: linear-gradient(180deg, #2b2e34, #1a1c20 70%, #16181b);
		box-shadow:
			0 1px 0 rgba(255, 255, 255, 0.13) inset,
			0 18px 40px -12px rgba(0, 0, 0, 0.7),
			0 4px 12px rgba(0, 0, 0, 0.4);
		-webkit-user-select: none;
		user-select: none;
	}
	.exp-hint {
		margin: -2px 0 2px;
		font-size: 11px;
		color: #7d828c;
	}
	.exp-head {
		margin-top: 4px;
		font-size: 11px;
		font-weight: 600;
		letter-spacing: 0.04em;
		text-transform: uppercase;
		color: #9aa0aa;
	}
</style>
