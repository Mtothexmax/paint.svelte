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

	const NewImageDialog = () => import('./NewImageDialog.svelte');
	const FilterPopup = () => import('./FilterPopup.svelte');
	const LayerEffectDialog = () => import('./LayerEffectDialog.svelte');
	const RasterizeConfirmDialog = () => import('./RasterizeConfirmDialog.svelte');
	const ImageSizeDialog = () => import('./ImageSizeDialog.svelte');
	const LayerOpacityDialog = () => import('./LayerOpacityDialog.svelte');
	const SelectionSizeDialog = () => import('./SelectionSizeDialog.svelte');
	const PasteDialog = () => import('./PasteDialog.svelte');
	const CloseConfirmDialog = () => import('./CloseConfirmDialog.svelte');
	const SvgSizeDialog = () => import('./SvgSizeDialog.svelte');
	const UpdateSelectionDialog = () => import('./UpdateSelectionDialog.svelte');
	const SettingsDialog = () => import('./SettingsDialog.svelte');
	const ConfirmDialog = () => import('./ConfirmDialog.svelte');
	const CurvesDialog = () => import('./CurvesDialog.svelte');
	const LevelsDialog = () => import('./LevelsDialog.svelte');
	const AiBackgroundRemovalDialog = () => import('./AiBackgroundRemovalDialog.svelte');
	const AiDocShadowDialog = () => import('./AiDocShadowDialog.svelte');
	const AiUpscaleDialog = () => import('./AiUpscaleDialog.svelte');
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
{:else if $dialog.kind === 'confirm'}
	{#await ConfirmDialog() then m}<m.default />{/await}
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
