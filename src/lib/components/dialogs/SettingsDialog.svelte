<script lang="ts">
	// Layer: components. File ▸ Settings: tabs down the left side —
	// General (layout, checkerboard), Shortcuts, Plugins, Privacy (the privacy policy) and
	// About (version, links, licence).
	import { base } from '$app/paths';
	import MovableDialog from '../common/MovableDialog.svelte';
	import ShortcutSettings from './ShortcutSettings.svelte';
	import PluginSettings from './PluginSettings.svelte';
	import SegButton from '../common/SegButton.svelte';
	import { closeDialog } from '../../services/dialogService';
	import { commands } from '../../services/commandRegistry';
	import { layoutMode, setLayoutMode } from '../../state/mobile';
	import { checkerTheme } from '../../state/view';
	import { showRecentImages } from '../../state/recent';
	import { autoUpdateCheck, checkNow, setAutoUpdateCheck } from '../../services/updateService';
	import { updateWay } from '../../platform/updates';
	import { isDesktopApp } from '../../platform/desktopFiles';
	import favicon from '$lib/assets/favicon.svg';

	type Tab = 'general' | 'shortcuts' | 'plugins' | 'privacy' | 'about';
	const TABS: { id: Tab; label: string }[] = [
		{ id: 'general', label: 'General' },
		{ id: 'shortcuts', label: 'Shortcuts' },
		{ id: 'plugins', label: 'Plugins' },
		{ id: 'privacy', label: 'Privacy' },
		{ id: 'about', label: 'About' }
	];
	let tab = $state<Tab>('general');

	const version = __APP_VERSION__;
	const inApp = typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
	const platform = inApp ? 'Desktop / Android app' : 'Web app';

	/** Web app and store installs: nothing to look for here. */
	let updatable = $state(false);
	void updateWay().then((way) => (updatable = way !== 'none'), () => {});
	let updateNote = $state('');
	async function lookForUpdate(): Promise<void> {
		updateNote = 'Looking…';
		try {
			if (!(await checkNow())) updateNote = 'You have the latest version.';
		} catch {
			updateNote = 'Could not reach GitHub.';
		}
	}

	function setChecker(theme: 'dark' | 'bright'): void {
		if ($checkerTheme !== theme) commands.run(theme === 'dark' ? 'view.checkerDark' : 'view.checkerBright');
	}
</script>

