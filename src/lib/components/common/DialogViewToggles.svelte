<script lang="ts">
	// Layer: components/common. Two small icon toggles for filter /
	// adjustment dialogs: live preview on/off, and hiding the selection
	// marker (blue veil and dashed outline) while the dialog is open. The
	// marker always comes back when the dialog closes. With `onReset`, a
	// third button puts every setting of the dialog back to its default.
	import { onDestroy } from 'svelte';
	import VisibilityIcon from '@material-symbols/svg-400/rounded/visibility.svg';
	import VisibilityOffIcon from '@material-symbols/svg-400/rounded/visibility_off.svg';
	import SelectIcon from '@material-symbols/svg-400/rounded/select.svg';
	import DeselectIcon from '@material-symbols/svg-400/rounded/deselect.svg';
	import ResetIcon from '@material-symbols/svg-400/rounded/settings_backup_restore.svg';
	import { getEditorRenderer, hasEditorRenderer } from '../../render/EditorRenderer';
	import { documentRegistry } from '../../core/document/registry';

	interface Props {
		/** Live preview state; omit `previewOn` for dialogs without a preview switch. */
		previewOn?: boolean;
		onPreviewChange?: () => void;
		/** Resets every setting of the dialog to its default (shows the button). */
		onReset?: () => void;
		/** True while everything already is at its default. */
		resetDisabled?: boolean;
	}
	let { previewOn = $bindable(), onPreviewChange, onReset, resetDisabled = false }: Props = $props();

	let markerHidden = $state(false);
	const hasSelection = documentRegistry.active?.selection.active ?? false;

	function togglePreview(): void {
		previewOn = !previewOn;
		onPreviewChange?.();
	}
	function setMarker(hidden: boolean): void {
		markerHidden = hidden;
		if (hasEditorRenderer()) getEditorRenderer().setSelectionVeilVisible(!hidden);
	}
	onDestroy(() => {
		if (markerHidden) setMarker(false);
	});
</script>

<span class="dvt">
	{#if previewOn !== undefined}
		<button
			type="button"
			class="dvt-btn"
			class:off={!previewOn}
			aria-pressed={previewOn}
			title={previewOn ? 'Preview on: the canvas shows the result. Click to show the original.' : 'Preview off: the canvas shows the original. Click to show the result.'}
			aria-label="Preview"
			onclick={togglePreview}
		><img src={previewOn ? VisibilityIcon : VisibilityOffIcon} alt="" draggable="false" /></button>
	{/if}
	{#if hasSelection}
		<button
			type="button"
			class="dvt-btn"
			class:off={markerHidden}
			aria-pressed={markerHidden}
			title={markerHidden
				? 'Selection marker hidden while this dialog is open. Click to show it again.'
				: 'Hide the selection marker (blue area and dashed outline) while this dialog is open, to judge the result unobstructed.'}
			aria-label="Hide selection marker"
			onclick={() => setMarker(!markerHidden)}
		><img src={markerHidden ? DeselectIcon : SelectIcon} alt="" draggable="false" /></button>
	{/if}
	{#if onReset}
		<button
			type="button"
			class="dvt-btn"
			disabled={resetDisabled}
			title={resetDisabled ? 'All settings are at their defaults.' : 'Reset all settings to their defaults.'}
			aria-label="Reset all settings"
			onclick={() => onReset?.()}
		><img src={ResetIcon} alt="" draggable="false" /></button>
	{/if}
</span>

<style>
	.dvt {
		display: inline-flex;
		align-items: center;
		gap: 4px;
	}
	.dvt-btn {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: 26px;
		height: 24px;
		padding: 0;
		border-radius: 5px;
		border: 1px solid rgba(0, 0, 0, 0.65);
		background: linear-gradient(180deg, #3a3e45, #272a2f);
		cursor: pointer;
	}
	.dvt-btn:hover:not(:disabled) {
		filter: brightness(1.18);
	}
	.dvt-btn:disabled {
		cursor: default;
	}
	.dvt-btn:disabled img {
		opacity: 0.35;
	}
	.dvt-btn.off {
		background: linear-gradient(180deg, #202327, #2b2f35);
		box-shadow: 0 2px 6px rgba(0, 0, 0, 0.6) inset;
	}
	.dvt-btn img {
		width: 16px;
		height: 16px;
		filter: invert(0.88);
		pointer-events: none;
	}
	.dvt-btn.off img {
		opacity: 0.6;
	}
</style>
