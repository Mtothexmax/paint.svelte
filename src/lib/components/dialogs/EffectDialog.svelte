<script lang="ts">
	// Layer: components. Generic single-sheet effect dialog: renders one slider
	// per param of the registered effect, with live preview, persisted
	// last-used settings and the standard repeat-after-apply integration.
	import { m } from '../../i18n';
	import DialogViewToggles from '../common/DialogViewToggles.svelte';
	import { onMount } from 'svelte';
	import MovableDialog from '../common/MovableDialog.svelte';
	import FilterSlider from '../common/FilterSlider.svelte';
	import EffectColorRow from '../common/EffectColorRow.svelte';
	import EffectCheckbox from '../common/EffectCheckbox.svelte';
	import EffectSelect from '../common/EffectSelect.svelte';
	import EffectTabs from '../common/EffectTabs.svelte';
	import { paramVisible } from '../../effects/types';
	import XYPicker from '../common/XYPicker.svelte';
	import AnglePicker from '../common/AnglePicker.svelte';
	import XyParam from '../common/XyParam.svelte';
	import { getEditorRenderer } from '../../render/EditorRenderer';
	import { applyEffect, effectById } from '../../effects';
	import type { EffectSettings } from '../../effects';
	import { closeDialog } from '../../services/dialogService';
	import { getSettings, saveSettings } from '../../services/settingsService';
	import { rememberLastApplied } from '../../state/repeat';
	import type { EffectDialogPayload } from '../../services/dialogService';

	interface Props {
		payload: EffectDialogPayload;
	}
	let { payload }: Props = $props();

	const def = effectById(payload.effectId);

	let settings = $state<EffectSettings>(
		def ? getSettings<EffectSettings>(`effects.${def.id}`, def.defaults) : {}
	);
	let previewOn = $state(true);

	const noop = $derived(!!def && !!def.isNoop && def.isNoop(settings));

	function preview() {
		if (!def) return;
		const r = getEditorRenderer();
		if (previewOn && !(def.isNoop?.(settings) ?? false))
			r.setActiveLayerFilterPreview(def.filter(settings));
		else r.setActiveLayerFilterPreview(null);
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

	$effect(() => {
		if (def) saveSettings(`effects.${def.id}`, settings);
	});

	function apply() {
		if (!def) return;
		const r = getEditorRenderer();
		r.setActiveLayerFilterPreview(null);
		if (applyEffect(r, def, settings)) {
			rememberLastApplied({
				menu: 'effects',
				name: def.label,
				effectId: def.id,
				apply: () => applyEffect(getEditorRenderer(), def, settings)
			});
			closeDialog();
		}
	}
	function cancel() {
		getEditorRenderer().setActiveLayerFilterPreview(null);
		closeDialog();
	}

	onMount(() => {
		preview();
		return () => getEditorRenderer().setActiveLayerFilterPreview(null);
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
	<MovableDialog title={def.label} onClose={cancel} width={380}>
	{#each def.params.filter((p) => paramVisible(p, settings)) as param (param.key)}
		{#if param.kind === 'tabs'}
			<EffectTabs label={param.label} bind:value={settings[param.key]} options={param.options ?? []} oninput={preview} />
		{:else if param.kind === 'color'}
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
