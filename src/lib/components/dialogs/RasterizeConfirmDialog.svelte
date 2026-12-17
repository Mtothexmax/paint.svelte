<script lang="ts">
	// Layer: components. Asks before rasterising a text layer so paint tools
	// can edit its pixels (the text becomes non-editable afterwards). Shown
	// only when the user actually clicks the canvas with a paint tool active.
	import { m } from '../../i18n';
	import MovableDialog from '../common/MovableDialog.svelte';
	import { dialog, closeDialog, type RasterizeConfirmPayload } from '../../services/dialogService';

	const payload = $dialog.payload as RasterizeConfirmPayload | undefined;

	function confirm(): void {
		try {
			payload?.onConfirm?.();
		} finally {
			closeDialog();
		}
	}
	function cancel(): void {
		closeDialog();
	}
</script>

<MovableDialog title={m.text_layer()} onClose={cancel} width={380}>
	<p class="rd-body">{m.do_you_want_to_rasterize_the_layer_first()}</p>
	<p class="rd-hint">{m.paint_tools_can_only_be_used_on_a_raster()}</p>

	{#snippet actions()}
		<button class="btn-secondary" onclick={cancel}>{m.cancel()}</button>
		<button class="btn-primary" onclick={confirm}>{m.yes_rasterize()}</button>
	{/snippet}
</MovableDialog>

<style>
	.rd-body {
		margin: 0;
		font-size: 13px;
		font-weight: 600;
		color: var(--text);
	}
	.rd-hint {
		margin: 8px 0 0;
		font-size: 12px;
		color: var(--text-dim);
		line-height: 1.4;
	}
</style>