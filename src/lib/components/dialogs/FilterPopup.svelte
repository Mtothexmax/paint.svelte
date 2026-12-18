<script lang="ts">
	import { m } from '../../i18n';
	import DialogViewToggles from '../common/DialogViewToggles.svelte';
	import './FilterPopup.css';
	// Layer: components. Reusable applied-filter popup (FL-Studio style):
	// param controls per registered effect, live preview, Preview checkbox
	// on the LEFT of Cancel/Apply, and a ▾ triangle button at the top-left
	// of the title bar that opens the filter menu to REPLACE the current
	// filter, plus ‹ › steppers at the top-right. Generic over any effect
	// id — used for every applied filter AND every dialog-based adjustment
	// (see DialogHost). An adjustment window browses adjustments only.
	import { onMount, untrack } from 'svelte';
	import MovableDialog from '../common/MovableDialog.svelte';
	import { isMobile } from '../../state/mobile';
	import EffectBrowserMenu from '../common/EffectBrowserMenu.svelte';
	import SwitchIcon from '@material-symbols/svg-400/rounded/arrow_drop_down.svg';
	import PrevIcon from '@material-symbols/svg-400/rounded/chevron_left.svg';
	import NextIcon from '@material-symbols/svg-400/rounded/chevron_right.svg';
	import FilterSlider from '../common/FilterSlider.svelte';
	import EffectColorRow from '../common/EffectColorRow.svelte';
	import EffectCheckbox from '../common/EffectCheckbox.svelte';
	import EffectSelect from '../common/EffectSelect.svelte';
	import EffectTabs from '../common/EffectTabs.svelte';
	import { paramVisible, runsCompute } from '../../effects/types';
	import { PluginSession } from '../../plugins/session';
	import XYPicker from '../common/XYPicker.svelte';
	import AnglePicker from '../common/AnglePicker.svelte';
	import XyParam from '../common/XyParam.svelte';
	import { getEditorRenderer } from '../../render/EditorRenderer';
	import {
		ADJUSTMENTS_MENU,
		SEGMENTATION_MENU,
		applyEffect,
		applyFilterSwap,
		effectById,
		getEffectCatalog,
		readActiveLayerPixels,
		pixelsToSurface
	} from '../../effects';
	import type { CpuImage, EffectSettings } from '../../effects';
	import { applyCpuResult, applyCpuEffect } from '../../effects/cpu/layerIo';
	import { showNotice } from '../../state/ui';
	import { closeDialog } from '../../services/dialogService';
	import { getSettings, saveSettings } from '../../services/settingsService';
	import { withPaletteColors } from '../../effects/paletteColors';
	import { rememberLastApplied } from '../../state/repeat';
	import {
		adjustmentDialogOrder,
		adjustmentSwitcherGroups,
		attachSwitcherDismiss,
		switchAdjustment
	} from './adjustmentSwitcher';

	interface Props {
		effectId: string;
	}
	let { effectId }: Props = $props();

	// One window per effect (DialogHost keys it): the id never changes here.
	const id = untrack(() => effectId);
	const def = effectById(id);

	// --- script plugins: their page is part of this window --------------------
	/** Counts the results the script sent. */
	let revision = $state(0);
	let frameHeight = $state(0);
	let scriptError = $state('');
	let frameEl: HTMLIFrameElement | undefined = $state();
	const session = def?.script
		? new PluginSession(def, def.script, {
				onUpdate: () => {
					revision++;
					preview();
				},
				onSet: (key, value) => {
					settings[key] = value;
					preview();
				},
				onSize: (height) => (frameHeight = height),
				onKey: (key) => (key === 'Escape' ? cancel() : noop || apply()),
				onError: (message) => (scriptError = message)
			})
		: null;
	/** What is previewed and applied: for a script, what it asks for now. */
	const run = session?.effect ?? def;

	let settings = $state<EffectSettings>(
		def ? withPaletteColors(def, getSettings<EffectSettings>(`effects.${def.id}`, def.defaults)) : {}
	);
	let previewOn = $state(true);
	let switcherOpen = $state(false);

	/** Every setting back to the effect's defaults (the reset button). */
	function resetAll() {
		if (!def) return;
		settings = structuredClone($state.snapshot(def.defaults)) as EffectSettings;
		session?.changed($state.snapshot(settings), true);
		preview();
	}
	// A script may have more to reset than these settings.
	const atDefaults = $derived(!session && !!def && JSON.stringify(settings) === JSON.stringify(def.defaults));

	const noop = $derived((void revision, run?.isNoop?.(settings) ?? false));

	// An adjustment window browses ONLY dialog-based adjustments (same ▾ + ‹ ›
	// chrome as filters, but its own cycle); a filter window browses filters.
	const isAdjustment = def?.menu === ADJUSTMENTS_MENU || def?.menu === SEGMENTATION_MENU;
	const changeTitle = isAdjustment ? m.change_adjustment() : m.change_filter();

	// Whole filter list in browser-menu order for the ‹ › steppers.
	// Wraps around both ends.
	const filterOrder: string[] = (getEffectCatalog()?.effectMenusWithEntries ?? []).flatMap((g) =>
		g.effects.map((e) => e.id)
	);
	const order = isAdjustment ? adjustmentDialogOrder() : filterOrder;
	const orderIndex = order.indexOf(id);
	const prevId =
		orderIndex >= 0 ? order[(orderIndex - 1 + order.length) % order.length] : id;
	const nextId = orderIndex >= 0 ? order[(orderIndex + 1) % order.length] : id;
	const prevDef = effectById(prevId);
	const nextDef = effectById(nextId);

	// --- CPU effects (worker): async preview/apply ---------------------------
	// The layer is read once per dialog; each settings change cancels the
	// running computation (debounced), the latest result is kept so Apply
	// does not recompute it.
	// Per settings: an effect may mix shader and CPU methods (method tabs).
	const isCpu = () => !!run && runsCompute(run, settings);
	let busy = $state(false);
	let disposed = false;
	let cpuSource: CpuImage | null = null;
	let cpuCtrl: AbortController | null = null;
	let cpuTimer: ReturnType<typeof setTimeout> | null = null;
	let cpuResult: { key: string; pixels: Uint8ClampedArray } | null = null;

	const cpuKey = (s: EffectSettings) => `${revision} ${JSON.stringify(s)}`;

	// --- shaders that need something counted first (prepare) -----------------
	// One count at a time, then straight on to the newest settings: the count
	// is mostly kept from before, so there is nothing to wait for or cancel.
	let preparing = false;

	async function prepared(s: EffectSettings): Promise<unknown> {
		if (!run?.prepare) return null;
		cpuCtrl ??= new AbortController();
		busy = true;
		try {
			cpuSource ??= readActiveLayerPixels(getEditorRenderer());
			return cpuSource && (await run.prepare(cpuSource, s, cpuCtrl.signal));
		} catch (err) {
			if (!disposed) showNotice(`${run.label} failed: ${err instanceof Error ? err.message : String(err)}`, 'error');
			return null;
		} finally {
			busy = false;
		}
	}

	async function previewPrepared() {
		if (preparing) return;
		preparing = true;
		const r = getEditorRenderer();
		for (let shown = ''; ; ) {
			const s = $state.snapshot(settings) as EffectSettings;
			const wanted = previewOn && !(run!.isNoop?.(s) ?? false);
			const key = `${wanted} ${JSON.stringify(s)}`;
			if (disposed || key === shown) break;
			shown = key;
			const data = wanted ? await prepared(s) : null;
			if (!disposed) r.setActiveLayerFilterPreview(data && previewOn ? run!.filter(s, false, data) : null);
		}
		preparing = false;
	}

	async function applyPrepared() {
		if (!def) return;
		const s = $state.snapshot(settings) as EffectSettings;
		const data = await prepared(s);
		if (!data || disposed) return;
		const r = getEditorRenderer();
		r.setActiveLayerFilterPreview(null);
		if (applyFilterSwap(r, def.label, () => def.filter(s, false, data))) {
			rememberLastApplied({
				menu: 'effects',
				name: def.label,
				effectId: def.id,
				apply: () => applyEffect(getEditorRenderer(), def, s)
			});
			closeDialog();
		}
	}

	async function computeCpu(s: EffectSettings): Promise<Uint8ClampedArray | null> {
		if (!run?.compute) return null;
		const key = cpuKey(s);
		if (cpuResult?.key === key) return cpuResult.pixels;
		cpuCtrl?.abort();
		const ctrl = new AbortController();
		cpuCtrl = ctrl;
		busy = true;
		try {
			cpuSource ??= readActiveLayerPixels(getEditorRenderer());
			if (!cpuSource) return null;
			const pixels = await run.compute(cpuSource, s, ctrl.signal);
			if (ctrl.signal.aborted) return null;
			cpuResult = { key, pixels };
			return pixels;
		} catch (err) {
			if (!ctrl.signal.aborted && !disposed)
				showNotice(`${run.label} failed: ${err instanceof Error ? err.message : String(err)}`, 'error');
			return null;
		} finally {
			if (cpuCtrl === ctrl) {
				cpuCtrl = null;
				busy = false;
			}
		}
	}

	function previewCpu() {
		if (cpuTimer) clearTimeout(cpuTimer);
		const r = getEditorRenderer();
		if (!previewOn) {
			cpuCtrl?.abort();
			r.setActiveLayerFilterPreview(null);
			return;
		}
		const s = $state.snapshot(settings) as EffectSettings;
		const key = cpuKey(s);
		const first = cpuTimer === null; // just opened: start at once
		cpuTimer = setTimeout(async () => {
			const pixels = await computeCpu(s);
			if (!pixels || !cpuSource || disposed || !previewOn) return;
			const id = await pixelsToSurface(r, pixels, cpuSource.width, cpuSource.height);
			// Still the newest settings? Otherwise a newer run will show itself.
			if (!disposed && previewOn && cpuKey($state.snapshot(settings)) === key)
				r.setActiveLayerTexturePreview(r.surfaces.getTexture(id));
			r.surfaces.dispose(id);
		}, first || cpuResult ? 0 : 150);
	}

	async function applyCpu() {
		if (!def) return;
		if (cpuTimer) clearTimeout(cpuTimer);
		const s = $state.snapshot(settings) as EffectSettings;
		const done = session?.snapshot() ?? def;
		const pixels = await computeCpu(s);
		if (!pixels || !cpuSource || disposed) return;
		const r = getEditorRenderer();
		r.setActiveLayerFilterPreview(null);
		if (await applyCpuResult(r, def.label, { pixels, width: cpuSource.width, height: cpuSource.height })) {
			rememberLastApplied({
				menu: 'effects',
				name: def.label,
				effectId: def.id,
				apply: () => void applyCpuEffect(getEditorRenderer(), done, s)
			});
			closeDialog();
		}
	}

	function preview() {
		if (!run) return;
		if (run.prepare) return void previewPrepared();
		if (isCpu()) return previewCpu();
		// Switched from a CPU method to a shader one: drop the pending run.
		if (cpuTimer) clearTimeout(cpuTimer);
		cpuCtrl?.abort();
		const r = getEditorRenderer();
		if (previewOn && !(run.isNoop?.(settings) ?? false))
			r.setActiveLayerFilterPreview(run.filter(settings));
		else r.setActiveLayerFilterPreview(null);
	}
	function togglePreview() {
		preview();
	}

	$effect(() => {
		if (def) saveSettings(`effects.${def.id}`, settings);
	});

	function apply() {
		if (!def) return;
		if (def.prepare) return void applyPrepared();
		if (isCpu()) return void applyCpu();
		const r = getEditorRenderer();
		r.setActiveLayerFilterPreview(null);
		const done = session?.snapshot() ?? def;
		if (applyEffect(r, done, settings)) {
			rememberLastApplied({
				menu: 'effects',
				name: def.label,
				effectId: def.id,
				apply: () => applyEffect(getEditorRenderer(), done, settings)
			});
			closeDialog();
		}
	}
	function cancel() {
		getEditorRenderer().setActiveLayerFilterPreview(null);
		closeDialog();
	}

	/** Replace the current filter/adjustment: clear its preview and open the
	 * picked entry's dialog (DialogHost remounts by effect id). Mirrors the
	 * command routing in services/commands.ts — entries with a custom
	 * `dialog` override (e.g. Curves, Levels) open their dedicated dialog
	 * instead of the generic popup. */
	function switchFilter(id: string) {
		switcherOpen = false;
		if (id === effectId) return;
		switchAdjustment(id);
	}

	/** One of the window's own controls was changed by hand. */
	function changed() {
		session?.changed($state.snapshot(settings));
		preview();
	}

	onMount(() => {
		preview();
		if (session && frameEl) session.start(frameEl, $state.snapshot(settings));
		const detachSwitcher = attachSwitcherDismiss(
			() => switcherOpen,
			() => (switcherOpen = false)
		);
		return () => {
			disposed = true;
			session?.close();
			if (cpuTimer) clearTimeout(cpuTimer);
			cpuCtrl?.abort();
			detachSwitcher();
			getEditorRenderer().setActiveLayerFilterPreview(null);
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
	<MovableDialog title={def.label} onClose={cancel} width={def.script?.width ?? 380} low={!!session} dock>
		{#snippet titleLeft()}
			<span class="filter-switcher">
				<button
					class="m-menu-btn"
					title={changeTitle}
					aria-label={changeTitle}
					aria-expanded={switcherOpen}
					onclick={() => (switcherOpen = !switcherOpen)}
				><img src={SwitchIcon} class="m-btn-ic" alt="" draggable="false" /></button>
				{#if switcherOpen}
					<EffectBrowserMenu
						placement={$isMobile ? 'up' : 'down'}
						ariaLabel={changeTitle}
						isEnabled={() => true}
						groups={isAdjustment ? adjustmentSwitcherGroups() : undefined}
						onPick={switchFilter}
					/>
				{/if}
			</span>
		{/snippet}

		{#snippet titleRight()}
			{#if orderIndex >= 0 && prevDef && nextDef}
				<button
					class="m-menu-btn"
					title={prevDef.label}
					aria-label={isAdjustment ? m.previous_adjustment({ prevDef: prevDef.label }) : m.previous_filter({ prevDef: prevDef.label })}
					onclick={() => switchFilter(prevId)}
				><img src={PrevIcon} class="m-btn-ic" alt="" draggable="false" /></button>
				<button
					class="m-menu-btn"
					title={nextDef.label}
					aria-label={isAdjustment ? m.next_adjustment({ nextDef: nextDef.label }) : m.next_filter({ nextDef: nextDef.label })}
					onclick={() => switchFilter(nextId)}
				><img src={NextIcon} class="m-btn-ic" alt="" draggable="false" /></button>
			{/if}
		{/snippet}

		{#each def.params.filter((p) => paramVisible(p, settings)) as param (param.key)}
			{#if param.kind === 'tabs'}
				<EffectTabs label={param.label} bind:value={settings[param.key]} options={param.options ?? []} oninput={changed} />
			{:else if param.kind === 'color'}
				<EffectColorRow
					label={param.label}
					bind:value={settings[param.key]}
					oninput={changed}
				/>
			{:else if param.kind === 'checkbox'}
				<EffectCheckbox label={param.label} bind:value={settings[param.key]} oninput={changed} />
			{:else if param.kind === 'select'}
				<EffectSelect
					label={param.label}
					bind:value={settings[param.key]}
					options={param.options ?? []}
					default={param.default}
					oninput={changed}
				/>
			{:else if param.kind === 'xy'}
				<XyParam {param} {settings} onChange={changed} />
			{:else if param.kind === 'angle'}
				<AnglePicker
					bind:value={settings[param.key]}
					min={param.min ?? 0}
					max={param.max ?? 360}
					step={param.step ?? 1}
					default={param.default}
					label={param.label}
					oninput={changed}
					onCommit={changed}
				/>
			{:else}
				<FilterSlider
					label={param.label}
					min={param.min ?? 0}
					max={param.max ?? 100}
					step={param.step ?? 1}
					default={param.default}
					bind:value={settings[param.key]}
					oninput={changed}
					gradient={param.gradient}
					centerTick={param.centerTick}
				/>
			{/if}
		{/each}

		{#if session}
			{#if scriptError}<p class="script-error" role="alert">{scriptError}</p>{/if}
			<iframe
				bind:this={frameEl}
				class="script-frame"
				class:empty={!frameHeight}
				style:height="{frameHeight}px"
				title={def.label}
				sandbox="allow-scripts"
				referrerpolicy="no-referrer"
			></iframe>
		{/if}

		{#snippet footerLeft()}
			<DialogViewToggles bind:previewOn onPreviewChange={togglePreview} onReset={resetAll} resetDisabled={atDefaults} />
			{#if busy}<span class="filter-busy" role="progressbar" aria-label={m.computing()}></span>{/if}
		{/snippet}

		{#snippet actions()}
			<button class="btn-secondary" onclick={cancel}>{m.cancel()}</button>
			<button class="btn-primary" disabled={noop} onclick={apply}>{m.apply()}</button>
		{/snippet}
	</MovableDialog>
{/if}

<style>
	.script-frame {
		display: block;
		width: 100%;
		max-height: max(160px, calc(100vh - 330px));
		border: 0;
		color-scheme: dark;
	}
	.script-frame.empty {
		position: absolute;
		visibility: hidden;
	}
	.script-error {
		margin: 0;
		color: #ff9a8f;
		font-size: 12px;
		white-space: pre-wrap;
		overflow-wrap: anywhere;
		user-select: text;
		-webkit-user-select: text;
	}
</style>
