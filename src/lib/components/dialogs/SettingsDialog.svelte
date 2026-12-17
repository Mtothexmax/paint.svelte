<script lang="ts">
	// Layer: components. File ▸ Settings: tabs down the left side —
	// General (language, layout, checkerboard), Shortcuts, Plugins, Privacy (the privacy policy) and
	// About (version, links, licence).
	import { changeLanguage, getLocale, LANGUAGE_NAMES, locales, m, type Locale } from '../../i18n';
	import { persistSession } from '../../services/sessionService';
	import { base } from '$app/paths';
	import MovableDialog from '../common/MovableDialog.svelte';
	import ShortcutSettings from './ShortcutSettings.svelte';
	import PluginSettings from './PluginSettings.svelte';
	import SegButton from '../common/SegButton.svelte';
	import { closeDialog } from '../../services/dialogService';
	import { commands } from '../../services/commandRegistry';
	import { layoutMode, setLayoutMode } from '../../state/mobile';
	import FilterSlider from '../common/FilterSlider.svelte';
	import { JPEG_DEFAULTS, jpegSettings, setJpegSettings } from '../../state/jpeg';
	import { checkerTheme } from '../../state/view';
	import { showRecentImages } from '../../state/recent';
	import { autoUpdateCheck, checkNow, setAutoUpdateCheck } from '../../services/updateService';
	import { updateWay } from '../../platform/updates';
	import { isDesktopApp } from '../../platform/desktopFiles';
	import favicon from '$lib/assets/favicon.svg';

	type Tab = 'general' | 'shortcuts' | 'plugins' | 'privacy' | 'about';
	const TABS: { id: Tab; label: string }[] = [
		{ id: 'general', label: m.general() },
		{ id: 'shortcuts', label: m.shortcuts() },
		{ id: 'plugins', label: m.plugins() },
		{ id: 'privacy', label: m.privacy() },
		{ id: 'about', label: m.about() }
	];
	let tab = $state<Tab>('general');

	const version = __APP_VERSION__;
	const inApp = typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
	const platform = inApp ? m.desktop_android_app() : m.web_app();

	/** Web app and store installs: nothing to look for here. */
	let updatable = $state(false);
	void updateWay().then((way) => (updatable = way !== 'none'), () => {});
	let updateNote = $state('');
	async function lookForUpdate(): Promise<void> {
		updateNote = m.looking();
		try {
			if (!(await checkNow())) updateNote = m.you_have_the_latest_version();
		} catch {
			updateNote = m.could_not_reach_github();
		}
	}

	async function switchTo(locale: Locale): Promise<void> {
		if (locale === getLocale()) return;
		// The page is loaded anew: the open images have to be safe first.
		await persistSession().catch(() => {});
		changeLanguage(locale);
	}

	function setChecker(theme: 'dark' | 'bright'): void {
		if ($checkerTheme !== theme) commands.run(theme === 'dark' ? 'view.checkerDark' : 'view.checkerBright');
	}
</script>

