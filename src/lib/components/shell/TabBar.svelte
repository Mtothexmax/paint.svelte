<script lang="ts">
	import { m } from '../../i18n';
	import './TabBar.css';
	// Layer: components. Floating document switcher: one small cell per open
	// image showing a thumbnail + a tiny filename. Horizontally scrollable.
	import { documents } from '../../state/documents';
	import { thumbnails } from '../../state/thumbnails';
	import { switchToDocument, closeDocument } from '../../services/fileService';

	let tray: HTMLDivElement | undefined = $state();

	/** A plain mouse wheel scrolls the single tab row sideways. */
	function onWheel(e: WheelEvent): void {
		if (!tray || tray.scrollWidth <= tray.clientWidth) return;
		if (Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return; // touchpad sideways swipe: native
		e.preventDefault();
		tray.scrollLeft += e.deltaY;
	}

	// Svelte attaches `onwheel` passively; preventDefault needs a real listener.
	$effect(() => {
		const el = tray;
		if (!el) return;
		el.addEventListener('wheel', onWheel, { passive: false });
		return () => el.removeEventListener('wheel', onWheel);
	});

	/** Keeps the active tab in view (switching, opening a new image). */
	$effect(() => {
		const id = $documents.activeId;
		if (!tray || !id) return;
		const tab = tray.querySelector<HTMLElement>(`[data-doc-id="${id}"]`);
		if (!tab) return;
		// Scroll only the tray: scrollIntoView would also scroll the
		// overflow-hidden app shell and shift the whole UI sideways.
		const t = tab.getBoundingClientRect();
		const r = tray.getBoundingClientRect();
		if (t.left < r.left) tray.scrollLeft -= r.left - t.left;
		else if (t.right > r.right) tray.scrollLeft += t.right - r.right;
	});
</script>

	<div class="fltab-tray select-none" bind:this={tray}>
	{#each $documents.docs as doc (doc.id)}
		<button
			class="fltab"
			class:active={doc.id === $documents.activeId}
			data-doc-id={doc.id}
			title={doc.name}
			onclick={() => switchToDocument(doc.id)}
			onauxclick={(e) => e.button === 1 && closeDocument(doc.id)}
		>
			<span class="fltab-thumb">
				{#if $thumbnails[doc.id]}
					<img src={$thumbnails[doc.id]} alt="" draggable="false" />
				{:else}
					<span class="fltab-noimg">🖼️</span>
				{/if}
			</span>
			<span class="fltab-name">{doc.name}{doc.dirty ? '*' : ''}</span>
			<span
				class="fltab-close"
				role="button"
				aria-label={m.close_2({ doc: doc.name })}
				tabindex="-1"
				onclick={(e) => {
					e.stopPropagation();
					closeDocument(doc.id);
				}}
				onkeydown={(e) => {
					if (e.key !== 'Enter' && e.key !== ' ') return;
					e.preventDefault();
					e.stopPropagation();
					closeDocument(doc.id);
				}}
			>
				<!-- drawn, not the × glyph: the font puts that below centre -->
				<svg viewBox="0 0 10 10" width="8" height="8" aria-hidden="true">
					<path d="M1.5 1.5l7 7M8.5 1.5l-7 7" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" />
				</svg>
			</span>
		</button>
	{/each}
</div>
