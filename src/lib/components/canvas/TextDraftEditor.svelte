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
	import { isMobile } from '../../state/mobile';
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
	/** Keeps taps in the big phone field away from the canvas tools (a native
	 * listener: Svelte's delegated handlers run only after the canvas saw it). */
	function ownPointers(el: HTMLElement) {
		const stop = (e: Event) => e.stopPropagation();
		el.addEventListener('pointerdown', stop);
		// Fill the part of the screen the on-screen keyboard leaves free, so
		// Insert and Discard stay above it (the layout viewport keeps its
		// height when the keyboard opens; only the visual viewport shrinks).
		const vv = window.visualViewport;
		const fit = () => {
			if (!vv) return;
			el.style.top = `${vv.offsetTop}px`;
			el.style.height = `${vv.height}px`;
		};
		fit();
		vv?.addEventListener('resize', fit);
		vv?.addEventListener('scroll', fit);
		return {
			destroy: () => {
				el.removeEventListener('pointerdown', stop);
				vv?.removeEventListener('resize', fit);
				vv?.removeEventListener('scroll', fit);
			}
		};
	}
	/** Puts the caret at the end of the big phone field as it opens, so the
	 * keyboard comes up right away. */
	function focusEnd(el: HTMLTextAreaElement): void {
		el.focus();
		el.setSelectionRange(el.value.length, el.value.length);
	}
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
		readonly={$isMobile}
		inputmode={$isMobile ? 'none' : undefined}
		onclick={() => {
			if ($isMobile && !text.sheet) text.openSheet();
		}}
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
	{#if text.sheet}
		<!-- Phone: the big field the text is typed in (see TextDraft.sheet). -->
		<div class="text-sheet" role="dialog" tabindex="-1" aria-label={m.type_the_text_then_insert()} use:ownPointers>
			<textarea
				use:focusEnd
				bind:value={text.value}
				class="text-sheet-field"
				style="font-family:'{$textFontFamily}', sans-serif; font-weight:{$textBold ? 'bold' : 'normal'}; font-style:{$textItalic ? 'italic' : 'normal'}; text-align:{$textAlign};"
				placeholder={m.type_here()}
				aria-label={m.type_here()}
				onkeydown={(e) => e.stopPropagation()}
			></textarea>
			<div class="text-sheet-buttons">
				<button type="button" class="text-sheet-discard" onclick={() => text.sheetDiscard()}>{m.discard()}</button>
				<button type="button" class="text-sheet-insert" onclick={() => text.sheetInsert()}>{m.insert()}</button>
			</div>
		</div>
	{/if}
{/if}

<style>
	.text-sheet {
		position: fixed;
		left: 0;
		right: 0;
		top: 0;
		height: 100dvh;
		box-sizing: border-box;
		z-index: 1000;
		display: flex;
		flex-direction: column;
		gap: 8px;
		padding: 10px;
		background: var(--panel, #1f1f23);
		border-bottom: 1px solid var(--line);
		box-shadow: 0 4px 16px rgba(0, 0, 0, 0.45);
	}
	.text-sheet-field {
		width: 100%;
		flex: 1;
		min-height: 48px;
		resize: none;
		padding: 10px;
		font-size: 20px;
		line-height: 1.3;
		color: var(--text, #eee);
		background: var(--well);
		border: 1px solid var(--line-strong);
		border-radius: 8px;
		outline: none;
	}
	.text-sheet-field:focus {
		border-color: var(--accent);
	}
	.text-sheet-buttons {
		display: flex;
		gap: 10px;
	}
	.text-sheet-buttons button {
		flex: 1;
		min-height: 44px;
		font-size: 16px;
		border-radius: 8px;
		border: 1px solid var(--line-strong);
		color: var(--text, #eee);
		background: transparent;
	}
	.text-sheet-insert {
		background: var(--accent) !important;
		border-color: var(--accent) !important;
		color: #fff !important;
		font-weight: 600;
	}
</style>
