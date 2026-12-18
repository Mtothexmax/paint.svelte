<script lang="ts">
	import type { Snippet } from 'svelte';
	import { tick } from 'svelte';
	import './IconSplitButton.css';
// Generic split button: [ icon + label | ▾ ]
// - The main part (icon, plus the current option's label when
//   `titleInButton` is set) is ONE element: shared hover, one click = cycle
//   through the options.
// - Only ▾ opens the menu listing every option (icon, title, description).
interface Option {
	id: string;
	/** The inside of a 24 × 24 svg, see optionIcons.ts. */
	icon: string;
	label: string;
	description: string;
	/** A picture (data URL, white on transparent; drawn in the text colour)
	 * shown in the menu instead of the description, which becomes the tooltip.
	 * Made when the menu first opens. */
	preview?: () => string;
}
	interface Props {
		options: Option[];
		value: string;
		title?: string;
		/** when true, the current option's label is shown as text in the button
		 * (in addition to its icon) — e.g. for selection ratio modes. */
		titleInButton?: boolean;
		/** Extra controls at the top of the menu (e.g. a switch); clicking
		 * them leaves the menu open. */
		header?: Snippet;
		/** Phones: options with a sample stroke show only icon and stroke. */
		compact?: boolean;
	}
	let { options, value = $bindable(), title = '', titleInButton = false, header, compact = false }: Props = $props();

	let btn: HTMLDivElement;
	let menuEl = $state<HTMLDivElement>();
	let open = $state(false);
	let menuPos = $state({ x: 0, y: 0 });
	/** False until the menu has been measured and placed (no jump on open). */
	let placed = $state(false);

	const current = $derived(options.find((o) => o.id === value) ?? options[0]);

	function cycle() {
		const idx = options.findIndex((o) => o.id === value);
		const next = options[(idx + 1) % options.length];
		value = next.id;
	}

	function toggleMenu() {
		if (open) {
			open = false;
			return;
		}
		const r = btn.getBoundingClientRect();
		menuPos.x = r.left;
		menuPos.y = r.bottom + 4;
		placed = false;
		open = true;
		// Once the menu is laid out: keep it inside the window, and open it
		// ABOVE the button when the button sits in the lower half (phone
		// layout: the tool bar is at the bottom).
		void tick().then(() => {
			if (!menuEl) return;
			const m = menuEl.getBoundingClientRect();
			menuPos.x = Math.max(8, Math.min(r.left, window.innerWidth - m.width - 8));
			const up = r.top + r.height / 2 > window.innerHeight / 2;
			menuPos.y = up ? Math.max(8, r.top - m.height - 4) : r.bottom + 4;
			placed = true;
		});
	}

	/** Renders the menu at the end of <body>, above every other floating
	 * control (no ancestor stacking context can cover it). */
	function portal(node: HTMLElement) {
		document.body.appendChild(node);
		return {
			destroy() {
				node.remove();
			}
		};
	}

	function select(id: string) {
		value = id;
		open = false;
	}

	function onDocDown(e: PointerEvent) {
		if (open && btn && !btn.contains(e.target as Node) && menuEl && !menuEl.contains(e.target as Node)) open = false;
	}
	$effect(() => {
		if (!open) return;
		const onKey = (e: KeyboardEvent) => {
			if (e.key === 'Escape') open = false;
		};
		document.addEventListener('pointerdown', onDocDown);
		window.addEventListener('keydown', onKey);
		return () => {
			document.removeEventListener('pointerdown', onDocDown);
			window.removeEventListener('keydown', onKey);
		};
	});
</script>

{#snippet svg(inside: string)}
	<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2">{@html inside}</svg>
{/snippet}

<div bind:this={btn} class="isp" class:open title={title || (current?.label ?? '')}>
	<button type="button" class="isp-main" aria-label={current?.label} onclick={cycle}>
		<span class="isp-icon">{@render svg(current?.icon ?? '')}</span>
		{#if titleInButton}<span class="isp-label-inline">{current?.label ?? ''}</span>{/if}
	</button>
	<button type="button" class="isp-arrow" aria-label={title || current?.label} aria-expanded={open} onclick={toggleMenu}
		>{@render svg('<path fill="currentColor" stroke="none" d="M5 9h14l-7 8z"/>')}</button
	>
</div>

{#if open}
	<div class="isp-menu" use:portal bind:this={menuEl} style="left:{menuPos.x}px; top:{menuPos.y}px; visibility:{placed ? 'visible' : 'hidden'};">
		{#if header}
			<div class="isp-header">{@render header()}</div>
		{/if}
		{#each options as opt (opt.id)}
			<button class="isp-item" class:on={opt.id === value} class:has-stroke={!!opt.preview} onclick={() => select(opt.id)} title={opt.preview ? opt.description : undefined} aria-label={compact && opt.preview ? opt.label : undefined}>
				<span class="isp-item-icon">{@render svg(opt.icon)}</span>
				<span class="isp-item-texts">
					{#if !(compact && opt.preview)}<span class="isp-item-label">{opt.label}</span>{/if}
					{#if opt.preview}
						<span class="isp-item-stroke" role="img" aria-label={opt.description} style="--stroke: url({opt.preview()})"></span>
					{:else}
						<span class="isp-item-desc">{opt.description}</span>
					{/if}
				</span>
				{#if opt.id === value}<span class="isp-check">✓</span>{/if}
			</button>
		{/each}
	</div>
{/if}
