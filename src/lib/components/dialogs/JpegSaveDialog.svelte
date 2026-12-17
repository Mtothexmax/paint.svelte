<script lang="ts">
	// Layer: components. Asks for the JPEG quality while saving (only when
	// File ▸ Settings says so): the picture at 100% as it will look, and the
	// size the file will have.
	import { onDestroy } from 'svelte';
	import { m } from '../../i18n';
	import MovableDialog from '../common/MovableDialog.svelte';
	import FilterSlider from '../common/FilterSlider.svelte';
	import { dialog, closeDialog, type JpegSavePayload } from '../../services/dialogService';
	import { canvasToJpegBlob } from '../../render/export';
	import { formatBytes } from '../../core/limits';
	import { JPEG_DEFAULTS } from '../../state/jpeg';
	import { showNotice } from '../../state/ui';

	const payload = $dialog.payload as JpegSavePayload;
	const { width, height } = payload.canvas;
	const dialogWidth = Math.max(300, Math.min(560, window.innerWidth - 24));

	let quality = $state(payload.quality);
	let shown = $state<{ quality: number; blob: Blob; url: string } | null>(null);
	let saving = $state(false);
	let answered = false;

	// Encoding a large picture takes a moment: only when the slider rests, and
	// only the latest result counts.
	$effect(() => {
		const q = quality;
		let current = true;
		const timer = setTimeout(
			async () => {
				const blob = await canvasToJpegBlob(payload.canvas, q).catch(() => null);
				if (!current || !blob) return;
				if (shown) URL.revokeObjectURL(shown.url);
				shown = { quality: q, blob, url: URL.createObjectURL(blob) };
			},
			shown ? 120 : 0
		);
		return () => {
			current = false;
			clearTimeout(timer);
		};
	});

	function finish(blob: Blob | null): void {
		if (answered) return;
		answered = true;
		closeDialog();
		payload.onChoose(blob);
	}
	async function save(): Promise<void> {
		if (saving) return;
		saving = true;
		try {
			finish(shown?.quality === quality ? shown.blob : await canvasToJpegBlob(payload.canvas, quality));
		} catch {
			showNotice(m.failed_to_encode_jpeg(), 'error');
			saving = false;
		}
	}
	onDestroy(() => {
		if (shown) URL.revokeObjectURL(shown.url);
		// Another window took this one's place: nothing is saved.
		if (!answered) {
			answered = true;
			payload.onChoose(null);
		}
	});

	function onKey(e: KeyboardEvent): void {
		if (e.key !== 'Enter' || e.target instanceof HTMLButtonElement) return;
		e.preventDefault();
		void save();
	}

	// ---- preview: starts in the middle, dragging moves it
	let view: HTMLDivElement | undefined = $state();
	$effect(() => {
		if (!view) return;
		view.scrollLeft = (width - view.clientWidth) / 2;
		view.scrollTop = (height - view.clientHeight) / 2;
	});
	function drag(e: PointerEvent): void {
		// A finger scrolls by itself.
		if (view && e.pointerType === 'mouse' && e.buttons & 1) {
			view.scrollLeft -= e.movementX;
			view.scrollTop -= e.movementY;
		}
	}
	function grab(e: PointerEvent): void {
		if (e.pointerType === 'mouse') view?.setPointerCapture(e.pointerId);
	}
</script>

<svelte:window onkeydown={onKey} />

<!-- What is saved is the picture of this moment: no painting meanwhile. -->
<div class="jq-shade"></div>

<MovableDialog title={m.jpeg_save_title()} onClose={() => finish(null)} width={dialogWidth}>
	<div class="jq-view" role="group" aria-label={m.jpeg_preview()} title={m.jpeg_preview()} bind:this={view} onpointerdown={grab} onpointermove={drag}>
		<!-- Holds the size from the start, so the view can be centred at once. -->
		<div class="jq-picture" style="width:{width}px; height:{height}px">
			{#if shown}<img src={shown.url} alt="" draggable="false" />{/if}
		</div>
	</div>
	<FilterSlider label={m.quality()} min={1} max={100} step={1} default={JPEG_DEFAULTS.quality} unit="%" bind:value={quality} />
	<p class="jq-size">
		{m.jpeg_file_size()}: <strong class:old={shown?.quality !== quality}>{shown ? formatBytes(shown.blob.size) : '…'}</strong>
		<span>{width} × {height} px</span>
	</p>

	{#snippet actions()}
		<button class="btn-secondary" onclick={() => finish(null)}>{m.cancel()}</button>
		<button class="btn-primary" disabled={saving} onclick={save}>{m.save()}</button>
	{/snippet}
</MovableDialog>

<style>
	.jq-shade {
		position: fixed;
		inset: 0;
		z-index: 1199;
	}
	.jq-view {
		display: flex;
		height: min(340px, 45vh);
		margin-bottom: 10px;
		overflow: auto;
		border: 1px solid var(--border);
		border-radius: 4px;
		background: #0d0f11;
		cursor: grab;
	}
	.jq-view:active {
		cursor: grabbing;
	}
	.jq-picture {
		flex: none;
		margin: auto;
	}
	.jq-picture img {
		display: block;
		width: 100%;
		max-width: none;
		height: 100%;
	}
	.jq-size {
		display: flex;
		gap: 6px;
		margin: 10px 0 0;
		font-size: 12px;
		color: var(--text-dim);
		font-variant-numeric: tabular-nums;
	}
	.jq-size strong {
		color: var(--text);
	}
	.jq-size .old {
		opacity: 0.5;
	}
	.jq-size span {
		margin-left: auto;
	}
</style>
