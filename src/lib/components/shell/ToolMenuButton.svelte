<script lang="ts">
	// Layer: components/shell. A compact options-strip button that opens a
	// small panel of extra settings below it (Escape or a click outside closes
	// it). The button shows `label` and a fixed-width `value`.
	import { onDestroy, type Snippet } from 'svelte';

	interface Props {
		label: string;
		value: string;
		title?: string;
		/** Width of the value slot in characters (keeps the button steady). */
		valueChars?: number;
		/** Minimum width of the label in characters (for labels that change). */
		labelChars?: number;
		panelWidth?: number;
		children: Snippet;
	}
	let { label, value, title, valueChars = 5, labelChars = 0, panelWidth = 300, children }: Props = $props();

	let open = $state(false);
	let btn: HTMLButtonElement | undefined = $state();
	let panel: HTMLDivElement | undefined = $state();
	let pos = $state({ left: 0, top: 0 });

	function toggle(): void {
		if (open) {
			close();
			return;
		}
		const r = btn?.getBoundingClientRect();
		if (r) {
			pos = {
				left: Math.round(Math.max(8, Math.min(r.left, window.innerWidth - panelWidth - 8))),
				top: Math.round(r.bottom + 6)
			};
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
</script>

<button
	bind:this={btn}
	type="button"
	class="tb-btn tmb-btn"
	aria-expanded={open}
	aria-haspopup="dialog"
	{title}
	onclick={toggle}
>
	<span class="tmb-label" style="min-width:{labelChars}ch">{label}</span>
	<span class="tmb-val" style="min-width:{valueChars}ch">{value}</span> ▾
</button>

{#if open}
	<div
		bind:this={panel}
		class="tmb-panel"
		role="dialog"
		aria-label="{label} settings"
		style="left:{pos.left}px; top:{pos.top}px; width:{panelWidth}px;"
	>
		{@render children()}
	</div>
{/if}

<style>
	.tmb-btn {
		flex: 0 0 auto;
		white-space: nowrap;
	}
	.tmb-label {
		display: inline-block;
		text-align: left;
	}
	.tmb-val {
		display: inline-block;
		text-align: right;
		font-variant-numeric: tabular-nums;
		color: #9fd4ff;
	}
	.tmb-panel {
		position: fixed;
		z-index: 1300;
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
	.tmb-panel :global(.tmb-hint) {
		margin: -2px 0 2px;
		font-size: 11px;
		color: #7d828c;
	}
</style>
