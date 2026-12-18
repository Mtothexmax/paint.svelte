<script lang="ts">
	// Layer: components. Dialog for adding / editing a live layer effect.
	// Nearly identical to EffectDialog but updates the layer model instead of
	// swapping the surface, and restores the original settings on Cancel.
	import { m } from '../../i18n';
	import DialogViewToggles from '../common/DialogViewToggles.svelte';
	import { onMount, untrack } from 'svelte';
	import MovableDialog from '../common/MovableDialog.svelte';
	import FilterSlider from '../common/FilterSlider.svelte';
	import EffectColorRow from '../common/EffectColorRow.svelte';
	import EffectCheckbox from '../common/EffectCheckbox.svelte';
	import EffectSelect from '../common/EffectSelect.svelte';
	import XYPicker from '../common/XYPicker.svelte';
	import AnglePicker from '../common/AnglePicker.svelte';
	import XyParam from '../common/XyParam.svelte';
	import { getEditorRenderer } from '../../render/EditorRenderer';
	import { effectById } from '../../effects';
	import type { EffectSettings } from '../../effects';
	import { closeDialog } from '../../services/dialogService';
	import { getSettings } from '../../services/settingsService';
	import { withPaletteColors } from '../../effects/paletteColors';
	import {
		addLayerEffect,
		updateLayerEffectSettings
	} from '../../services/layerEffectsService';
	import { documentRegistry } from '../../core/document/registry';
	import type { LayerEffectDialogPayload } from '../../services/dialogService';

	interface Props {
		payload: LayerEffectDialogPayload;
	}
	const props: Props = $props();
	// Belongs to one effect of one layer as long as it is open.
	const payload = untrack(() => props.payload);

	const def = effectById(payload.effectId);
	const layer = documentRegistry.active?.layers.find((l) => l.id === payload.layerId);
	const existing =
		payload.effectIndex !== undefined
			? layer?.effects?.[payload.effectIndex]
			: undefined;

	// Seed settings: existing > saved defaults > effect defaults.
	let settings = $state<EffectSettings>(
		existing
			? { ...existing.settings }
			: def
				? withPaletteColors(def, getSettings<EffectSettings>(`effects.${def.id}`, def.defaults))
				: {}
	);
	let previewOn = $state(true);
	const originalSettings = existing ? { ...existing.settings } : undefined;

	const noop = $derived(!!def && !!def.isNoop && def.isNoop(settings));

	function preview() {
		if (!def || !layer) return;
		const r = getEditorRenderer();
		if (previewOn && !(def.isNoop?.(settings) ?? false)) {
			if (existing) {
				updateLayerEffectSettings(payload.layerId, payload.effectIndex!, settings);
			} else {
				// Temporarily preview by pushing a transient effect.
				if (!layer.effects) layer.effects = [];
				// Remove any previous transient preview effect (same id at end).
				const last = layer.effects[layer.effects.length - 1];
				if (last && last.id === payload.effectId && last.enabled) {
					layer.effects.pop();
				}
				layer.effects.push({ id: payload.effectId, settings: { ...settings }, enabled: true });
				r.refreshLayerEffects(payload.layerId);
				// Remove the transient effect after refresh so it doesn't persist.
				layer.effects.pop();
			}
		} else {
			if (existing && originalSettings) {
				updateLayerEffectSettings(payload.layerId, payload.effectIndex!, originalSettings);
			}
		}
	}

	function togglePreview() {
		preview();
	}

	/** Every setting back to the effect's defaults (the reset button). */
	function resetAll() {
		if (!def) return;
		settings = structuredClone($state.snapshot(def.defaults)) as EffectSettings;
		preview();
	}
	const atDefaults = $derived(!!def && JSON.stringify(settings) === JSON.stringify(def.defaults));

	function apply() {
		if (!def || !layer) return;
		const r = getEditorRenderer();
		if (existing) {
			updateLayerEffectSettings(payload.layerId, payload.effectIndex!, settings);
		} else {
			addLayerEffect(payload.layerId, payload.effectId, settings);
		}
		closeDialog();
	}

	function cancel() {
		if (existing && originalSettings && layer) {
			updateLayerEffectSettings(payload.layerId, payload.effectIndex!, originalSettings);
		}
		closeDialog();
	}

	onMount(() => {
		preview();
		return () => {
			if (existing && originalSettings && layer) {
				updateLayerEffectSettings(payload.layerId, payload.effectIndex!, originalSettings);
			}
		};
	});

	/** Enter applies the effect (not while typing a value or on a button,
	 * where Enter already has its own meaning). */
	function onEnterKey(e: KeyboardEvent): void {
		if (e.key !== 'Enter' || e.repeat || e.ctrlKey || e.altKey || e.metaKey) return;
		const t = e.target as HTMLElement | null;
		if (t && (t.closest('textarea, select, button') || (t.tagName === 'INPUT' && !['checkbox', 'radio', 'range'].includes((t as HTMLInputElement).type)))) return;
		if (noop) return;
		e.preventDefault();
		apply();
	}
</script>

<svelte:window onkeydown={onEnterKey} />

{#if def}
	<MovableDialog title={m.layer_effect({ def: def.label })} onClose={cancel} width={380} dock>
		{#each def.params as param (param.key)}
			{#if param.kind === 'color'}
				<EffectColorRow
					label={param.label}
					bind:value={settings[param.key]}
					oninput={preview}
				/>
			{:else if param.kind === 'checkbox'}
				<EffectCheckbox label={param.label} bind:value={settings[param.key]} oninput={preview} />
			{:else if param.kind === 'select'}
				<EffectSelect
					label={param.label}
					bind:value={settings[param.key]}
					options={param.options ?? []}
					default={param.default}
					oninput={preview}
				/>
			{:else if param.kind === 'xy'}
				<XyParam {param} {settings} onChange={preview} />
			{:else if param.kind === 'angle'}
				<AnglePicker
					bind:value={settings[param.key]}
					min={param.min ?? 0}
					max={param.max ?? 360}
					step={param.step ?? 1}
					default={param.default}
					label={param.label}
					oninput={preview}
					onCommit={preview}
				/>
			{:else}
				<FilterSlider
					label={param.label}
					min={param.min ?? 0}
					max={param.max ?? 100}
					step={param.step ?? 1}
					default={param.default}
					bind:value={settings[param.key]}
					oninput={preview}
					gradient={param.gradient}
					centerTick={param.centerTick}
				/>
			{/if}
		{/each}

		{#snippet footerLeft()}
			<DialogViewToggles bind:previewOn onPreviewChange={togglePreview} onReset={resetAll} resetDisabled={atDefaults} />
		{/snippet}

		{#snippet actions()}
			<button class="btn-secondary" onclick={cancel}>{m.cancel()}</button>
			<button class="btn-primary" disabled={noop} onclick={apply}>{m.apply()}</button>
		{/snippet}
	</MovableDialog>
{/if}

