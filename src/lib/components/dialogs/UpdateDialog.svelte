<script lang="ts">
	// Layer: components. "A new version is there": install it (Windows setup)
	// or open its download page.
	import { m } from '../../i18n';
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

<MovableDialog title={m.new_version()} onClose={close} width={400}>
	<p><b>Paint.svelte {update.version}</b> {m.is_available_you_have({ version: __APP_VERSION__ })}</p>
	{#if update.setup}
		<p class="up-note">{m.installing_closes_the_app_and_opens_it_again()}</p>
	{:else}
		<p class="up-note">{m.the_download_page_opens_in_your_browser()}</p>
	{/if}
	<p><a href={update.page} target="_blank" rel="noopener noreferrer">{m.whats_new()}</a></p>
	<div aria-live="polite">
		{#if busy}<p>{m.downloading()}</p>{/if}
		{#if error}
			<p class="error">{m.could_not_install_the_update({ error })}</p>
			<p><a href={update.page} target="_blank" rel="noopener noreferrer">{m.download_it_yourself()}</a></p>
		{/if}
	</div>

	{#snippet actions()}
		<button class="btn-secondary" disabled={busy} onclick={skip}>{m.skip_this_version()}</button>
		<button class="btn-secondary" disabled={busy} onclick={close}>{m.later()}</button>
		<button class="btn-primary" disabled={busy} onclick={install}>{update.setup ? m.install_now() : m.download_2()}</button>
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
