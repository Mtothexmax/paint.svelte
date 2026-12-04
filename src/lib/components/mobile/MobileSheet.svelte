<script lang="ts">
	// Layer: components/mobile. A bottom sheet: slides up over the canvas, a
	// tap on the canvas or a downward swipe on the grab handle closes it.
	import type { Snippet } from 'svelte';

	interface Props {
		open: boolean;
		title: string;
		onClose: () => void;
		/** Extra buttons on the right of the title row. */
		actions?: Snippet;
		children: Snippet;
		/** Taller sheet for content that needs room (layer effects). */
		tall?: boolean;
	}
	let { open, title, onClose, actions, children, tall = false }: Props = $props();

	let dragStartY: number | null = null;
	let dragDy = $state(0);

	function onGrabDown(e: PointerEvent) {
		dragStartY = e.clientY;
		dragDy = 0;
		(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
	}
	function onGrabMove(e: PointerEvent) {
		if (dragStartY === null) return;
		dragDy = Math.max(0, e.clientY - dragStartY);
	}
	function onGrabUp() {
		if (dragStartY === null) return;
		if (dragDy > 60) onClose();
		dragStartY = null;
		dragDy = 0;
	}
</script>

<!-- No scrim: the canvas above the sheet stays visible and live (pan/zoom;
     a tap on it closes the sheet — see EditorCanvas). -->
<section
	class="m-sheet"
	class:on={open}
	class:tall
	aria-hidden={!open}
	inert={!open}
	style={dragDy ? `transform: translateY(${dragDy}px); transition: none;` : ''}
>
	<div
		class="m-grab"
		role="presentation"
		onpointerdown={onGrabDown}
		onpointermove={onGrabMove}
		onpointerup={onGrabUp}
		onpointercancel={onGrabUp}
	>
		<span></span>
	</div>
	<div class="m-sheet-head">
		<h3>{title}</h3>
		{#if actions}<div class="m-sheet-actions">{@render actions()}</div>{/if}
		<button class="m-small-btn" aria-label="Close" onclick={onClose}>✕</button>
	</div>
	<div class="m-sheet-body">
		{#if open}{@render children()}{/if}
	</div>
</section>
