<script lang="ts">
	// Layer: components. "Save changes?" before closing an image with unsaved
	// changes (Ctrl+W, Ctrl+F4, the tab's close button).
	import MovableDialog from '../common/MovableDialog.svelte';
	import { dialog, closeDialog, type CloseConfirmPayload } from '../../services/dialogService';

	const payload = $dialog.payload as CloseConfirmPayload | undefined;

	function save(): void {
		closeDialog();
		void payload?.onSave();
	}
	function discard(): void {
		closeDialog();
		payload?.onDiscard();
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

<MovableDialog title="Close Image" onClose={cancel} width={380}>
	<p class="cc-body">Save changes to “{payload?.docName}” before closing?</p>
	<p class="cc-hint">It is saved as a PNG. Without saving, the changes are lost.</p>

	{#snippet actions()}
		<button class="btn-secondary" onclick={cancel}>Cancel</button>
		<button class="btn-secondary" onclick={discard}>Don't Save</button>
		<button class="btn-primary" onclick={save}>Save</button>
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
		margin: 8px 0 0;
		font-size: 12px;
		color: var(--text-dim);
		line-height: 1.4;
	}
</style>
