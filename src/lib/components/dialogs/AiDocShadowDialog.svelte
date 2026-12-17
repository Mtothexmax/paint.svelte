<script lang="ts">
	import { m } from '../../i18n';
	import DialogViewToggles from '../common/DialogViewToggles.svelte';
	import './AiBackgroundRemovalDialog.css';
	// Layer: components. Progress dialog for client-side document shadow
	// removal (DocShadow via ONNX Runtime Web). The heavy work lives in
	// lib/ai/doc-shadow — this component only renders state:
	// idle → downloading (first run) / loading (cached) → inferring →
	// compositing → done, plus quality selection, consent and errors.
	import { onMount } from 'svelte';
	import MovableDialog from '../common/MovableDialog.svelte';
	import { closeDialog, type AiDocShadowPayload } from '../../services/dialogService';
	import { documentRegistry } from '../../core/document/registry';
	import { getSettings, saveSettings } from '../../services/settingsService';
	import {
		DOC_SHADOW_MODEL,
		QUALITY_LABEL,
		DEFAULT_DOC_SHADOW_QUALITY,
		detectBackend,
		hasCachedDocShadowModel,
		removeDocumentShadows,
		AiModelError,
		type DocShadowQuality,
		type DocShadowProgress
	} from '../../ai/doc-shadow';

	interface Props {
		payload: AiDocShadowPayload;
	}
	let { payload }: Props = $props();

	interface DocShadowSettings {
		quality: DocShadowQuality;
		/** The user already agreed to the one-time model download. */
		downloadGranted: boolean;
		/** Lift the paper tone to white (scanned look). */
		whitenPaper: boolean;
	}
	const SETTINGS_KEY = 'ai.docShadow';
	const DEFAULT_SETTINGS: DocShadowSettings = {
		quality: DEFAULT_DOC_SHADOW_QUALITY,
		downloadGranted: false,
		whitenPaper: true
	};

	type Status = 'idle' | 'working' | 'error';
	let status = $state<Status>('idle');
	let settings = $state<DocShadowSettings>({
		...DEFAULT_SETTINGS,
		...getSettings<DocShadowSettings>(SETTINGS_KEY, DEFAULT_SETTINGS)
	});
	/** null while the IndexedDB check is in flight. */
	let cached = $state<boolean | null>(null);
	const needsConsent = $derived(cached === false && !settings.downloadGranted);
	let backendText = $state(m.detecting_hardware());
	let progress = $state<DocShadowProgress | null>(null);
	let error = $state<string | null>(null);
	let sourceLabel = $state('…');
	let runToken = 0;
	let aborter: AbortController | null = null;

	const sizeMB = (DOC_SHADOW_MODEL.byteSize / 1048576).toFixed(1);
	const fmtMB = (b: number) => `${(b / 1048576).toFixed(1)} MB`;

	function phaseLabel(p: DocShadowProgress): string {
		switch (p.phase) {
			case 'downloading':
				return m.downloading_model_mb({ sizeMB });
			case 'loading':
				return p.fromCache ? m.loading_cached_model_more() : m.loading_model_more();
			case 'inferring':
				return m.removing_shadows({ backend: p.backend === 'webgpu' ? 'WebGPU' : 'CPU' });
			case 'compositing':
				return m.applying_the_lighting_correction_at_full();
			case 'done':
				return m.done();
		}
	}

	function persist(): void {
		saveSettings(SETTINGS_KEY, settings);
	}

	onMount(() => {
		const doc = documentRegistry.active;
		const layer = doc?.layers.find((l) => l.id === payload.layerId) ?? doc?.activeLayer ?? null;
		sourceLabel = layer ? `"${layer.name}" (${doc!.width} × ${doc!.height})` : m.no_layer();
		void hasCachedDocShadowModel(DOC_SHADOW_MODEL)
			.then((c) => (cached = c))
			.catch(() => (cached = false));
		void detectBackend().then((info) => {
			backendText =
				info.backend === 'webgpu'
					? m.backend_webgpu_cpu_fallback_if_the_gpu_fails()
					: m.backend_cpu_note({ note: info.note ?? m.processing_will_be_slower() });
		});
	});

	function setQuality(q: DocShadowQuality): void {
		if (status === 'working' || q === settings.quality) return;
		settings = { ...settings, quality: q };
		persist();
	}

	/** Quality and paper whitening back to their defaults (consent is kept). */
	function resetAll(): void {
		if (status === 'working') return;
		settings = { ...settings, quality: DEFAULT_SETTINGS.quality, whitenPaper: DEFAULT_SETTINGS.whitenPaper };
		persist();
	}

	async function start(): Promise<void> {
		if (status === 'working') return;
		if (needsConsent) {
			settings = { ...settings, downloadGranted: true };
			persist();
		}
		status = 'working';
		error = null;
		progress = null;
		const token = ++runToken;
		aborter = new AbortController();
		const stale = () => token !== runToken;
		try {
			await removeDocumentShadows(payload.layerId, {
				quality: settings.quality,
				whitenPaper: settings.whitenPaper,
				signal: aborter.signal,
				isStale: stale,
				onProgress: (p) => {
					if (!stale()) progress = p;
				}
			});
			if (!stale()) closeDialog();
		} catch (err) {
			if (stale() || (err instanceof AiModelError && err.code === 'aborted')) {
				closeDialog();
				return;
			}
			error =
				err instanceof AiModelError
					? err.message
					: m.unexpected_error({ message: err instanceof Error ? err.message : m.unknown_error() });
			status = 'error';
		} finally {
			if (!stale()) aborter = null;
		}
	}

	function cancel(): void {
		runToken++;
		aborter?.abort();
		aborter = null;
		closeDialog();
	}
