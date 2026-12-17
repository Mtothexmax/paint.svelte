<script lang="ts">
	// Layer: components. "A new version is there": install it (Windows setup)
	// or open its download page.
	import MovableDialog from '../common/MovableDialog.svelte';
	import { closeDialog, dialog } from '../../services/dialogService';
	import { persistSession } from '../../services/sessionService';
	import { skipVersion, type Update } from '../../services/updateService';
	import { installUpdate, openLink } from '../../platform/updates';

	const update = $dialog.payload as Update;
	let busy = $state(false);
	let error = $state('');

	async function install(): Promise<void> {
		if (!update.setup) {
			openLink(update.page);
			closeDialog();
			return;
		}
		busy = true;
		error = '';
		try {
			await persistSession();
			await installUpdate(update.setup.url, update.setup.checksum);
		} catch (err) {
			error = err instanceof Error ? err.message : String(err);
			busy = false;
		}
	}
	function skip(): void {
		skipVersion(update.version);
		closeDialog();
	}
	const close = () => {
		if (!busy) closeDialog();
	};
</script>

<MovableDialog title="New version" onClose={close} width={400}>
	<p><b>Paint.svelte {update.version}</b> is available. You have {__APP_VERSION__}.</p>
	{#if update.setup}
		<p class="up-note">Installing closes the app and opens it again. Your open images come back, their undo history does not.</p>
	{:else}
		<p class="up-note">The download page opens in your browser.</p>
	{/if}
	<p><a href={update.page} target="_blank" rel="noopener noreferrer">What's new</a></p>
	<div aria-live="polite">
		{#if busy}<p>Downloading…</p>{/if}
		{#if error}
			<p class="error">Could not install the update: {error}</p>
			<p><a href={update.page} target="_blank" rel="noopener noreferrer">Download it yourself</a></p>
		{/if}
	</div>

	{#snippet actions()}
		<button class="btn-secondary" disabled={busy} onclick={skip}>Skip this version</button>
		<button class="btn-secondary" disabled={busy} onclick={close}>Later</button>
		<button class="btn-primary" disabled={busy} onclick={install}>{update.setup ? 'Install now' : 'Download'}</button>
	{/snippet}
</MovableDialog>

<style>
	p {
		margin: 0 0 10px;
		font-size: 13px;
	}
	.up-note {
		color: #9aa0aa;
	}
	.error {
		color: #ff9a9a;
	}
	a {
		color: var(--accent-text);
	}
</style>
