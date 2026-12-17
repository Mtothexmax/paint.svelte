<script lang="ts">
	// Layer: components. Mounts the currently-open dialog from the dialog store.
	// Every dialog is its own lazily loaded chunk: none is needed to paint the
	// app, and each one is fetched the first time it opens (then cached).
	import { dialog } from '../../services/dialogService';
	import type {
		AiBackgroundRemovalPayload,
		AiDocShadowPayload,
		EffectDialogPayload,
		LayerEffectDialogPayload
	} from '../../services/dialogService';

	/** Loads once. Afterwards the module itself is returned, not a promise, so
	 * {#await} shows it at once: replacing one effect window by the next never
	 * leaves a frame without a window. */
	function lazy<T>(load: () => Promise<T>): () => T | Promise<T> {
		let loaded: T | undefined;
		return () => loaded ?? load().then((m) => (loaded = m));
	}

	const NewImageDialog = lazy(() => import('./NewImageDialog.svelte'));
	const FilterPopup = lazy(() => import('./FilterPopup.svelte'));
	const LayerEffectDialog = lazy(() => import('./LayerEffectDialog.svelte'));
	const RasterizeConfirmDialog = lazy(() => import('./RasterizeConfirmDialog.svelte'));
	const ImageSizeDialog = lazy(() => import('./ImageSizeDialog.svelte'));
	const LayerOpacityDialog = lazy(() => import('./LayerOpacityDialog.svelte'));
	const SelectionSizeDialog = lazy(() => import('./SelectionSizeDialog.svelte'));
	const PasteDialog = lazy(() => import('./PasteDialog.svelte'));
	const CloseConfirmDialog = lazy(() => import('./CloseConfirmDialog.svelte'));
	const SvgSizeDialog = lazy(() => import('./SvgSizeDialog.svelte'));
	const JpegSaveDialog = lazy(() => import('./JpegSaveDialog.svelte'));
	const UpdateSelectionDialog = lazy(() => import('./UpdateSelectionDialog.svelte'));
	const SettingsDialog = lazy(() => import('./SettingsDialog.svelte'));
	const UpdateDialog = lazy(() => import('./UpdateDialog.svelte'));
	const ConfirmDialog = lazy(() => import('./ConfirmDialog.svelte'));
	const CurvesDialog = lazy(() => import('./CurvesDialog.svelte'));
	const LevelsDialog = lazy(() => import('./LevelsDialog.svelte'));
	const AiBackgroundRemovalDialog = lazy(() => import('./AiBackgroundRemovalDialog.svelte'));
	const AiDocShadowDialog = lazy(() => import('./AiDocShadowDialog.svelte'));
	const AiUpscaleDialog = lazy(() => import('./AiUpscaleDialog.svelte'));

	// The effect window steps on to Curves and Levels: have them ready.
	$effect(() => {
		if ($dialog.kind === 'effect') {
			void CurvesDialog();
			void LevelsDialog();
		}
	});
</script>

{#if $dialog.kind === 'newImage'}
	{#await NewImageDialog() then m}<m.default />{/await}
{:else if $dialog.kind === 'effect'}
	{#key ($dialog.payload as EffectDialogPayload).effectId}
		{#await FilterPopup() then m}
			<m.default effectId={($dialog.payload as EffectDialogPayload).effectId} />
		{/await}
	{/key}
{:else if $dialog.kind === 'layerEffect'}
	{#await LayerEffectDialog() then m}
		<m.default payload={$dialog.payload as LayerEffectDialogPayload} />
	{/await}
{:else if $dialog.kind === 'rasterizeConfirm'}
	{#await RasterizeConfirmDialog() then m}<m.default />{/await}
{:else if $dialog.kind === 'imageSize'}
	{#await ImageSizeDialog() then m}<m.default />{/await}
{:else if $dialog.kind === 'layerOpacity'}
	{#await LayerOpacityDialog() then m}<m.default />{/await}
{:else if $dialog.kind === 'selectionSize'}
	{#await SelectionSizeDialog() then m}<m.default />{/await}
{:else if $dialog.kind === 'curves'}
	{#await CurvesDialog() then m}<m.default />{/await}
{:else if $dialog.kind === 'levels'}
	{#await LevelsDialog() then m}<m.default />{/await}
{:else if $dialog.kind === 'paste'}
	{#await PasteDialog() then m}<m.default />{/await}
{:else if $dialog.kind === 'closeConfirm'}
	{#await CloseConfirmDialog() then m}<m.default />{/await}
{:else if $dialog.kind === 'svgSize'}
	{#await SvgSizeDialog() then m}<m.default />{/await}
{:else if $dialog.kind === 'jpegSave'}
	{#await JpegSaveDialog() then m}<m.default />{/await}
{:else if $dialog.kind === 'confirm'}
	{#await ConfirmDialog() then m}<m.default />{/await}
{:else if $dialog.kind === 'update'}
	{#await UpdateDialog() then m}<m.default />{/await}
{:else if $dialog.kind === 'settings'}
	{#await SettingsDialog() then m}<m.default />{/await}
{:else if $dialog.kind === 'updateSelection'}
	{#await UpdateSelectionDialog() then m}<m.default />{/await}
{:else if $dialog.kind === 'aiBackgroundRemoval'}
	{#await AiBackgroundRemovalDialog() then m}
		<m.default payload={$dialog.payload as AiBackgroundRemovalPayload} />
	{/await}
{:else if $dialog.kind === 'aiDocShadow'}
	{#await AiDocShadowDialog() then m}
		<m.default payload={$dialog.payload as AiDocShadowPayload} />
	{/await}
{:else if $dialog.kind === 'aiUpscale'}
	{#await AiUpscaleDialog() then m}<m.default />{/await}
{/if}
