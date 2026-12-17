<script lang="ts">
	// Canvas overlay for the text tool: the field the text is typed into, with
	// its drag handle, and texts whose layer is still being rendered.
	import { m } from '../../i18n';
	import { rgbaToCss } from '../../core/color';
	import { rendererReady } from '../../render/EditorRenderer';
	import { fontsVersion, syntheticBoldStroke } from '../../render/syntheticBold';
	import { ensureSystemFontLoaded } from '../../services/fonts';
	import {
		textAlign,
		textBold,
		textFontFamily,
		textFontSize,
		textItalic,
		textStrike,
		textUnderline
	} from '../../state/text';
	import { activeToolId, foregroundColor } from '../../state/ui';
	import type { TextDraft } from './textDraft.svelte';

	let { text }: { text: TextDraft } = $props();

	// The canvas frames the active text layer — only while the TEXT TOOL is
	// selected, and hidden while the editor sits on top of it.
	$effect(() => {
		const hide = !!text.draft || $activeToolId !== 'text';
		// The renderer may not exist yet on first run — apply once it does.
		void rendererReady.then((r) => r.setTextBoxSuppressed(hide));
	});
	// Activate the family in the background so the editor renders in it, also
	// when the family or B / I changes while typing.
	$effect(() => {
		if (text.draft) void ensureSystemFontLoaded($textFontFamily, { bold: $textBold, italic: $textItalic });
	});
	/** Outline that makes Bold visible in fonts without a bolder face. */
	const boldStroke = $derived.by(() => {
		void $fontsVersion;
		return syntheticBoldStroke($textFontFamily, $textFontSize, $textBold, $textItalic);
	});

	const zoom = $derived(text.view.shown.zoom);
	// Free typing: grow with the content instead of jailing it in a fixed box
	// (width follows the longest line, height the lines) — also when another
	// font or zoom changes the size of the lines.
	$effect(() => {
		void [text.value, zoom, text.draft?.imgX, text.draft?.imgY, boldStroke, $foregroundColor, $textFontFamily, $textFontSize];
		void [$textBold, $textItalic, $textAlign, $textUnderline, $textStrike];
		const el = text.area;
		if (!el) return;
		el.style.height = 'auto';
		el.style.height = `${el.scrollHeight}px`;
	});
</script>

{#each text.pending as pending (pending.id)}
	<!-- Committed text while its layer is still being rendered (font
	     loading); same geometry as the editor it came from. -->
	<div class="text-draft text-pending pointer-events-none absolute z-30" style={pending.style} aria-hidden="true">{pending.text}</div>
{/each}
{#if text.draft}
	{@const at = text.view.toScreen([{ x: text.draft.imgX, y: text.draft.imgY }])[0]}
	<div
		class="text-nub absolute z-40"
		style="left:{at.x - 5}px; top:{at.y - 5}px;"
		title={m.drag_to_move_the_text()}
		role="presentation"
		onpointerdown={(e) => text.dragHandle(e)}
	></div>
	<textarea
		bind:this={text.area}
		bind:value={text.value}
		class="text-draft select-text absolute z-30"
		style="left:{at.x}px; top:{at.y}px; color:{rgbaToCss($foregroundColor)}; font-family:'{$textFontFamily}', sans-serif; font-size:{$textFontSize * zoom}px; font-weight:{$textBold ? 'bold' : 'normal'}; -webkit-text-stroke:{boldStroke * zoom}px currentColor; font-style:{$textItalic ? 'italic' : 'normal'}; text-align:{$textAlign}; text-decoration:{$textUnderline && $textStrike ? 'underline line-through' : $textUnderline ? 'underline' : $textStrike ? 'line-through' : 'none'}; line-height:1;"
		rows={1}
		spellcheck={false}
		placeholder={m.type_here()}
		onkeydown={(e) => {
			if (e.key === 'Escape') {
				e.preventDefault();
				e.stopPropagation();
				text.cancel();
			} else if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
				e.preventDefault();
				e.stopPropagation();
				void text.commit();
			} else {
				e.stopPropagation();
			}
		}}
	></textarea>
{/if}
