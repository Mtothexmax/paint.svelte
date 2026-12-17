<script lang="ts">
	// Layer: components. Generic "are you sure?" question: title, message, a
	// confirm button (Enter) and Cancel (Escape / close).
	import { m } from '../../i18n';
	import MovableDialog from '../common/MovableDialog.svelte';
	import { dialog, closeDialog, type ConfirmPayload } from '../../services/dialogService';

	const payload = $dialog.payload as ConfirmPayload;

	function confirm(): void {
		closeDialog();
		void payload.onConfirm();
	}
	function secondary(): void {
		closeDialog();
		void payload.onSecondary?.();
	}
	function onKey(e: KeyboardEvent): void {
		if (e.key === 'Enter') {
			e.preventDefault();
			confirm();
		}
	}
</script>

<svelte:window onkeydown={onKey} />

<MovableDialog title={payload.title} onClose={closeDialog} width={400}>
	<p class="cf-body">{payload.message}</p>
	{#if payload.detail}<p class="cf-hint">{payload.detail}</p>{/if}

	{#snippet actions()}
		<button class="btn-secondary" onclick={closeDialog}>{m.cancel()}</button>
		{#if payload.secondaryLabel}
			<button class="btn-secondary" onclick={secondary}>{payload.secondaryLabel}</button>
		{/if}
		<button class="btn-primary" onclick={confirm}>{payload.confirmLabel}</button>
	{/snippet}
</MovableDialog>

<style>
	.cf-body {
		margin: 0;
		font-size: 13px;
		font-weight: 600;
		color: var(--text);
		overflow-wrap: anywhere;
	}
	.cf-hint {
		margin: 8px 0 0;
		font-size: 12px;
		color: var(--text-dim);
		line-height: 1.4;
	}
</style>
