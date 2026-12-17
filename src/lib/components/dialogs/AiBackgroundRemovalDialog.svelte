<script lang="ts">
	import { m } from '../../i18n';
	import DialogViewToggles from '../common/DialogViewToggles.svelte';
	import './AiBackgroundRemovalDialog.css';
	// Layer: components. Progress dialog for client-side AI background
	// removal (BiRefNet Lite via ONNX Runtime Web). The heavy work lives in
	// lib/ai/background-removal — this component only renders state:
	// idle → downloading (first run) / loading (cached) → inferring →
	// compositing → done, plus backend/quality selection and errors.
	import { onMount } from 'svelte';
	import MovableDialog from '../common/MovableDialog.svelte';
	import { closeDialog, type AiBackgroundRemovalPayload } from '../../services/dialogService';
	import { documentRegistry } from '../../core/document/registry';
	import { getSettings, saveSettings } from '../../services/settingsService';
	import {
		MODELS,
		DEFAULT_QUALITY,
		detectBackend,
		hasCachedModel,
		removeBackgroundFromLayer,
		BackgroundRemovalError,
		type BackgroundRemovalQuality,
		type BackgroundRemovalProgress,
		type InferenceBackend
	} from '../../ai/background-removal';

	interface Props {
		payload: AiBackgroundRemovalPayload;
	}
	let { payload }: Props = $props();

	interface AiSettings {
		quality: BackgroundRemovalQuality;
		/** Qualities the user already agreed to download. First run per
		 * model asks explicitly; the answer persists here. */
		downloadGranted: BackgroundRemovalQuality[];
		/** Backend pin: 'auto' detects WebGPU with CPU fallback; an explicit
		 * choice runs pinned with NO fallback (diagnostics, broken drivers). */
		backend: 'auto' | InferenceBackend;
	}
	const SETTINGS_KEY = 'ai.backgroundRemoval';
	const DEFAULT_SETTINGS: AiSettings = {
		quality: DEFAULT_QUALITY,
		downloadGranted: [],
		backend: 'auto'
	};

	type Status = 'idle' | 'working' | 'error';

	let status = $state<Status>('idle');
	const saved = getSettings<AiSettings>(SETTINGS_KEY, DEFAULT_SETTINGS);
	let settings = $state<AiSettings>(saved);
	let quality = $state<BackgroundRemovalQuality>(saved.quality);
	/** null while the IndexedDB existence check is in flight. */
	let cached = $state<boolean | null>(null);
	/** First-run question: model missing AND no stored consent for it. */
	const needsConsent = $derived(cached === false && !settings.downloadGranted.includes(quality));
	let backend = $state<InferenceBackend | null>(null);
	let backendNote = $state<string | null>(null);
	let backendReady = $state(false);
	let webgpuAvailable = $state(false);
	let adapterHighOk = $state(false);
	let progress = $state<BackgroundRemovalProgress | null>(null);
	let error = $state<string | null>(null);
	/** Transient "Copied" confirmation on the error block's copy button. */
	let copied = $state(false);
	let copiedTimer: ReturnType<typeof setTimeout> | null = null;

	/** Copies the raw error text. Runtime messages carry URLs and ORT
	 * internals, so people paste them into bug reports — the button exists
	 * because dragging a selection inside a chrome panel is fiddly. */
	async function copyError(): Promise<void> {
		if (!error) return;
		try {
			await navigator.clipboard.writeText(error);
		} catch {
			// Clipboard API unavailable (permissions / insecure context):
			// fall back to the classic hidden-textarea copy.
			const ta = document.createElement('textarea');
			ta.value = error;
			ta.setAttribute('readonly', '');
			ta.style.position = 'fixed';
			ta.style.top = '-1000px';
			ta.style.opacity = '0';
			document.body.appendChild(ta);
			ta.select();
			try {
				document.execCommand('copy');
			} catch {
				/* nothing else to try */
			}
			ta.remove();
		}
		copied = true;
		if (copiedTimer) clearTimeout(copiedTimer);
		copiedTimer = setTimeout(() => (copied = false), 1400);
	}
	$effect(() => () => {
		if (copiedTimer) clearTimeout(copiedTimer);
	});
	let sourceLabel = $state('…');
	let runToken = 0;
	let aborter: AbortController | null = null;
	/** Effective backend: explicit pin wins, otherwise auto-detect. */
	const effectiveBackend = $derived<'auto' | InferenceBackend>(
		settings.backend === 'auto' ? (backend ?? 'auto') : settings.backend
	);
	const highSupported = $derived(
		effectiveBackend === 'webgpu' && webgpuAvailable && adapterHighOk
	);
	const highBlockReason = $derived(
		effectiveBackend === 'wasm'
			? m.high_needs_webgpu_cpu_pinned()
			: !webgpuAvailable
				? m.needs_webgpu_unavailable_here()
				: !adapterHighOk
					? m.adapter_reports_too_few_storage_buffers()
					: null
	);

	function fmtMB(bytes: number): string {
		return `${(bytes / 1048576).toFixed(1)} MB`;
	}

	function phaseLabel(p: BackgroundRemovalProgress): string {
		const model = MODELS[p.quality];
		switch (p.phase) {
			case 'downloading':
				return m.downloading_model({ model: model.label, byteSize: fmtMB(model.byteSize) });
			case 'loading':
				return p.fromCache
					? m.loading_cached_model({ model: model.label })
					: m.loading_model({ model: model.label });
			case 'inferring':
				return m.removing_background({ backend: p.backend === 'webgpu' ? 'WebGPU' : 'CPU' });
			case 'compositing':
				return m.applying_mask_at_full_resolution();
			case 'done':
				return m.done();
		}
	}

	function persistSettings(): void {
		saveSettings(SETTINGS_KEY, settings);
	}

	async function refreshCached(): Promise<void> {
		cached = null;
		try {
			cached = await hasCachedModel(MODELS[quality]);
		} catch {
			cached = false;
		}
	}

	onMount(() => {
		const doc = documentRegistry.active;
		const layer =
			doc?.layers.find((l) => l.id === payload.layerId) ?? doc?.activeLayer ?? null;
		sourceLabel = layer ? `"${layer.name}" (${doc!.width} × ${doc!.height})` : m.no_layer();
		void refreshCached();
		void detectBackend().then((info) => {
			backend = info.backend;
			backendNote = info.note;
			backendReady = true;
			webgpuAvailable = info.webgpuAvailable;
			adapterHighOk = info.highQualitySupported;
			// Never strand the user on an unusable option.
			if (quality === 'high' && !(backend === 'webgpu' && info.webgpuAvailable && info.highQualitySupported)) {
				quality = 'balanced';
				settings = { ...settings, quality };
				persistSettings();
			}
		});
	});

	function setQuality(q: BackgroundRemovalQuality): void {
		if (status === 'working' || q === quality) return;
		quality = q;
		settings = { ...settings, quality: q };
		persistSettings();
		void refreshCached();
	}

	function setBackend(b: 'auto' | InferenceBackend): void {
		if (status === 'working' || b === settings.backend) return;
		// CPU cannot run the High tier: drop to Balanced with it.
		const q = b === 'wasm' && quality === 'high' ? 'balanced' : quality;
		quality = q;
		settings = { ...settings, backend: b, quality: q };
		persistSettings();
	}

	/** Quality and engine back to their defaults (download consent is kept). */
	function resetAll(): void {
		if (status === 'working') return;
		setBackend(DEFAULT_SETTINGS.backend);
		setQuality(DEFAULT_SETTINGS.quality);
	}

	async function start(): Promise<void> {
		if (status === 'working') return;
		// First run per model: the primary button IS the consent — recording
		// it here means later opens skip the question for this model.
		if (needsConsent && !settings.downloadGranted.includes(quality)) {
			settings = { ...settings, downloadGranted: [...settings.downloadGranted, quality] };
			persistSettings();
		}
		status = 'working';
		error = null;
		copied = false;
		progress = null;
		const token = ++runToken;
		aborter = new AbortController();
		const stale = () => token !== runToken;
		try {
			await removeBackgroundFromLayer(payload.layerId, {
				quality,
				signal: aborter.signal,
				isStale: stale,
				onProgress: (p) => {
					if (!stale()) progress = p;
				},
				// One debug-level line per run: input/logit/matte stats make
				// "empty cutout" reports diagnosable from the console.
				onDebug: (d) => console.debug(`[bg-removal] ${JSON.stringify(d)}`),
				// Explicit pin runs isolated with NO fallback — that is the
				// point of pinning (diagnostics, broken drivers).
				backendOverride: settings.backend === 'auto' ? undefined : settings.backend
			});
			if (!stale()) closeDialog();
		} catch (err) {
			if (stale() || (err instanceof BackgroundRemovalError && err.code === 'aborted')) {
				closeDialog();
				return;
			}
			error =
				err instanceof BackgroundRemovalError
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

<MovableDialog title={m.remove_background_2()} onClose={cancel} width={380}>
	<div class="ai-body">
		<p class="ai-source">{m.source_layer()} <strong>{sourceLabel}</strong></p>
		<p class="ai-note">{m.runs_entirely_in_this_browser_no_upload_no()}</p>

		<div class="seg ai-quality" role="group" aria-label={m.model_quality()}>
			<button
				class="seg-btn"
				class:on={quality === 'balanced'}
				onclick={() => setQuality('balanced')}
				disabled={status === 'working'}
				title={MODELS.balanced.detail}
			>
				{m.balanced_512()}
			</button>
			<button
				class="seg-btn"
				class:on={quality === 'high'}
				onclick={() => setQuality('high')}
				disabled={status === 'working' || !highSupported}
				title={highSupported
					? MODELS.high.detail
					: m.high_quality_unavailable({ highBlockReason: highBlockReason ?? m.unknown_reason() })}
			>
				{m.high_1024()}
			</button>
		</div>
		<p class="ai-detail">
			{quality === 'balanced' ? MODELS.balanced.detail : MODELS.high.detail}
			{quality === 'high' ? m.downloads_only_when_you_run_it() : m.downloads_once_then_reused_offline()}
		</p>

		<div class="seg ai-quality" role="group" aria-label={m.execution_backend()}>
			<button
				class="seg-btn"
				class:on={settings.backend === 'auto'}
				onclick={() => setBackend('auto')}
				disabled={status === 'working'}
				title={m.detect_webgpu_fall_back_to_cpu_when_its()}
			>
				{m.auto()}
			</button>
			<button
				class="seg-btn"
				class:on={settings.backend === 'webgpu'}
				onclick={() => setBackend('webgpu')}
				disabled={status === 'working'}
				title={m.webgpu_only_no_fallback_for_diagnostics()}
			>
				{m.gpu()}
			</button>
			<button
				class="seg-btn"
				class:on={settings.backend === 'wasm'}
				onclick={() => setBackend('wasm')}
				disabled={status === 'working'}
				title={m.cpu_only_no_fallback_slower_but()}
			>
				{m.cpu()}
			</button>
		</div>

		{#if needsConsent}
			<p class="ai-consent" role="group" aria-label={m.download_consent()}>
				{m.first_run_needs_a_one_time_download_the({ quality: MODELS[quality].label, byteSize: fmtMB(MODELS[quality].byteSize) })}
			</p>
		{/if}

		<p class="ai-backend" aria-live="polite">
			{#if settings.backend !== 'auto'}
				{m.backend_pinned({ backend: settings.backend === 'webgpu' ? m.gpu_no_fallback() : m.cpu_no_fallback() })}
			{:else if !backendReady}
				{m.detecting_hardware()}
			{:else if backend === 'webgpu'}
				{m.backend_webgpu_auto_cpu_fallback()}
			{:else}
				{m.backend_cpu_fallback({ backendNote: backendNote ?? m.processing_will_be_slower() })}
			{/if}
		</p>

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
				<button class="ai-error-copy" onclick={copyError} title={m.copy_this_message_to_the_clipboard()}>
					{copied ? m.copied_2() : m.copy()}
				</button>
			</div>
		{/if}
	</div>

	{#snippet footerLeft()}
		<DialogViewToggles onReset={resetAll} resetDisabled={status === 'working' || (quality === DEFAULT_SETTINGS.quality && settings.backend === DEFAULT_SETTINGS.backend)} />
	{/snippet}

	{#snippet actions()}
		{#if status === 'working'}
			<button class="btn-secondary" onclick={cancel}>{m.cancel()}</button>
			<button class="btn-primary" disabled>{m.working()}</button>
		{:else if needsConsent}
			<button class="btn-secondary" onclick={cancel}>{m.not_now()}</button>
			<button class="btn-primary" onclick={start}>
				{m.download({ byteSize: fmtMB(MODELS[quality].byteSize) })}
			</button>
		{:else}
			<button class="btn-secondary" onclick={cancel}>{m.close()}</button>
			<button class="btn-primary" onclick={start}>
				{status === 'error' ? m.retry() : cached === false ? m.download_remove_background() : m.remove_background_2()}
			</button>
		{/if}
	{/snippet}
</MovableDialog>
