<script lang="ts">
	import './HistoryPanel.css';
	// Layer: components/panels. History panel — undoable step list with
	// click-to-travel (Paint.NET behaviour).
	import { onMount } from 'svelte';
	import { documentRegistry, RegistryEvents } from '../../core/document/registry';
	import { commands } from '../../services/commandRegistry';

	let labels = $state<string[]>([]);
	let cursor = $state(-1);
	const canUndo = $derived(cursor >= 0);
	const canRedo = $derived(cursor < labels.length - 1);
	let unsubHist: (() => void) | null = null;
	let listEl: HTMLDivElement;

	function refresh() {
		const doc = documentRegistry.active;
		labels = doc ? doc.history.labels() : [];
		cursor = doc ? doc.history.cursor : -1;
	}

	// Auto-scroll to bottom when labels change (new items added)
	$effect(() => {
		const _ = labels.length;
		if (listEl) {
			requestAnimationFrame(() => {
				listEl.scrollTop = listEl.scrollHeight;
			});
		}
	});

	function attach() {
		unsubHist?.();
		const doc = documentRegistry.active;
		if (doc) unsubHist = doc.history.subscribe(() => refresh());
		else unsubHist = null;
		refresh();
	}

	function travel(i: number) {
		const doc = documentRegistry.active;
		if (!doc) return;
		const h = doc.history;
		while (h.cursor > i) h.undo();
		while (h.cursor < i) h.redo();
		documentRegistry.notifyChange(doc);
	}

	onMount(() => {
		const unsubs = [
			documentRegistry.events.on(RegistryEvents.opened, attach),
			documentRegistry.events.on(RegistryEvents.closed, attach),
			documentRegistry.events.on(RegistryEvents.active, attach)
		];
		attach();
		return () => {
			unsubs.forEach((u) => u());
			unsubHist?.();
		};
	});
</script>
<div class="panel-card flex h-[20vh] shrink-0 flex-col">
    <div class="panel-head flex items-center justify-between">
        <div class="panel-title">History</div>
        <div class="flex gap-0.5">
            <button class="mini-btn" title="Undo (Ctrl+Z)" aria-label="Undo" disabled={!canUndo} onclick={() => commands.run('edit.undo')}>
                <svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">
                    <path d="M6 3.5L2.5 7 6 10.5" /><path d="M2.5 7h7a4 4 0 0 1 0 8H8" />
                </svg>
            </button>
            <button class="mini-btn" title="Redo (Ctrl+Y)" aria-label="Redo" disabled={!canRedo} onclick={() => commands.run('edit.redo')}>
                <svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">
                    <path d="M10 3.5L13.5 7 10 10.5" /><path d="M13.5 7h-7a4 4 0 0 0 0 8H8" />
                </svg>
            </button>
        </div>
    </div>

    <div class="history-list flex-1 min-h-0 overflow-y-auto" bind:this={listEl}>
        {#if labels.length > 0}
            <button class="history-row history-baseline" class:on={cursor === -1} onclick={() => travel(-1)}>
                Initial
            </button>
            {#each labels as label, i (i)}
                <button class="history-row" class:on={i === cursor} onclick={() => travel(i)}>
                    {label}
                </button>
            {/each}
        {:else}
            <p class="panel-empty p-4 text-center text-sm text-neutral-400 italic">Nothing to undo yet.</p>
        {/if}
    </div>
</div>