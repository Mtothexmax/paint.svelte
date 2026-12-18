<script lang="ts">
	import { m } from '../../i18n';
	import favicon from '$lib/assets/favicon.svg';
	import { openFromPicker, openFiles, openFromClipboard, createNewDocument } from '../../services/fileService';
	import { openDialog } from '../../services/dialogService';
	import { sessionRestore } from '../../services/sessionService';
	import { isDesktopApp } from '../../platform/desktopFiles';
	import { showRecentImages } from '../../state/recent';
	import RecentGallery from './RecentGallery.svelte';
	import { isMobile } from '../../state/mobile';
	import { get } from 'svelte/store';

	const desktop = isDesktopApp();

	let dragging = $state(false);

	/** Creates a blank Full HD transparent document immediately: 1920×1080,
	 * on a phone upright (1080×1920). */
	async function newFullHd() {
		const upright = get(isMobile);
		await createNewDocument({ width: upright ? 1080 : 1920, height: upright ? 1920 : 1080, background: 'transparent' });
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
		<p class="text-sm" style="color:var(--text-dim);">{m.drop_images_here_open_a_file_or_create_a_new()}</p>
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
		<span class="text-sm font-medium" style="color:var(--text);">{m.click_to_open_or_drop_image_files_here()}</span>
		<span class="text-xs" style="color:var(--text-faint);">{m.png_jpeg_webp_multiple_files_open_multiple()}</span>
	</div>

	<div class="flex flex-wrap items-center justify-center gap-3">
		<button class="btn-primary" onclick={() => void newFullHd()}>{$isMobile ? m.new_full_hd_portrait_1080_x_1920() : m.new_full_hd_1920_x_1080()}</button>
		<button class="btn-secondary" onclick={() => openDialog('newImage')}>{m.new_action_more()}</button>
		<button class="btn-secondary" onclick={() => void openFromClipboard()}>{m.from_clipboard_more()}</button>
		<button class="btn-secondary" onclick={() => openFromPicker()}>{m.open_more()}</button>
	</div>

	{#if desktop && $showRecentImages}
		<RecentGallery />
	{/if}

</div>
{/if}

