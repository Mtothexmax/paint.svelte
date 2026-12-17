<script lang="ts">
	// Layer: components. Foreground/background swatches. Clicking a swatch opens
	// the full color-picker mode (the canvas/panels are replaced by the picker).
	// Right-click shows a small Copy/Paste menu.
	import { m } from '../../i18n';
	import { get } from 'svelte/store';
	import { rgbaToCss, rgbaToHex, parseColorText, type RGBA } from '../../core/color';
	import {
		foregroundColor,
		backgroundColor,
		swapColors,
		resetColors,
		showNotice,
		toggleColorPicker,
		type ColorTarget
	} from '../../state/ui';
	import { openMenu } from '../../state/contextMenu';

	const storeOf = (slot: ColorTarget) => (slot === 'fg' ? foregroundColor : backgroundColor);
	const labelOf = (slot: ColorTarget) => (slot === 'fg' ? m.foreground_colour() : m.background_colour());

	// --- right-click Copy / Paste ---
	function copyColor(slot: ColorTarget) {
		const hex = rgbaToHex(get(storeOf(slot)));
		navigator.clipboard
			.writeText(hex)
			.then(() => showNotice(m.copied({ hex })))
			.catch(() => showNotice(m.could_not_copy_to_clipboard(), 'error'));
	}
	async function pasteColor(slot: ColorTarget) {
		let text: string;
		try {
			text = await navigator.clipboard.readText();
		} catch {
			showNotice(m.clipboard_is_not_accessible(), 'error');
			return;
		}
		const parsed = parseColorText(text);
		if (!parsed) {
			showNotice(m.could_not_parse_as_a_colour({ text: text.slice(0, 30) }), 'error');
			return;
		}
		storeOf(slot).update((cur) => (parsed.hasAlpha ? { ...parsed.color } : { ...parsed.color, a: cur.a }));
		showNotice(m.pasted({ color: rgbaToHex(parsed.color) }));
	}
	function openFor(e: MouseEvent, slot: ColorTarget) {
		e.preventDefault();
		e.stopPropagation();
		openMenu(e.clientX, e.clientY, [
			{ type: 'action', label: m.copy(), shortcut: 'hex', action: () => copyColor(slot) },
			{ type: 'action', label: m.paste(), action: () => void pasteColor(slot) }
		]);
	}
</script>

	<div class="flex h-full items-center gap-2 pl-0 pr-2 select-none">
	<div class="color-stack">
		<button
			class="cs cs-bg"
			title={m.background_colour_click_to_edit_right_click()}
			onclick={() => toggleColorPicker('bg')}
			oncontextmenu={(e) => openFor(e, 'bg')}
		>
			<span class="cs-fill" style="background-color:{rgbaToCss($backgroundColor)};"></span>
		</button>
		<!-- Sits between the two swatches it swaps, rather than off to the side. -->
		<button class="cs-swap" title={m.swap_colours_x()} aria-label={m.swap_colours()} onclick={swapColors}>⇄</button>
		<button
			class="cs cs-fg"
			title={m.foreground_colour_click_to_edit_right_click()}
			onclick={() => toggleColorPicker('fg')}
			oncontextmenu={(e) => openFor(e, 'fg')}
		>
			<span class="cs-fill" style="background-color:{rgbaToCss($foregroundColor)};"></span>
		</button>
	</div>
	<!-- Reset. The icon IS the preview: the default colour pair (black over
	     white), Paint.NET style — a glyph would say nothing about what it
	     resets to. -->
	<button
		class="cs-reset"
		title={m.reset_to_black_and_white_d()}
		aria-label={m.reset_colours_to_black_and_white()}
		onclick={resetColors}
	>
		<span class="cs-reset-bg" aria-hidden="true"></span>
		<span class="cs-reset-fg" aria-hidden="true"></span>
	</button>
</div>
