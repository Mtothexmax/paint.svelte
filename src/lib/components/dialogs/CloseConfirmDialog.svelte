<script lang="ts">
	// Layer: components. "Save changes?" before closing an image with unsaved
	// changes (Ctrl+W, Ctrl+F4, the tab's close button). Shows the image being
	// closed large, and the other open images beside it, so it is clear which
	// one is meant. "Close All Without Saving" closes every open image.
	import { m } from '../../i18n';
	import MovableDialog from '../common/MovableDialog.svelte';
	import { dialog, closeDialog, type CloseConfirmPayload } from '../../services/dialogService';
	import { documents } from '../../state/documents';
	import { documentRegistry } from '../../core/document/registry';
	import { getEditorRenderer, hasEditorRenderer } from '../../render/EditorRenderer';
	import { renderThumbnail } from '../../render/thumbnail';

	const payload = $dialog.payload as CloseConfirmPayload | undefined;

	// Big on a PC, fits a phone.
	const width = Math.max(300, Math.min(760, (typeof window === 'undefined' ? 760 : window.innerWidth) - 24));
	const previewSize = Math.min(520, width - 40);

	/** Renders a document preview (whole image, transparency kept). */
	function preview(id: string, size: number): string | null {
		const doc = documentRegistry.getById(id);
		if (!doc || !hasEditorRenderer()) return null;
		try {
			return renderThumbnail(getEditorRenderer(), doc, size)?.toDataURL('image/png') ?? null;
		} catch {
			return null;
		}
	}

	const main = payload ? preview(payload.docId, previewSize) : null;
	const others = $documents.docs.map((d) => ({
		id: d.id,
		name: d.name,
		dirty: d.dirty,
		current: d.id === payload?.docId,
		url: preview(d.id, 120)
	}));
	const unsavedCount = others.filter((d) => d.dirty).length;
	// The buttons must stay on screen: the preview gets what the text, the
	// strip of other images and the buttons leave of the window height.
	const viewH = typeof window === 'undefined' ? 800 : window.innerHeight;
	const previewH = Math.round(Math.max(120, Math.min(previewSize * 0.62, viewH - (others.length > 1 ? 420 : 280))));

	function save(): void {
		closeDialog();
		void payload?.onSave();
	}
	function discard(): void {
		closeDialog();
		payload?.onDiscard();
	}
	function discardAll(): void {
		closeDialog();
		payload?.onDiscardAll();
	}
	function cancel(): void {
		closeDialog();
	}
	// Enter = Save, like the highlighted button.
	function onKey(e: KeyboardEvent): void {
		if (e.key === 'Enter') {
			e.preventDefault();
			save();
		}
	}
</script>

<svelte:window onkeydown={onKey} />

<MovableDialog title={m.close_image()} onClose={cancel} {width}>
	<p class="cc-body">{m.save_changes_to_before_closing({ docName: payload?.docName ?? '' })}</p>
	<p class="cc-hint">{m.it_is_saved_as_a_png_without_saving_the()}</p>

	<div class="cc-preview checkerboard" style="height:{previewH}px">
		{#if main}
			<img src={main} alt={payload?.docName ?? ''} draggable="false" />
		{/if}
	</div>

	{#if others.length > 1}
		<div class="cc-strip-label">
			{m.open_images_with_unsaved_changes({ unsavedCount })}
		</div>
		<div class="cc-strip">
			{#each others as d (d.id)}
				<div class="cc-tile" class:current={d.current} title={d.name}>
					<div class="cc-tile-img checkerboard">
						{#if d.url}<img src={d.url} alt="" draggable="false" />{/if}
					</div>
					<span class="cc-tile-name">{#if d.dirty}<span class="cc-dot" aria-label={m.unsaved()}>●</span>{/if}{d.name}</span>
				</div>
			{/each}
		</div>
	{/if}

	{#snippet footerLeft()}
		{#if others.length > 1}
			<button class="btn-secondary cc-danger" onclick={discardAll} title={m.close_every_open_image_unsaved_changes_are()}>
				{width < 560 ? m.close_all() : m.close_all_without_saving()}
			</button>
		{/if}
	{/snippet}

	{#snippet actions()}
		<button class="btn-secondary" onclick={cancel}>{m.cancel()}</button>
		<button class="btn-secondary" onclick={discard}>{m.dont_save()}</button>
		<button class="btn-primary" onclick={save}>{m.save()}</button>
	{/snippet}
</MovableDialog>

<style>
	.cc-body {
		margin: 0;
		font-size: 13px;
		font-weight: 600;
		color: var(--text);
		overflow-wrap: anywhere;
	}
	.cc-hint {
		margin: 6px 0 0;
		font-size: 12px;
		color: var(--text-dim);
		line-height: 1.4;
	}
	.checkerboard {
		background-color: #2a2d31;
		background-image: repeating-conic-gradient(#3a3e43 0% 25%, #2a2d31 0% 50%);
		background-size: 16px 16px;
	}
	.cc-preview {
		margin-top: 12px;
		display: flex;
		align-items: center;
		justify-content: center;
		border-radius: 8px;
		border: 1px solid var(--border);
		overflow: hidden;
	}
	.cc-preview img {
		max-width: 100%;
		max-height: 100%;
		object-fit: contain;
		image-rendering: auto;
	}
	.cc-strip-label {
		margin: 12px 0 6px;
		font-size: 11px;
		color: var(--text-dim);
	}
	.cc-strip {
		display: flex;
		gap: 8px;
		overflow-x: auto;
		padding-bottom: 4px;
	}
	.cc-tile {
		flex: 0 0 auto;
		width: 96px;
		display: flex;
		flex-direction: column;
		gap: 4px;
		padding: 4px;
		border-radius: 8px;
		border: 1px solid var(--border);
		opacity: 0.75;
	}
	.cc-tile.current {
		opacity: 1;
		border-color: var(--accent);
		box-shadow: 0 0 0 1px var(--accent);
	}
	.cc-tile-img {
		height: 64px;
		display: flex;
		align-items: center;
		justify-content: center;
		border-radius: 5px;
		overflow: hidden;
	}
	.cc-tile-img img {
		max-width: 100%;
		max-height: 100%;
		object-fit: contain;
	}
	.cc-tile-name {
		font-size: 11px;
		color: var(--text);
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.cc-dot {
		color: var(--accent);
		margin-right: 3px;
		font-size: 9px;
	}
	.cc-danger {
		color: #ff8a80;
	}
</style>
