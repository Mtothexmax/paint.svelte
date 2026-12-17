<script lang="ts">
	// Layer: components/mobile. All bottom sheets of the phone layout. The
	// Layers / History / layer-effects sheets host the SAME panels as the
	// desktop sidebar — no second implementation of their logic.
	import { m } from '../../i18n';
	import MobileSheet from './MobileSheet.svelte';
	import MobileMenu from './MobileMenu.svelte';
	import LayersPanel from '../panels/LayersPanel.svelte';
	import HistoryPanel from '../panels/HistoryPanel.svelte';
	import EffectPanel from '../panels/EffectPanel.svelte';
	import { mobileSheet, closeMobileSheet } from '../../state/mobile';
	import { layerEffectsPanelOpen, closeLayerEffectsPanel, showNotice } from '../../state/ui';
	import { documents } from '../../state/documents';
	import { thumbnails } from '../../state/thumbnails';
	import { commands } from '../../services/commandRegistry';
	import { openDialog } from '../../services/dialogService';
	import { switchToDocument, closeDocument, openFromPicker } from '../../services/fileService';
	import { documentRegistry } from '../../core/document/registry';
	import { rendererReady } from '../../render/EditorRenderer';
	import { documentToPngBlob } from '../../render/export';

	function run(id: string) {
		closeMobileSheet();
		if (commands.isEnabled(id)) commands.run(id);
	}

	const canShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';

	/** Phone share sheet (WhatsApp, Mail, Photos …) with the composited PNG. */
	async function share() {
		const doc = documentRegistry.active;
		if (!doc) return;
		closeMobileSheet();
		try {
			const blob = await documentToPngBlob(await rendererReady, doc);
			const name = `${doc.name.replace(/\.[^.]+$/, '')}.png`;
			const file = new File([blob], name, { type: 'image/png' });
			if (navigator.canShare && !navigator.canShare({ files: [file] })) {
				showNotice(m.this_browser_cannot_share_images_use_save(), 'error');
				return;
			}
			await navigator.share({ files: [file], title: name });
		} catch (err) {
			if (err instanceof DOMException && err.name === 'AbortError') return; // user closed the share sheet
			console.error(err);
			showNotice(m.sharing_failed(), 'error');
		}
	}
	/** Menu search text — the field sits in the sheet head, the results in the menu body. */
	let menuQuery = $state('');
	let effectQuery = $state('');
</script>

<MobileSheet open={$mobileSheet === 'menu'} title={m.menu()} onClose={closeMobileSheet}>
	{#snippet head()}
		<input
			class="m-search m-search-head"
			type="search"
			placeholder={m.search_commands_more()}
			aria-label={m.search_commands()}
			autocomplete="off"
			spellcheck={false}
			bind:value={menuQuery}
		/>
	{/snippet}
	<MobileMenu bind:query={menuQuery} />
</MobileSheet>

<MobileSheet open={$mobileSheet === 'effects'} title={m.effects()} onClose={closeMobileSheet}>
	{#snippet head()}
		<input
			class="m-search m-search-head"
			type="search"
			placeholder={m.search_effects_more()}
			aria-label={m.search_effects()}
			autocomplete="off"
			spellcheck={false}
			bind:value={effectQuery}
		/>
	{/snippet}
	<MobileMenu bind:query={effectQuery} effectsOnly />
</MobileSheet>

<MobileSheet open={$mobileSheet === 'layers'} title={m.layers_2()} onClose={closeMobileSheet} headless>
	<div class="m-panel-host"><LayersPanel /></div>
</MobileSheet>

<MobileSheet open={$mobileSheet === 'history'} title={m.history()} onClose={closeMobileSheet} headless>
	<div class="m-panel-host"><HistoryPanel /></div>
</MobileSheet>

<MobileSheet open={$mobileSheet === 'docs'} title={m.open_images()} onClose={closeMobileSheet}>
	{#snippet actions()}
		<button class="m-small-btn" onclick={() => { closeMobileSheet(); openDialog('newImage'); }}>{m.new_action()}</button>
		<button class="m-small-btn" onclick={() => { closeMobileSheet(); openFromPicker(); }}>{m.open_2()}</button>
	{/snippet}
	{#each $documents.docs as doc (doc.id)}
		<div class="m-row m-doc-row" class:on={doc.id === $documents.activeId}>
			<button class="m-doc-pick" onclick={() => { switchToDocument(doc.id); closeMobileSheet(); }}>
				<span class="m-doc-thumb big">
					{#if $thumbnails[doc.id]}<img src={$thumbnails[doc.id]} alt="" draggable="false" />{/if}
				</span>
				<span class="m-row-text">{doc.name}{doc.dirty ? '*' : ''}<small>{doc.width} × {doc.height}</small></span>
			</button>
			<button class="m-small-btn" aria-label={m.close_2({ doc: doc.name })} onclick={() => closeDocument(doc.id)}>✕</button>
		</div>
	{/each}
	<button class="m-row" onclick={() => run('file.newFromClipboard')}>
		<span class="m-row-ic">📋</span><span class="m-row-text">{m.new_from_clipboard()}</span>
	</button>
</MobileSheet>

<MobileSheet open={$mobileSheet === 'save'} title={m.save_share()} onClose={closeMobileSheet}>
	<button class="m-row" onclick={() => run('file.save')}>
		<span class="m-row-ic">💾</span><span class="m-row-text">{m.save_as_png()}</span>
	</button>
	<button class="m-row" onclick={() => run('file.saveJpg')}>
		<span class="m-row-ic">💾</span><span class="m-row-text">{m.save_as_jpg()}</span>
	</button>
	{#if canShare}
		<button class="m-row" onclick={share}>
			<span class="m-row-ic">📤</span><span class="m-row-text">{m.share()}<small>{m.messages_mail_photos()}</small></span>
		</button>
	{/if}
	<button class="m-row" onclick={() => run('file.copyImage')}>
		<span class="m-row-ic">📋</span><span class="m-row-text">{m.copy_image()}</span>
	</button>
</MobileSheet>

<!-- Layer effects (fx button in the Layers sheet) -->
<MobileSheet open={$layerEffectsPanelOpen} title={m.layer_effects()} tall onClose={closeLayerEffectsPanel}>
	<div class="m-panel-host m-fx-host"><EffectPanel /></div>
</MobileSheet>
