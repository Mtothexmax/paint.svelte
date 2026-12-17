<script lang="ts">
	// Layer: components. Update Selection: expand (dilate) or shrink (erode)
	// the current selection by a number of pixels, previewed live on the
	// canvas (marching ants). Cancel puts the selection back as it was.
	import { m } from '../../i18n';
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

<MovableDialog title={m.update_selection()} onClose={() => finish(false)} width={340}>
	{#if morph}
		<div class="us-seg seg" role="group" aria-label={m.direction()}>
			<SegButton on={direction === 'expand'} onclick={() => (direction = 'expand')} label={m.expand()} title={m.grow_the_selection_outward()} />
			<SegButton on={direction === 'shrink'} onclick={() => (direction = 'shrink')} label={m.shrink()} title={m.pull_the_selection_inward()} />
		</div>
		<FilterSlider label={m.amount()} min={1} max={200} step={1} default={5} unit=" px" bind:value={amount} />
	{:else}
		<p class="us-empty">{m.select_an_area_first()}</p>
	{/if}

	{#snippet actions()}
		<button class="btn-secondary" onclick={() => finish(false)}>{m.cancel()}</button>
		<button class="btn-primary" disabled={!morph} onclick={() => finish(true)}>{m.ok()}</button>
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