<MovableDialog title="Settings" onClose={closeDialog} width={640}>
	<div class="st">
		<nav class="st-tabs" aria-label="Settings sections">
			{#each TABS as t (t.id)}
				<button type="button" class="st-tab" class:on={tab === t.id} aria-current={tab === t.id} onclick={() => (tab = t.id)}>
					{t.label}
				</button>
			{/each}
		</nav>

		<section class="st-page">
			{#if tab === 'general'}
				<h2>Layout</h2>
				<div class="seg" role="group" aria-label="Layout">
					<SegButton on={$layoutMode === 'auto'} onclick={() => setLayoutMode('auto')} label="Automatic" title="Phone layout on phones and the Android app, desktop layout elsewhere" />
					<SegButton on={$layoutMode === 'desktop'} onclick={() => setLayoutMode('desktop')} label="Desktop" />
					<SegButton on={$layoutMode === 'mobile'} onclick={() => setLayoutMode('mobile')} label="Mobile" />
				</div>
				<p class="st-hint">Automatic uses the phone layout on phones and in the Android app.</p>

				{#if isDesktopApp()}
					<h2>Start screen</h2>
					<label class="st-check">
						<input type="checkbox" bind:checked={$showRecentImages} />
						Show recently opened images
					</label>
				{/if}

				<h2>Transparency checkerboard</h2>
				<div class="seg" role="group" aria-label="Checkerboard">
					<SegButton on={$checkerTheme === 'dark'} onclick={() => setChecker('dark')} label="Dark" />
					<SegButton on={$checkerTheme === 'bright'} onclick={() => setChecker('bright')} label="Bright" />
				</div>

				{#if updatable}
					<h2>Updates</h2>
					<label class="st-check">
						<input type="checkbox" checked={$autoUpdateCheck} onchange={(e) => setAutoUpdateCheck(e.currentTarget.checked)} />
						Look for a new version when the app starts
					</label>
					<p class="st-update">
						<button type="button" class="mini-btn" onclick={lookForUpdate}>Check now</button>
						<span aria-live="polite">{updateNote}</span>
					</p>
				{/if}
			{:else if tab === 'shortcuts'}
				<ShortcutSettings />
			{:else if tab === 'plugins'}
				<PluginSettings />
			{:else if tab === 'privacy'}
				<iframe class="st-privacy" title="Privacy policy" src="{base}/privacy.html"></iframe>
			{:else}
				<div class="st-about">
					<img src={favicon} alt="" class="st-logo" draggable="false" />
					<div>
						<h2 class="st-name">Paint.svelte</h2>
						<p class="st-version">Version {version} · {platform}</p>
					</div>
				</div>
				<p>A fast, free image editor with layers, selections, adjustments, effects and optional on-device AI. Your images never leave your device.</p>
				<ul class="st-links">
					<li><a href="https://mtothexmax.github.io/paint.svelte/" target="_blank" rel="noopener">Web version</a></li>
					<li><a href="https://github.com/Mtothexmax/paint.svelte" target="_blank" rel="noopener">Source code on GitHub</a></li>
					<li><a href="https://github.com/Mtothexmax/paint.svelte/issues" target="_blank" rel="noopener">Report a problem</a></li>
				</ul>
				<p class="st-hint">Licensed under the MIT License.</p>
				<p class="st-hint">Tool icons redrawn after paint.js, © LabyStudio, MIT License.</p>
			{/if}
		</section>
	</div>

	{#snippet actions()}
		<button class="btn-primary" onclick={closeDialog}>Close</button>
	{/snippet}
</MovableDialog>

<style>
	.st {
		display: flex;
		gap: 14px;
		min-height: 360px;
	}
	.st-tabs {
		flex: 0 0 130px;
		display: flex;
		flex-direction: column;
		gap: 2px;
		padding: 4px;
		border-radius: 7px;
		background: #0d0f11;
		box-shadow:
			0 2px 5px rgba(0, 0, 0, 0.7) inset,
			0 0 0 1px rgba(0, 0, 0, 0.8);
		align-self: flex-start;
	}
	.st-tab {
		text-align: left;
		padding: 7px 10px;
		border: 0;
		border-radius: 5px;
		background: transparent;
		color: #8d929c;
		font: inherit;
		font-size: 12.5px;
		font-weight: 500;
		cursor: pointer;
	}
	.st-tab:hover {
		color: #e7e9ee;
	}
	.st-tab.on {
		background: linear-gradient(180deg, #3d434c, #2c3138);
		box-shadow:
			0 1px 0 rgba(255, 255, 255, 0.13) inset,
			0 1px 3px rgba(0, 0, 0, 0.5);
		color: #fff;
	}
	.st-page {
		flex: 1 1 auto;
		min-width: 0;
		font-size: 12.5px;
		color: #c9ccd3;
	}
	.st-page h2 {
		margin: 4px 0 8px;
		font-size: 12px;
		font-weight: 600;
		letter-spacing: 0.02em;
		color: #e7e9ee;
	}
	.st-page h2:not(:first-child) {
		margin-top: 18px;
	}
	.st-hint {
		margin: 6px 0 0;
		font-size: 11px;
		color: #7d828c;
	}
	.st-check {
		display: flex;
		align-items: center;
		gap: 8px;
		cursor: pointer;
	}
	.st-update {
		display: flex;
		align-items: center;
		gap: 10px;
		margin: 8px 0 0;
	}
	.st-privacy {
		width: 100%;
		height: 420px;
		border: 1px solid rgba(0, 0, 0, 0.6);
		border-radius: 6px;
		background: #111214;
	}
	.st-about {
		display: flex;
		align-items: center;
		gap: 12px;
		margin-bottom: 10px;
	}
	.st-logo {
		width: 48px;
		height: 48px;
	}
	.st-name {
		margin: 0 !important;
		font-size: 16px !important;
	}
	.st-version {
		margin: 2px 0 0;
		color: #9aa0aa;
		font-variant-numeric: tabular-nums;
		user-select: text;
		-webkit-user-select: text;
	}
	.st-links {
		margin: 10px 0 0;
		padding-left: 18px;
	}
	.st-links a {
		color: var(--accent-text);
	}
	/* Phones: sections above the page instead of beside it. */
	@media (max-width: 560px) {
		.st {
			flex-direction: column;
		}
		.st-tabs {
			flex: 0 0 auto;
			flex-direction: row;
			align-self: stretch;
		}
		.st-tab {
			flex: 1 1 auto;
			padding: 7px 6px;
			text-align: center;
		}
	}
</style>
