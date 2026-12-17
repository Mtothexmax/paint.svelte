<script lang="ts">
	import { m as msg } from '../../i18n';
	import DialogViewToggles from '../common/DialogViewToggles.svelte';
	import './AiBackgroundRemovalDialog.css';
	// Layer: components. Progress dialog for AI upscaling (Real-ESRGAN or
	// Swin2SR via ONNX Runtime Web). The work lives in lib/ai/upscale — this
	// component only renders state: idle → downloading (first run) / loading →
	// inferring (per tile) → done, plus model/factor choice, consent, errors.
	import { onMount } from 'svelte';
	import MovableDialog from '../common/MovableDialog.svelte';
	import { closeDialog } from '../../services/dialogService';
	import { documentRegistry } from '../../core/document/registry';
	import { getSettings, saveSettings } from '../../services/settingsService';
	import {
		UPSCALE_MODELS,
		DEFAULT_UPSCALE_MODEL,
		MAX_OUTPUT_SIDE,
		detectBackend,
		hasCachedUpscaleModel,
		upscaleDocument,
		AiModelError,
		type UpscaleProgress,
		type UpscaleModelId
	} from '../../ai/upscale';

	const SETTINGS_KEY = 'ai.upscale';
	interface UpscaleSettings {
		model: UpscaleModelId;
		factor: number;
		/** Models whose one-time download the user already agreed to. */
		granted: UpscaleModelId[];
	}
	const DEFAULTS: UpscaleSettings = { model: DEFAULT_UPSCALE_MODEL, factor: 2, granted: [] };
	const loaded = getSettings<UpscaleSettings>(SETTINGS_KEY, DEFAULTS);
	let settings = $state<UpscaleSettings>({
		...DEFAULTS,
		...loaded,
		model: loaded.model in UPSCALE_MODELS ? loaded.model : DEFAULT_UPSCALE_MODEL,
		granted: Array.isArray(loaded.granted) ? loaded.granted : []
	});
	const model = $derived(UPSCALE_MODELS[settings.model]);
	const scale = $derived(model.factors.includes(settings.factor) ? settings.factor : model.factors[0]);

	type Status = 'idle' | 'working' | 'error';
	let status = $state<Status>('idle');
	let cachedMap = $state<Partial<Record<UpscaleModelId, boolean>>>({});
	const cached = $derived(cachedMap[settings.model] ?? null);
	const needsConsent = $derived(cached === false && !settings.granted.includes(settings.model));
	let backendText = $state(msg.detecting_hardware());
	let isCpu = $state(false);
	let progress = $state<UpscaleProgress | null>(null);
	/** Ticks while a run is in progress (elapsed-time readout). */
	let now = $state(0);
	$effect(() => {
		if (status !== 'working') return;
		now = performance.now();
		const id = setInterval(() => (now = performance.now()), 250);
		return () => clearInterval(id);
	});
	const runningOn = $derived(
		!progress?.backend
			? null
			: progress.backend === 'webgpu'
				? msg.gpu_webgpu()
				: (progress.cpuThreads ?? 1) === 1
					? msg.cpu_1_thread()
					: msg.cpu_threads({ threads: progress.cpuThreads! })
	);
	const elapsed = $derived(progress?.startedAt ? Math.max(0, (now - progress.startedAt) / 1000) : null);
	let error = $state<string | null>(null);
	let docW = $state(0);
	let docH = $state(0);
	let layerCount = $state(0);
	let runToken = 0;
	let aborter: AbortController | null = null;

	const sizeMB = $derived((model.byteSize / 1048576).toFixed(1));
	const fmtMB = (b: number) => `${(b / 1048576).toFixed(1)} MB`;
	const tooBig = $derived(docW * scale > MAX_OUTPUT_SIDE || docH * scale > MAX_OUTPUT_SIDE);
	const megapixels = $derived((docW * docH) / 1e6);

	function phaseLabel(p: UpscaleProgress): string {
		switch (p.phase) {
			case 'downloading':
				return msg.downloading_model_mb({ sizeMB });
			case 'loading':
				return p.fromCache ? msg.loading_cached_model_more() : msg.loading_model_more();
			case 'inferring':
				return msg.upscaling({ backend: p.backend === 'webgpu' ? 'WebGPU' : 'CPU', detail: p.detail ? ` — ${p.detail}` : '' });
			case 'compositing':
				return msg.assembling_the_result();
			case 'done':
				return msg.done();
		}
	}

	onMount(() => {
		const doc = documentRegistry.active;
		docW = doc?.width ?? 0;
		docH = doc?.height ?? 0;
		layerCount = doc?.layers.filter((l) => l.kind === 'raster').length ?? 0;
		for (const id of Object.keys(UPSCALE_MODELS) as UpscaleModelId[]) {
			void hasCachedUpscaleModel(id)
				.then((c) => (cachedMap = { ...cachedMap, [id]: c }))
				.catch(() => (cachedMap = { ...cachedMap, [id]: false }));
		}
		void detectBackend().then((info) => {
			isCpu = info.backend !== 'webgpu';
			backendText =
				info.backend === 'webgpu'
					? msg.backend_webgpu_cpu_fallback_if_the_gpu_fails()
					: msg.backend_cpu_note({ note: info.note ?? '' });
		});
	});

	async function start(): Promise<void> {
		if (status === 'working' || tooBig) return;
		if (needsConsent) {
			settings = { ...settings, granted: [...settings.granted, settings.model] };
			saveSettings(SETTINGS_KEY, settings);
		}
		status = 'working';
		error = null;
		progress = null;
		const token = ++runToken;
		aborter = new AbortController();
		const stale = () => token !== runToken;
		try {
			await upscaleDocument({
				model: settings.model,
				factor: scale,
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
				err instanceof AiModelError ? err.message : msg.unexpected_error({ message: err instanceof Error ? err.message : msg.unknown_error() });
			status = 'error';
		} finally {
			if (!stale()) aborter = null;
		}
	}

	function choose(patch: Partial<UpscaleSettings>): void {
		if (status === 'working') return;
		settings = { ...settings, ...patch };
		saveSettings(SETTINGS_KEY, settings);
	}

	function cancel(): void {
		runToken++;
		aborter?.abort();
		aborter = null;
		closeDialog();
	}
</script>

<MovableDialog title={msg.ai_upscale()} onClose={cancel} width={380}>
	<div class="ai-body">
		<p class="ai-source">
			<strong>{docW} × {docH}</strong> → <strong>{docW * scale} × {docH * scale}</strong>
			{#if layerCount > 1}{msg.layers({ layerCount })}{/if}
		</p>
		<p class="ai-note">
			{msg.enlarges_the_whole_image_with_a_super()}
		</p>

		<div class="seg ai-quality" role="group" aria-label={msg.model()}>
			{#each Object.values(UPSCALE_MODELS) as m (m.id)}
				<button
					class="seg-btn"
					class:on={settings.model === m.id}
					onclick={() => choose({ model: m.id })}
					disabled={status === 'working'}
				>
					{m.label}
				</button>
			{/each}
		</div>
		<p class="ai-detail">
			{settings.model === 'realesrgan'
				? msg.small_and_fast_4_9_mb_also_fine_on_phones()
				: msg.heavy_transformer_54_mb_very_faithful_but()}
		</p>
		{#if model.factors.length > 1}
			<div class="seg ai-quality" role="group" aria-label={msg.factor()}>
				{#each model.factors as f (f)}
					<button
						class="seg-btn"
						class:on={scale === f}
						onclick={() => choose({ factor: f })}
						disabled={status === 'working'}
					>
						×{f}
					</button>
				{/each}
			</div>
		{/if}

		{#if tooBig}
			<div class="ai-error" role="alert">
				<p class="ai-error-text">
					{msg.the_result_would_exceed_px_per_side_reduce({ max: MAX_OUTPUT_SIDE })}
				</p>
			</div>
		{:else if megapixels > 1 && isCpu}
			<p class="ai-detail">{msg.mp_on_the_cpu_can_take_a_long_time({ megapixels: megapixels.toFixed(1) })}</p>
		{/if}

		{#if needsConsent}
			<p class="ai-consent" role="group" aria-label={msg.download_consent()}>
				{msg.first_run_needs_a_one_time_download_the_3({ model: model.label.replace(/ \(.*\)$/, ''), sizeMB })}
			</p>
		{/if}

		{#if status === 'working' && runningOn && elapsed !== null}
			<!-- What is ACTUALLY running (after any GPU → CPU fallback). -->
			<p class="ai-backend" aria-live="polite">
				{msg.running_on()} <strong>{runningOn}</strong> · {elapsed.toFixed(1)} s
			</p>
		{:else}
			<p class="ai-backend" aria-live="polite">{backendText}</p>
		{/if}
		{#if progress?.fallbackReason}
			<div class="ai-error" role="alert">
				<p class="ai-error-text">
					{msg.webgpu_failed_continuing_on_the_cpu_which_is({ fallbackReason: progress.fallbackReason })}
				</p>
			</div>
		{/if}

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
					{:else if progress.fromCache && progress.phase === 'loading'}
						{msg.from_local_cache()}
					{/if}
				</div>
			</div>
		{/if}

		{#if status === 'error' && error}
			<div class="ai-error" role="alert">
				<p class="ai-error-text">{error}</p>
			</div>
		{/if}

		<p class="ai-detail">{msg.model_2({ credit: model.credit, license: model.license })}</p>
	</div>

	{#snippet footerLeft()}
		<DialogViewToggles onReset={() => choose({ model: DEFAULTS.model, factor: DEFAULTS.factor })} resetDisabled={status === 'working' || (settings.model === DEFAULTS.model && settings.factor === DEFAULTS.factor)} />
	{/snippet}

	{#snippet actions()}
		{#if status === 'working'}
			<button class="btn-secondary" onclick={cancel}>{msg.cancel()}</button>
			<button class="btn-primary" disabled>{msg.working()}</button>
		{:else if needsConsent}
			<button class="btn-secondary" onclick={cancel}>{msg.not_now()}</button>
			<button class="btn-primary" onclick={start} disabled={tooBig}>{msg.download_mb({ sizeMB })}</button>
		{:else}
			<button class="btn-secondary" onclick={cancel}>{msg.close()}</button>
			<button class="btn-primary" onclick={start} disabled={tooBig}>
				{status === 'error' ? msg.retry() : msg.upscale_x({ scale })}
			</button>
		{/if}
	{/snippet}
</MovableDialog>
