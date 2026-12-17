<script lang="ts">
	// Layer: components/shell. A compact options-strip button that opens a
	// small panel of extra settings below it (Escape or a click outside closes
	// it). The button shows `label` and a fixed-width `value`.
	import { m } from '../../i18n';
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
	/** Panel placement: below the button, or ABOVE it when the button sits in
	 * the lower half of the window (phone layout: the tool bar is at the
	 * bottom). `top` / `bottom` are viewport px; the unused one is null. */
	let pos = $state<{ left: number; top: number | null; bottom: number | null; maxH: number }>({
		left: 0,
		top: 0,
		bottom: null,
		maxH: 600
	});

	function toggle(): void {
		if (open) {
			close();
			return;
		}
		const r = btn?.getBoundingClientRect();
		if (r) {
			const left = Math.round(Math.max(8, Math.min(r.left, window.innerWidth - panelWidth - 8)));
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
		use:portal
		class="tmb-panel"
		role="dialog"
		aria-label={m.settings_2({ label })}
		style="left:{pos.left}px; {pos.top !== null ? `top:${pos.top}px;` : `bottom:${pos.bottom}px;`} width:{panelWidth}px; max-height:{pos.maxH}px;"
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
		color: var(--accent-text);
	}
	.tmb-panel {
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
	.tmb-panel :global(.tmb-hint) {
		margin: -2px 0 2px;
		font-size: 11px;
		color: #7d828c;
	}
</style>