<MovableDialog title={m.settings()} onClose={closeDialog} width={640}>
	<div class="st">
		<nav class="st-tabs" aria-label={m.settings_sections()}>
			{#each TABS as t (t.id)}
				<button type="button" class="st-tab" class:on={tab === t.id} aria-current={tab === t.id} onclick={() => (tab = t.id)}>
					{t.label}
				</button>
			{/each}
		</nav>

		<section class="st-page">
			{#if tab === 'general'}
				<h2>{m.language()}</h2>
				<div class="seg" role="group" aria-label={m.language()}>
					{#each locales as l (l)}
						<SegButton on={getLocale() === l} onclick={() => void switchTo(l)} label={LANGUAGE_NAMES[l]} />
					{/each}
				</div>
				<p class="st-hint">{m.language_hint()}</p>

				<h2>{m.layout()}</h2>
				<div class="seg" role="group" aria-label={m.layout()}>
					<SegButton on={$layoutMode === 'auto'} onclick={() => setLayoutMode('auto')} label={m.automatic()} title={m.phone_layout_on_phones_and_the_android_app()} />
					<SegButton on={$layoutMode === 'desktop'} onclick={() => setLayoutMode('desktop')} label={m.desktop()} />
					<SegButton on={$layoutMode === 'mobile'} onclick={() => setLayoutMode('mobile')} label={m.mobile()} />
				</div>
				<p class="st-hint">{m.automatic_uses_the_phone_layout_on_phones()}</p>

				{#if isDesktopApp()}
					<h2>{m.start_screen()}</h2>
					<label class="st-check">
						<input type="checkbox" bind:checked={$showRecentImages} />
						{m.show_recently_opened_images()}
					</label>
				{/if}

				<h2>{m.transparency_checkerboard()}</h2>
				<div class="seg" role="group" aria-label={m.checkerboard()}>
					<SegButton on={$checkerTheme === 'dark'} onclick={() => setChecker('dark')} label={m.dark()} />
					<SegButton on={$checkerTheme === 'bright'} onclick={() => setChecker('bright')} label={m.bright()} />
				</div>

				<h2>{m.jpeg_files()}</h2>
				<FilterSlider
					label={m.quality()}
					min={1}
					max={100}
					step={1}
					default={JPEG_DEFAULTS.quality}
					unit="%"
					bind:value={() => $jpegSettings.quality, (quality) => setJpegSettings({ quality })}
				/>
				<label class="st-check st-below">
					<input type="checkbox" checked={!$jpegSettings.ask} onchange={(e) => setJpegSettings({ ask: !e.currentTarget.checked })} />
					{m.jpeg_always_this_quality()}
				</label>
				<p class="st-hint">{$jpegSettings.ask ? m.jpeg_ask_hint() : m.jpeg_always_hint()}</p>

				{#if updatable}
					<h2>{m.updates()}</h2>
					<label class="st-check">
						<input type="checkbox" checked={$autoUpdateCheck} onchange={(e) => setAutoUpdateCheck(e.currentTarget.checked)} />
						{m.look_for_a_new_version_when_the_app_starts()}
					</label>
					<p class="st-update">
						<button type="button" class="mini-btn" onclick={lookForUpdate}>{m.check_now()}</button>
						<span aria-live="polite">{updateNote}</span>
					</p>
				{/if}
			{:else if tab === 'shortcuts'}
				<ShortcutSettings />
			{:else if tab === 'plugins'}
				<PluginSettings />
			{:else if tab === 'privacy'}
				<iframe class="st-privacy" title={m.privacy_policy()} src="{base}/privacy.html"></iframe>
			{:else}
				<div class="st-about">
					<img src={favicon} alt="" class="st-logo" draggable="false" />
					<div>
						<h2 class="st-name">Paint.svelte</h2>
						<p class="st-version">{m.version_2({ version, platform })}</p>
					</div>
				</div>
				<p>{m.a_fast_free_image_editor_with_layers()}</p>
				<ul class="st-links">
					<li><a href="https://mtothexmax.github.io/paint.svelte/" target="_blank" rel="noopener">{m.web_version()}</a></li>
					<li><a href="https://github.com/Mtothexmax/paint.svelte" target="_blank" rel="noopener">{m.source_code_on_github()}</a></li>
					<li><a href="https://github.com/Mtothexmax/paint.svelte/issues" target="_blank" rel="noopener">{m.report_a_problem()}</a></li>
				</ul>
				<p class="st-hint">{m.licensed_under_the_mit_license()}</p>
				<p class="st-hint">{m.tool_icons_redrawn_after_paint_js_labystudio()}</p>
			{/if}
		</section>
	</div>

	{#snippet actions()}
		<button class="btn-primary" onclick={closeDialog}>{m.close()}</button>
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
	.st-below {
		margin-top: 10px;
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
