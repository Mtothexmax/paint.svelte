<script lang="ts" module>
	import { writable } from 'svelte/store';
	/** Only one tool-slider popover is open at a time (phone layout). */
	const openSlider = writable<symbol | null>(null);
</script>

<script lang="ts">
	// Layer: components/common. Slider for the TOOL OPTIONS bar.
	// Desktop: exactly the regular FilterSlider.
	// Phone: a narrow chip showing just the label and value, with the fill
	// level drawn behind it like a progress bar. Tapping it opens a
	// translucent bar under the options strip with the full FilterSlider
	// (drag, − / +, type a value) — big enough for fingers, without the
	// options strip spending a whole screen width per slider.
	// Same props as FilterSlider, so ToolOptions can swap it in 1:1.
	import { m } from '../../i18n';
	import { onDestroy } from 'svelte';
	import FilterSlider from './FilterSlider.svelte';
	import { portal } from './portal';
	import { isMobile } from '../../state/mobile';

	interface Props {
		label: string;
		value: number;
		min: number;
		max: number;
		step?: number;
		default?: number;
		unit?: string;
		gradient?: string;
		centerTick?: boolean;
		grow?: boolean;
		oninput?: () => void;
		onCommit?: () => void;
		ondragchange?: (dragging: boolean) => void;
	}
	let { value = $bindable(), ...rest }: Props = $props();

	const me = Symbol('tool-slider');
	const open = $derived($openSlider === me);
	let chipEl: HTMLButtonElement | undefined = $state();
	let popEl: HTMLDivElement | undefined = $state();
	/** Popover position: below the chip when it sits in the upper half of the
	 * screen, above it when in the lower half (phone bars are at the bottom). */
	let popPos = $state('top:100px');

	const ratio = $derived(
		rest.max - rest.min <= 0 ? 0 : Math.max(0, Math.min(1, (value - rest.min) / (rest.max - rest.min)))
	);
	const decimals = $derived.by(() => {
		const s = rest.step ?? 1;
		if (s >= 1) return 0;
		return Math.min(4, Math.max(0, -Math.floor(Math.log10(s) + 1e-9)));
	});
	const display = $derived(`${Number(value).toFixed(decimals)}${rest.unit ?? ''}`);

	function toggle() {
		if (open) {
			openSlider.set(null);
			return;
		}
		const r = chipEl?.getBoundingClientRect();
		if (r) {
			popPos =
				r.top + r.height / 2 > window.innerHeight / 2
					? `bottom:${Math.round(window.innerHeight - r.top + 6)}px`
					: `top:${Math.round(r.bottom + 6)}px`;
		}
		openSlider.set(me);
	}

	// Close when tapping anywhere else (canvas, other controls).
	function onDocPointer(e: PointerEvent) {
		if (!open) return;
		const t = e.target as Node;
		if (popEl?.contains(t) || chipEl?.contains(t)) return;
		openSlider.set(null);
	}
	$effect(() => {
		if (!open) return;
		document.addEventListener('pointerdown', onDocPointer, true);
		return () => document.removeEventListener('pointerdown', onDocPointer, true);
	});
	onDestroy(() => {
		if ($openSlider === me) openSlider.set(null);
	});
</script>

{#if $isMobile}
	<button
		bind:this={chipEl}
		class="ts-chip"
		class:on={open}
		aria-expanded={open}
		aria-label="{rest.label}: {display}"
		onclick={toggle}
	>
		<span class="ts-fill" style="width:{ratio * 100}%"></span>
		<span class="ts-value">{display}</span>
		<span class="ts-label">{rest.label}</span>
	</button>
	{#if open}
		<!-- Portal: inside the strip it would lie below the round canvas buttons. -->
		<div class="ts-pop" use:portal bind:this={popEl} style={popPos} role="dialog" aria-label={rest.label}>
			<div class="ts-pop-slider">
				<FilterSlider {...rest} grow bind:value />
			</div>
			<button class="ts-close" aria-label={m.close()} onclick={() => openSlider.set(null)}>✕</button>
		</div>
	{/if}
{:else}
	<FilterSlider {...rest} bind:value />
{/if}

<style>
	/* A square-ish tile like the other phone tool options: value on top,
	   name underneath, fill level behind. */
	.ts-chip {
		position: relative;
		flex: none;
		display: inline-flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 2px;
		height: 44px;
		min-width: 56px;
		padding: 0 8px;
		overflow: hidden;
		border-radius: 10px;
		background: var(--well);
		border: 1px solid rgba(255, 255, 255, 0.08);
		color: var(--text);
		white-space: nowrap;
	}
	.ts-chip.on {
		border-color: var(--accent);
	}
	.ts-fill {
		position: absolute;
		left: 0;
		top: 0;
		bottom: 0;
		background: color-mix(in srgb, var(--accent) 38%, transparent);
		border-right: 2px solid var(--accent);
		pointer-events: none;
	}
	.ts-label,
	.ts-value {
		position: relative; /* above the fill */
	}
	.ts-label {
		color: var(--text-dim);
		font-size: 10px;
		line-height: 1.1;
	}
	.ts-value {
		font-size: 14px;
		line-height: 1;
		font-weight: 600;
		font-variant-numeric: tabular-nums;
	}
	.ts-pop {
		position: fixed;
		left: calc(8px + env(safe-area-inset-left));
		right: calc(8px + env(safe-area-inset-right));
		z-index: 70;
		display: flex;
		align-items: center;
		gap: 8px;
		padding: 10px 10px 10px 12px;
		border-radius: 14px;
		background: color-mix(in srgb, var(--chrome-hi) 78%, transparent);
		backdrop-filter: blur(12px);
		-webkit-backdrop-filter: blur(12px);
		border: 1px solid rgba(255, 255, 255, 0.1);
		box-shadow: 0 10px 30px rgba(0, 0, 0, 0.45);
		animation: ts-pop-in 0.14s ease-out;
	}
	.ts-pop-slider {
		flex: 1;
		min-width: 0;
		display: flex;
	}
	.ts-close {
		flex: none;
		width: 34px;
		height: 34px;
		border-radius: 10px;
		background: var(--well);
		color: var(--text);
	}
	@keyframes ts-pop-in {
		from {
			opacity: 0;
			transform: translateY(-6px);
		}
	}
</style>
