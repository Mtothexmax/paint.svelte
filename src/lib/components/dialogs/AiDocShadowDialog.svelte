<script lang="ts">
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
	let backendText = $state('Detecting hardware…');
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
				return `Downloading model (${sizeMB} MB)…`;
			case 'loading':
				return p.fromCache ? 'Loading cached model…' : 'Loading model…';
			case 'inferring':
				return `Removing shadows (${p.backend === 'webgpu' ? 'WebGPU' : 'CPU'})…`;
			case 'compositing':
				return 'Applying the lighting correction at full resolution…';
			case 'done':
				return 'Done.';
		}
	}

	function persist(): void {
		saveSettings(SETTINGS_KEY, settings);
	}

	onMount(() => {
		const doc = documentRegistry.active;
		const layer = doc?.layers.find((l) => l.id === payload.layerId) ?? doc?.activeLayer ?? null;
		sourceLabel = layer ? `"${layer.name}" (${doc!.width} × ${doc!.height})` : 'no layer';
		void hasCachedDocShadowModel(DOC_SHADOW_MODEL)
			.then((c) => (cached = c))
			.catch(() => (cached = false));
		void detectBackend().then((info) => {
			backendText =
				info.backend === 'webgpu'
					? 'Backend: WebGPU (CPU fallback if the GPU fails).'
					: `Backend: CPU. ${info.note ?? 'Processing will be slower.'}`;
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
					: `Unexpected error (${err instanceof Error ? err.message : 'unknown'}).`;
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

<MovableDialog title="Remove Document Shadows" onClose={cancel} width={380}>
	<div class="ai-body">
		<p class="ai-source">Source layer: <strong>{sourceLabel}</strong></p>
		<p class="ai-note">
			Removes shadows and uneven lighting from a photographed page so the paper turns evenly white.
			Runs entirely in this browser — no upload. The original layer is kept; the result lands on a new
			layer above it.
		</p>

		<div class="seg ai-quality" role="group" aria-label="Quality">
			<button
				class="seg-btn"
				class:on={settings.quality === 'fast'}
				onclick={() => setQuality('fast')}
				disabled={status === 'working'}
				title="Faster; may leave a faint grey trace of soft shadows"
			>
				{QUALITY_LABEL.fast}
			</button>
			<button
				class="seg-btn"
				class:on={settings.quality === 'high'}
				onclick={() => setQuality('high')}
				disabled={status === 'working'}
				title="Slower; removes soft shadows almost completely"
			>
				{QUALITY_LABEL.high}
			</button>
		</div>
		<p class="ai-detail">
			{settings.quality === 'high'
				? 'Analyses the page at 1024 px — best for cast shadows (hands, phones).'
				: 'Analyses the page at 512 px — about 4× faster, good for mild uneven light.'}
			Text keeps the original sharpness either way.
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
			Whiten paper (scanned look)
		</label>

		{#if needsConsent}
			<p class="ai-consent" role="group" aria-label="Download consent">
				First run needs a one-time download: the DocShadow model ({sizeMB} MB) from Hugging Face. It is
				stored in this browser's cache and reused offline — your images never leave this device.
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

		<p class="ai-detail">
			Model: DocShadow (Li et al., ICCV 2023), MIT license.
		</p>
	</div>

	{#snippet footerLeft()}
		<DialogViewToggles onReset={resetAll} resetDisabled={status === 'working' || (settings.quality === DEFAULT_SETTINGS.quality && settings.whitenPaper === DEFAULT_SETTINGS.whitenPaper)} />
	{/snippet}

	{#snippet actions()}
		{#if status === 'working'}
			<button class="btn-secondary" onclick={cancel}>Cancel</button>
			<button class="btn-primary" disabled>Working…</button>
		{:else if needsConsent}
			<button class="btn-secondary" onclick={cancel}>Not now</button>
			<button class="btn-primary" onclick={start}>Download ({sizeMB} MB)</button>
		{:else}
			<button class="btn-secondary" onclick={cancel}>Close</button>
			<button class="btn-primary" onclick={start}>
				{status === 'error' ? 'Retry' : 'Remove Shadows'}
			</button>
		{/if}
	{/snippet}
</MovableDialog>
