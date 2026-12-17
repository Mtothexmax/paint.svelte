<script lang="ts">
	import { m } from '../../i18n';
	import './HistoryPanel.css';
	// Layer: components/panels. History panel — undoable step list with
	// click-to-travel (Paint.NET behaviour).
	import { onMount } from 'svelte';
	import { documentRegistry, RegistryEvents } from '../../core/document/registry';
	import { keymapVersion, withKeys } from '../../services/keymap';
	import { commands } from '../../services/commandRegistry';
	import { openDialog, type ConfirmPayload } from '../../services/dialogService';
	import { showNotice } from '../../state/ui';
	import { get } from 'svelte/store';
	import { discardFloatingMove, isFloatStep, moveTransformFloating } from '../../state/moveTransform';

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

	// Keep the current step visible: a new step (cursor at the end) as well
	// as undo / redo travelling up and down the list.
	$effect(() => {
		void labels.length;
		void cursor;
		if (!listEl) return;
		requestAnimationFrame(() => {
			const row = listEl?.querySelector<HTMLElement>('.history-row.on');
			if (!row) return;
			const top = row.offsetTop - listEl.offsetTop;
			const bottom = top + row.offsetHeight;
			if (top < listEl.scrollTop) listEl.scrollTop = top;
			else if (bottom > listEl.scrollTop + listEl.clientHeight) listEl.scrollTop = bottom - listEl.clientHeight;
		});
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
		// Travelling outside a floating transform's own steps first puts the
		// lifted pixels back (its steps sit at the top, so `i` stays valid).
		if (get(moveTransformFloating) && !(isFloatStep(h.entryAt(i)) || (i < h.cursor && isFloatStep(h.entryAt(i + 1))))) {
			discardFloatingMove();
		}
		while (h.cursor > i) h.undo();
		while (h.cursor < i) h.redo();
		documentRegistry.notifyChange(doc);
	}

	/** Reset All: back to the state before the first listed step, and the
	 * whole undo / redo history is dropped (asks first). */
	function resetAll() {
		const doc = documentRegistry.active;
		if (!doc || doc.history.length === 0) return;
		openDialog('confirm', {
			title: m.reset_all_2(),
			message: m.undo_every_step_of_and_clear_its_history({ doc: doc.name }),
			detail: m.the_image_goes_back_to_how_it_was_before_the(),
			confirmLabel: m.reset_all_2(),
			onConfirm: () => {
				if (documentRegistry.getById(doc.id) !== doc) return;
				const h = doc.history;
				while (h.canUndo) h.undo();
				h.clear();
				documentRegistry.notifyChange(doc);
				showNotice(m.history_reset());
			}
		} satisfies ConfirmPayload);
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
        <div class="panel-title">{m.history()}</div>
        <div class="flex gap-0.5">
            <button class="mini-btn" title={withKeys(m.undo(), 'edit.undo', $keymapVersion)} aria-label={m.undo()} disabled={!canUndo} onclick={() => commands.run('edit.undo')}>
                <svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">
                    <path d="M6 3.5L2.5 7 6 10.5" /><path d="M2.5 7h7a4 4 0 0 1 0 8H8" />
                </svg>
            </button>
            <button class="mini-btn" title={withKeys(m.redo(), 'edit.redo', $keymapVersion)} aria-label={m.redo()} disabled={!canRedo} onclick={() => commands.run('edit.redo')}>
                <svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">
                    <path d="M10 3.5L13.5 7 10 10.5" /><path d="M13.5 7h-7a4 4 0 0 0 0 8H8" />
                </svg>
            </button>
            <button class="mini-btn" title={m.reset_all_undo_every_step_and_clear_the()} aria-label={m.reset_all()} disabled={labels.length === 0} onclick={resetAll}>
                <svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">
                    <path d="M3 3v3.5h3.5" /><path d="M3.4 6.3A5.5 5.5 0 1 1 2.5 9" />
                </svg>
            </button>
        </div>
    </div>

    <div class="history-list flex-1 min-h-0 overflow-y-auto" bind:this={listEl}>
        {#if labels.length > 0}
            <button class="history-row history-baseline" class:on={cursor === -1} onclick={() => travel(-1)}>
                {m.initial()}
            </button>
            {#each labels as label, i (i)}
                <button class="history-row" class:on={i === cursor} onclick={() => travel(i)}>
                    {label}
                </button>
            {/each}
        {:else}
            <p class="panel-empty p-4 text-center text-sm text-neutral-400 italic">{m.nothing_to_undo_yet()}</p>
        {/if}
    </div>
</div>