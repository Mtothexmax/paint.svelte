<script lang="ts">
	// Layer: components. Update Selection: expand (dilate) or shrink (erode)
	// the current selection by a number of pixels, previewed live on the
	// canvas (marching ants). Cancel puts the selection back as it was.
	import { onDestroy } from 'svelte';
	import MovableDialog from '../common/MovableDialog.svelte';
	import FilterSlider from '../common/FilterSlider.svelte';
	import SegButton from '../common/SegButton.svelte';
	import { closeDialog } from '../../services/dialogService';
	import { beginSelectionMorph } from '../../services/selectionMorphService';

	const morph = beginSelectionMorph();
	let direction = $state<'expand' | 'shrink'>('expand');
	let amount = $state(5);
	let done = false;

	$effect(() => {
		const signed = direction === 'expand' ? amount : -amount;
		void morph?.preview(signed);
	});

	function finish(apply: boolean): void {
		if (done) return;
		done = true;
		if (apply) morph?.apply();
		else morph?.cancel();
		closeDialog();
	}
	onDestroy(() => finish(false));

	function onKey(e: KeyboardEvent): void {
		if (e.key === 'Enter' && !(e.target instanceof HTMLInputElement)) {
			e.preventDefault();
			finish(true);
		}
	}
</script>

<svelte:window onkeydown={onKey} />

<MovableDialog title="Update Selection" onClose={() => finish(false)} width={340}>
	{#if morph}
		<div class="us-seg seg" role="group" aria-label="Direction">
			<SegButton on={direction === 'expand'} onclick={() => (direction = 'expand')} label="Expand" title="Grow the selection outward" />
			<SegButton on={direction === 'shrink'} onclick={() => (direction = 'shrink')} label="Shrink" title="Pull the selection inward" />
		</div>
		<FilterSlider label="Amount" min={1} max={200} step={1} default={5} unit=" px" bind:value={amount} />
	{:else}
		<p class="us-empty">Select an area first.</p>
	{/if}

	{#snippet actions()}
		<button class="btn-secondary" onclick={() => finish(false)}>Cancel</button>
		<button class="btn-primary" disabled={!morph} onclick={() => finish(true)}>OK</button>
	{/snippet}
</MovableDialog>

<style>
	.us-seg {
		margin-bottom: 10px;
	}
	.us-empty {
		margin: 0;
		font-size: 12px;
		color: var(--text-dim);
	}
</style>
