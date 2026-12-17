<script lang="ts">
	// Layer: components. Asks at which resolution an SVG is rasterised, when
	// it is opened as a new image or imported as a layer: one slider for the
	// long side, the resulting size, and a preview of the drawing.
	import { m } from '../../i18n';
	import MovableDialog from '../common/MovableDialog.svelte';
	import FilterSlider from '../common/FilterSlider.svelte';
	import { dialog, closeDialog, type SvgSizePayload } from '../../services/dialogService';

	const payload = $dialog.payload as SvgSizePayload;
	let longSide = $state(payload.defaultLong);
	let answered = false;

	const size = $derived.by(() => {
		const l = Math.max(1, Math.round(longSide));
		return payload.aspect >= 1
			? { w: l, h: Math.max(1, Math.round(l / payload.aspect)) }
			: { w: Math.max(1, Math.round(l * payload.aspect)), h: l };
	});
	const overflows = $derived(
		payload.purpose === 'import' &&
			!!payload.canvasWidth &&
			!!payload.canvasHeight &&
			(size.w > payload.canvasWidth || size.h > payload.canvasHeight)
	);

	function finish(value: number | null): void {
		if (answered) return;
		answered = true;
		closeDialog();
		payload.onChoose(value);
	}
	function onKey(e: KeyboardEvent): void {
		if (e.key === 'Enter' && !(e.target instanceof HTMLInputElement)) {
			e.preventDefault();
			finish(Math.round(longSide));
		}
	}
</script>

<svelte:window onkeydown={onKey} />

<MovableDialog title={m.svg_resolution()} onClose={() => finish(null)} width={380}>
	<div class="sv-head">
		<div class="sv-preview"><img src={payload.previewUrl} alt={m.svg_preview()} /></div>
		<div class="sv-text">
			<p class="sv-name">{payload.fileName}</p>
			<p class="sv-size"><strong>{size.w} × {size.h}</strong> px</p>
			{#if overflows}
				<p class="sv-hint">{m.larger_than_the_canvas_x_the_parts_outside({ canvasWidth: payload.canvasWidth ?? 0, canvasHeight: payload.canvasHeight ?? 0 })}</p>
			{:else}
				<p class="sv-hint">{m.vector_drawing_any_size_stays_sharp()}</p>
			{/if}
		</div>
	</div>
	<FilterSlider
		label={m.size_long_side()}
		min={16}
		max={payload.maxLong}
		step={1}
		default={payload.defaultLong}
		unit=" px"
		bind:value={longSide}
	/>

	{#snippet actions()}
		<button class="btn-secondary" onclick={() => finish(null)}>{m.cancel()}</button>
		<button class="btn-primary" onclick={() => finish(Math.round(longSide))}>
			{payload.purpose === 'open' ? m.open() : m.import_action()}
		</button>
	{/snippet}
</MovableDialog>

<style>
	.sv-head {
		display: flex;
		gap: 12px;
		align-items: flex-start;
		margin-bottom: 10px;
	}
	.sv-preview {
		flex: 0 0 auto;
		width: 88px;
		height: 88px;
		border: 1px solid var(--border);
		border-radius: 4px;
		background-color: #e9e9e9;
		background-image: conic-gradient(#cfcfcf 0 25%, #fff 0 50%, #cfcfcf 0 75%, #fff 0);
		background-size: 12px 12px;
		display: flex;
		align-items: center;
		justify-content: center;
		overflow: hidden;
	}
	.sv-preview img {
		max-width: 100%;
		max-height: 100%;
		display: block;
	}
	.sv-text {
		flex: 1 1 auto;
		min-width: 0;
	}
	.sv-name {
		margin: 0;
		font-size: 12px;
		color: var(--text-dim);
		overflow-wrap: anywhere;
	}
	.sv-size {
		margin: 6px 0 0;
		font-size: 15px;
		color: var(--text);
	}
	.sv-hint {
		margin: 6px 0 0;
		font-size: 11px;
		line-height: 1.4;
		color: var(--text-dim);
	}
</style>
