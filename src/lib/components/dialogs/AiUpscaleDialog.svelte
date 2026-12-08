<script lang="ts">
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
	let backendText = $state('Detecting hardware…');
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
				? 'GPU (WebGPU)'
				: `CPU (${progress.cpuThreads ?? 1} thread${(progress.cpuThreads ?? 1) === 1 ? '' : 's'})`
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
				return `Downloading model (${sizeMB} MB)…`;
			case 'loading':
				return p.fromCache ? 'Loading cached model…' : 'Loading model…';
			case 'inferring':
				return `Upscaling (${p.backend === 'webgpu' ? 'WebGPU' : 'CPU'})${p.detail ? ` — ${p.detail}` : ''}…`;
			case 'compositing':
				return 'Assembling the result…';
			case 'done':
				return 'Done.';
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
					? 'Backend: WebGPU (CPU fallback if the GPU fails).'
					: `Backend: CPU. ${info.note ?? ''}`;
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
				err instanceof AiModelError ? err.message : `Unexpected error (${err instanceof Error ? err.message : 'unknown'}).`;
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

<MovableDialog title="AI Upscale" onClose={cancel} width={380}>
	<div class="ai-body">
		<p class="ai-source">
			<strong>{docW} × {docH}</strong> → <strong>{docW * scale} × {docH * scale}</strong>
			{#if layerCount > 1}({layerCount} layers){/if}
		</p>
		<p class="ai-note">
			Enlarges the whole image with a super-resolution network: edges and fine detail are reconstructed
			instead of just interpolated. Runs entirely in this browser — no upload. One undo step reverts it.
		</p>

		<div class="seg ai-quality" role="group" aria-label="Model">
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
				? 'Small and fast (4.9 MB) — also fine on phones. Removes blur, noise and JPEG blocks; can invent some texture.'
				: 'Heavy transformer (54 MB) — very faithful, but takes minutes per megapixel even with WebGPU.'}
		</p>
		{#if model.factors.length > 1}
			<div class="seg ai-quality" role="group" aria-label="Factor">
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
					The result would exceed {MAX_OUTPUT_SIDE} px per side. Reduce the image size first.
				</p>
			</div>
		{:else if megapixels > 1 && isCpu}
			<p class="ai-detail">⚠ {megapixels.toFixed(1)} MP on the CPU can take a long time.</p>
		{/if}

		{#if needsConsent}
			<p class="ai-consent" role="group" aria-label="Download consent">
				First run needs a one-time download: the {model.label.replace(/ \(.*\)$/, '')} model ({sizeMB} MB) from
				Hugging Face. It is stored in this browser's cache and reused offline — your images never leave this
				device.
			</p>
		{/if}

		{#if status === 'working' && runningOn && elapsed !== null}
			<!-- What is ACTUALLY running (after any GPU → CPU fallback). -->
			<p class="ai-backend" aria-live="polite">
				Running on <strong>{runningOn}</strong> · {elapsed.toFixed(1)} s
			</p>
		{:else}
			<p class="ai-backend" aria-live="polite">{backendText}</p>
		{/if}
		{#if progress?.fallbackReason}
			<div class="ai-error" role="alert">
				<p class="ai-error-text">
					WebGPU failed ({progress.fallbackReason}) — continuing on the CPU, which is much slower.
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
						from local cache
					{/if}
				</div>
			</div>
		{/if}

		{#if status === 'error' && error}
			<div class="ai-error" role="alert">
				<p class="ai-error-text">{error}</p>
			</div>
		{/if}

		<p class="ai-detail">Model: {model.credit}, {model.license}.</p>
	</div>

	{#snippet footerLeft()}
		<DialogViewToggles onReset={() => choose({ model: DEFAULTS.model, factor: DEFAULTS.factor })} resetDisabled={status === 'working' || (settings.model === DEFAULTS.model && settings.factor === DEFAULTS.factor)} />
	{/snippet}

	{#snippet actions()}
		{#if status === 'working'}
			<button class="btn-secondary" onclick={cancel}>Cancel</button>
			<button class="btn-primary" disabled>Working…</button>
		{:else if needsConsent}
			<button class="btn-secondary" onclick={cancel}>Not now</button>
			<button class="btn-primary" onclick={start} disabled={tooBig}>Download ({sizeMB} MB)</button>
		{:else}
			<button class="btn-secondary" onclick={cancel}>Close</button>
			<button class="btn-primary" onclick={start} disabled={tooBig}>
				{status === 'error' ? 'Retry' : `Upscale ×${scale}`}
			</button>
		{/if}
	{/snippet}
</MovableDialog>
