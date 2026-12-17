<script lang="ts">
	// Layer: components/mobile. A bottom sheet: slides up over the canvas, a
	// tap on the canvas or a downward swipe closes it (on the header zone
	// anywhere, on the content when it is scrolled to the top).
	import { m } from '../../i18n';
	import type { Snippet } from 'svelte';

	interface Props {
		open: boolean;
		title: string;
		onClose: () => void;
		/** Extra buttons on the right of the title row. */
		actions?: Snippet;
		/** Replaces the title text (e.g. a search field). */
		head?: Snippet;
		children: Snippet;
		/** Taller sheet for content that needs room (layer effects). */
		tall?: boolean;
		/** No title row: the content brings its own header (desktop panels);
		 * the close button sits at the right end of that. */
		headless?: boolean;
	}
	let { open, title, onClose, actions, head, children, tall = false, headless = false }: Props = $props();

	let dragStartY: number | null = null;
	let dragDy = $state(0);
	let bodyEl: HTMLDivElement | undefined = $state();

	// --- grab handle: mouse / pen (and touch on the handle itself) ----------
	function onGrabDown(e: PointerEvent) {
		if (e.pointerType === 'touch') return; // touch is handled below for the whole sheet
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

	// --- swipe down anywhere on the sheet (touch) -----------------------------
	// A touch becomes a sheet swipe once it clearly moves DOWN (more vertical
	// than horizontal) and either started in the header zone (handle, title /
	// search row, a panel's header row) or the sheet content is scrolled to the
	// top — like native bottom sheets. Sliders, text fields and horizontal
	// gestures are never taken over; taps stay taps.
	const HEADER_ZONE = '.m-grab, .m-sheet-head, .panel-head, .panel-title, .m-chips';
	const NEVER = 'input, select, textarea, [role="slider"], [contenteditable="true"]';
	let touch: { x: number; y: number; header: boolean; active: boolean; dead: boolean } | null = null;

	function onTouchStart(e: TouchEvent) {
		if (e.touches.length !== 1) {
			touch = null;
			return;
		}
		const t = e.touches[0];
		const target = e.target as Element;
		if (target.closest(NEVER)) {
			touch = null;
			return;
		}
		touch = { x: t.clientX, y: t.clientY, header: !!target.closest(HEADER_ZONE), active: false, dead: false };
	}
	function onTouchMove(e: TouchEvent) {
		if (!touch || touch.dead || e.touches.length !== 1) return;
		const t = e.touches[0];
		const dx = t.clientX - touch.x;
		const dy = t.clientY - touch.y;
		if (!touch.active) {
			if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return; // still a tap
			const atTop = !bodyEl || bodyEl.scrollTop <= 0;
			if (dy > 0 && dy > Math.abs(dx) * 1.2 && (touch.header || atTop)) {
				touch.active = true;
				touch.y = t.clientY; // start the sheet from here: no jump
			} else {
				touch.dead = true; // scroll / horizontal gesture: leave it alone
				return;
			}
		}
		if (e.cancelable) e.preventDefault(); // we own this gesture: no scrolling
		dragDy = Math.max(0, t.clientY - touch.y);
	}
	function onTouchEnd() {
		if (touch?.active) {
			if (dragDy > 60) onClose();
			dragDy = 0;
		}
		touch = null;
	}

	// Non-passive touchmove so preventDefault can stop the content scrolling.
	function swipeable(node: HTMLElement) {
		node.addEventListener('touchstart', onTouchStart, { passive: true });
		node.addEventListener('touchmove', onTouchMove, { passive: false });
		node.addEventListener('touchend', onTouchEnd);
		node.addEventListener('touchcancel', onTouchEnd);
		return {
			destroy() {
				node.removeEventListener('touchstart', onTouchStart);
				node.removeEventListener('touchmove', onTouchMove);
				node.removeEventListener('touchend', onTouchEnd);
				node.removeEventListener('touchcancel', onTouchEnd);
			}
		};
	}
</script>

<!-- No scrim: the canvas above the sheet stays visible and live (pan/zoom;
     a tap on it closes the sheet — see EditorCanvas). -->
<section
	class="m-sheet"
	class:on={open}
	class:tall
	class:headless
	aria-hidden={!open}
	inert={!open}
	style={dragDy ? `transform: translateY(${dragDy}px); transition: none;` : ''}
	use:swipeable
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
	{#if !headless}<div class="m-sheet-head">
		{#if head}<div class="m-sheet-headslot">{@render head()}</div>{:else}<h3>{title}</h3>{/if}
		{#if actions}<div class="m-sheet-actions">{@render actions()}</div>{/if}
		<button class="m-small-btn" aria-label={m.close()} onclick={onClose}>✕</button>
	</div>{:else}
		<button class="m-small-btn m-sheet-x" aria-label={m.close()} onclick={onClose}>✕</button>
	{/if}
	<div class="m-sheet-body" bind:this={bodyEl}>
		{#if open}{@render children()}{/if}
	</div>
</section>