</script>

<MovableDialog title={m.remove_document_shadows_2()} onClose={cancel} width={380}>
	<div class="ai-body">
		<p class="ai-source">{m.source_layer()} <strong>{sourceLabel}</strong></p>
		<p class="ai-note">
			{m.removes_shadows_and_uneven_lighting_from_a()}
		</p>

		<div class="seg ai-quality" role="group" aria-label={m.quality()}>
			<button
				class="seg-btn"
				class:on={settings.quality === 'fast'}
				onclick={() => setQuality('fast')}
				disabled={status === 'working'}
				title={m.faster_may_leave_a_faint_grey_trace_of_soft()}
			>
				{QUALITY_LABEL.fast}
			</button>
			<button
				class="seg-btn"
				class:on={settings.quality === 'high'}
				onclick={() => setQuality('high')}
				disabled={status === 'working'}
				title={m.slower_removes_soft_shadows_almost()}
			>
				{QUALITY_LABEL.high}
			</button>
		</div>
		<p class="ai-detail">
			{m.text_keeps_the_original_sharpness_either_way({ quality: settings.quality === 'high'
				? m.analyses_the_page_at_1024_px_best_for_cast()
				: m.analyses_the_page_at_512_px_about_4_x_faster() })}
		</p>

		<label class="ai-detail" style="display:flex;align-items:center;gap:6px;cursor:pointer;">
			<input
				type="checkbox"
				checked={settings.whitenPaper}
				disabled={status === 'working'}
				onchange={(e) => {
					settings = { ...settings, whitenPaper: (e.currentTarget as HTMLInputElement).checked };
					persist();
				}}
			/>
			{m.whiten_paper_scanned_look()}
		</label>

		{#if needsConsent}
			<p class="ai-consent" role="group" aria-label={m.download_consent()}>
				{m.first_run_needs_a_one_time_download_the_2({ sizeMB })}
			</p>
		{/if}

		<p class="ai-backend" aria-live="polite">{backendText}</p>

		{#if progress}
			<div class="ai-progress" role="status" aria-live="polite">
				<div class="ai-progress-label">{phaseLabel(progress)}</div>
				<div class="ai-progress-well">
					{#if progress.ratio !== null}
						<div class="ai-progress-fill" style="width:{Math.round(progress.ratio * 100)}%;"></div>
					{:else}
						<div class="ai-progress-fill indeterminate"></div>
					{/if}
				</div>
				<div class="ai-progress-bytes">
					{#if progress.phase === 'downloading' && progress.totalBytes}
						{fmtMB(progress.loadedBytes)} / {fmtMB(progress.totalBytes)}
					{:else if progress.fromCache && (progress.phase === 'loading' || progress.phase === 'done')}
						{m.from_local_cache()}
					{/if}
				</div>
			</div>
		{/if}

		{#if status === 'error' && error}
			<div class="ai-error" role="alert">
				<p class="ai-error-text">{error}</p>
			</div>
		{/if}

		<p class="ai-detail">
			{m.model_docshadow_li_et_al_iccv_2023_mit()}
		</p>
	</div>

	{#snippet footerLeft()}
		<DialogViewToggles onReset={resetAll} resetDisabled={status === 'working' || (settings.quality === DEFAULT_SETTINGS.quality && settings.whitenPaper === DEFAULT_SETTINGS.whitenPaper)} />
	{/snippet}

	{#snippet actions()}
		{#if status === 'working'}
			<button class="btn-secondary" onclick={cancel}>{m.cancel()}</button>
			<button class="btn-primary" disabled>{m.working()}</button>
		{:else if needsConsent}
			<button class="btn-secondary" onclick={cancel}>{m.not_now()}</button>
			<button class="btn-primary" onclick={start}>{m.download_mb({ sizeMB })}</button>
		{:else}
			<button class="btn-secondary" onclick={cancel}>{m.close()}</button>
			<button class="btn-primary" onclick={start}>
				{status === 'error' ? m.retry() : m.remove_shadows()}
			</button>
		{/if}
	{/snippet}
</MovableDialog>
