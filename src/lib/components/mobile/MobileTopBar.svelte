<script lang="ts">
	// Layer: components/mobile. Phone top bar: menu, document switcher,
	// undo/redo and save/share. Replaces the menubar + tab tray.
	import { m } from '../../i18n';
	import { documents } from '../../state/documents';
	import { thumbnails } from '../../state/thumbnails';
	import { commands } from '../../services/commandRegistry';
	import { mobileSheet, toggleMobileSheet } from '../../state/mobile';

	const active = $derived($documents.docs.find((d) => d.id === $documents.activeId) ?? null);
	const index = $derived($documents.docs.findIndex((d) => d.id === $documents.activeId));
	const hasDoc = $derived(!!active);

	function run(id: string) {
		if (commands.isEnabled(id)) commands.run(id);
	}
</script>

<header class="m-top select-none">
	<button
		class="m-icon-btn"
		class:on={$mobileSheet === 'menu'}
		aria-label={m.menu()}
		title={m.menu()}
		onclick={() => toggleMobileSheet('menu')}>☰</button
	>
	<button
		class="m-doc"
		class:on={$mobileSheet === 'docs'}
		aria-label={m.open_images()}
		title={m.open_images()}
		onclick={() => toggleMobileSheet('docs')}
	>
		<span class="m-doc-thumb">
			{#if active && $thumbnails[active.id]}<img src={$thumbnails[active.id]} alt="" draggable="false" />{/if}
		</span>
		<span class="m-doc-name">{active ? `${active.name}${active.dirty ? '*' : ''}` : 'Paint'}</span>
		{#if $documents.docs.length}<span class="m-doc-count">{index + 1}/{$documents.docs.length} ▾</span>{/if}
	</button>
	<button class="m-icon-btn" aria-label={m.undo()} title={m.undo()} disabled={!hasDoc} onclick={() => run('edit.undo')}>↶</button>
	<button class="m-icon-btn" aria-label={m.redo()} title={m.redo()} disabled={!hasDoc} onclick={() => run('edit.redo')}>↷</button>
	<button
		class="m-icon-btn"
		class:on={$mobileSheet === 'save'}
		aria-label={m.save_and_share()}
		title={m.save_and_share()}
		disabled={!hasDoc}
		onclick={() => toggleMobileSheet('save')}>⤓</button
	>
</header>
