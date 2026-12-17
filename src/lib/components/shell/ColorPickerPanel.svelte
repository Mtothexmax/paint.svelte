<script lang="ts">
	// Layer: components. Full color-picker mode — the shared ColorPicker
	// wired to the foreground/background slot stores, plus the mode chrome
	// (fg/bg segment, copy, Done, Esc).
	import { m } from '../../i18n';
	import { untrack } from 'svelte';
	import { rgbaToHex, type RGBA } from '../../core/color';
	import ColorPicker from '../common/ColorPicker.svelte';
	import ColorSwatchPair from '../common/ColorSwatchPair.svelte';
	import {
		colorPicker,
		foregroundColor,
		backgroundColor,
		openColorPicker,
		closeColorPicker,
		swapColors,
		type ColorTarget
	} from '../../state/ui';
	import { showNotice } from '../../state/ui';
	import { isMobile } from '../../state/mobile';

	const slotOf = (s: ColorTarget) => (s === 'fg' ? foregroundColor : backgroundColor);
	const labelOf = (s: ColorTarget) => (s === 'fg' ? m.foreground_2() : m.background_2());

	// Local mirror of the active slot. Synced from the slot (guarded compare
	// so our own pushes can't ping-pong); pushed back on every pick.
	let color = $state<RGBA>({ r: 0, g: 0, b: 0, a: 255 });

	$effect(() => {
		const target = $colorPicker?.target;
		if (!target) return;
		const c = target === 'fg' ? $foregroundColor : $backgroundColor; // also after a swap
		untrack(() => {
			if (c.r !== color.r || c.g !== color.g || c.b !== color.b || c.a !== color.a) color = { ...c };
		});
	});

	function pushToSlot(c: RGBA) {
		const target = $colorPicker?.target;
		if (target) slotOf(target).set({ ...c });
	}

	function copyCurrent() {
		const hex = rgbaToHex(color);
		navigator.clipboard
			.writeText(hex)
			.then(() => showNotice(m.copied({ hex })))
			.catch(() => showNotice(m.could_not_copy_to_clipboard(), 'error'));
	}

	// Esc closes
	$effect(() => {
		if (!$colorPicker) return;
		const onKey = (e: KeyboardEvent) => {
			if (e.key === 'Escape') closeColorPicker();
		};
		window.addEventListener('keydown', onKey);
		return () => window.removeEventListener('keydown', onKey);
	});
</script>

{#snippet bar()}
	<div class="color-mode-head" class:bottom={$isMobile}>
		<!-- The same fg/bg pair as the tool bar: tap a square to edit it. -->
		<ColorSwatchPair size={40} active={$colorPicker?.target ?? null} onpick={openColorPicker} />
		<button class="mini-btn color-mode-swap" title={m.swap_colours_x()} aria-label={m.swap_colours()} onclick={swapColors}>⇄</button>
		<span class="color-mode-title">{labelOf($colorPicker?.target ?? 'fg')}</span>
		<button class="mini-btn" title={m.copy_colour()} onclick={copyCurrent}>{m.copy_2()}</button>
		<button class="btn-primary color-mode-done" onclick={() => closeColorPicker()}>{m.done_2()}</button>
	</div>
{/snippet}

<div class="color-mode" role="presentation" oncontextmenu={(e) => e.preventDefault()}>
	{#if !$isMobile}{@render bar()}{/if}

	{#if $colorPicker}
		<ColorPicker bind:value={color} oninput={pushToSlot} />
	{/if}

	<!-- On a phone within reach of the thumb. -->
	{#if $isMobile}{@render bar()}{/if}
</div>
