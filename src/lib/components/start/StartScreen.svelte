<script lang="ts">
	import { base } from '$app/paths';
	/** Running inside the Tauri app (desktop/Android) rather than a browser. */
	const inApp = typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
	import favicon from '$lib/assets/favicon.svg';
	import { openFromPicker, openFiles, openFromClipboard, createNewDocument } from '../../services/fileService';
	import { openDialog } from '../../services/dialogService';
	import { sessionRestore } from '../../services/sessionService';

	let dragging = $state(false);

	/** Creates a blank Full HD (1920×1080) transparent document immediately. */
	async function newFullHd() {
		await createNewDocument({ width: 1920, height: 1080, background: 'transparent' });
	}

	function onDragOver(e: DragEvent) {
		e.preventDefault();
		dragging = true;
	}
	function onDragLeave(e: DragEvent) {
		e.preventDefault();
		dragging = false;
	}
	function onDrop(e: DragEvent) {
		e.preventDefault();
		dragging = false;
		if (e.dataTransfer?.files?.length) void openFiles(e.dataTransfer.files);
	}
	function onZoneKey(e: KeyboardEvent) {
		if (e.key === 'Enter') openFromPicker();
	}
</script>

{#if $sessionRestore.phase !== 'done'}
	<!-- Startup is still restoring saved images: the boot splash (app.html)
	     covers this — show only the plain backdrop, never the New/Open
	     buttons that would compete with the documents about to appear. -->
	<div class="h-full w-full" style="background:var(--stage);"></div>
{:else}
<div class="flex h-full w-full flex-col items-center justify-center gap-6 p-8" style="background:var(--stage);">
	<div class="flex flex-col items-center gap-3">
		<img src={favicon} alt="" draggable="false" class="h-16 w-16" style="image-rendering:auto;" />
		<h1 class="text-xl font-semibold" style="color:var(--text);">Paint</h1>
		<p class="text-sm" style="color:var(--text-dim);">Drop images here, open a file, or create a new canvas.</p>
	</div>

	<div
		class="flex w-full max-w-xl cursor-pointer flex-col items-center justify-center gap-3 rounded-lg border-2 border-dashed p-10 transition-colors"
		style="border-color:{dragging ? 'var(--accent)' : 'var(--line)'}; background:{dragging ? 'var(--accent-soft)' : 'transparent'};"
		role="button"
		tabindex="0"
		ondragover={onDragOver}
		ondragleave={onDragLeave}
		ondrop={onDrop}
		onclick={() => openFromPicker()}
		onkeydown={onZoneKey}
	>
		<span class="text-3xl">🖼️</span>
		<span class="text-sm font-medium" style="color:var(--text);">Click to open, or drop image files here</span>
		<span class="text-xs" style="color:var(--text-faint);">PNG · JPEG · WebP — multiple files open multiple tabs</span>
	</div>

	<div class="flex flex-wrap items-center justify-center gap-3">
		<button class="btn-primary" onclick={() => void newFullHd()}>New Full HD (1920×1080)</button>
		<button class="btn-secondary" onclick={() => openDialog('newImage')}>New…</button>
		<button class="btn-secondary" onclick={() => void openFromClipboard()}>From Clipboard…</button>
		<button class="btn-secondary" onclick={() => openFromPicker()}>Open…</button>
	</div>

	<!-- Static page (static/privacy.html); same window in the desktop/Android
	     app (no browser tabs there), a new tab on the web. -->
	<a
		class="text-xs underline"
		style="color:var(--text-faint);"
		href="{base}/privacy.html"
		target={inApp ? undefined : '_blank'}
		rel="noopener">Privacy policy</a
	>
</div>
{/if}

