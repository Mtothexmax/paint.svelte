<script lang="ts">
	// Layer: components. Renders the declarative menu tree; reads command
	// metadata (label/shortcut/enabled) from the CommandRegistry. Every entry
	// shows a small icon.
	import RecentGallery from '../start/RecentGallery.svelte';
	import { recentImages } from '../../state/recent';
	import { onMount } from 'svelte';
	import { menus, adjustmentGroups } from '../../services/menuService';
	import { commands } from '../../services/commandRegistry';
	import { lastApplied } from '../../state/repeat';
	import { effectCatalog } from '../../effects';
	import { commandIcons } from '../../services/commandIcons';
	import EffectBrowserMenu from '../common/EffectBrowserMenu.svelte';
	import type { MenuEntry } from '../../services/menuService';
	import BrightnessContrastSvg from '@material-symbols/svg-400/rounded/contrast.svg?raw';

	const CATEGORY: Record<string, 'effects' | 'adjustments'> = {
		Effects: 'effects',
		Adjustments: 'adjustments'
	};

	/** Shared command icons + effect icons once the (lazy) catalog has loaded. */
	const COMMAND_ICONS = $derived(commandIcons($effectCatalog));

	/** Raw inline SVG markup per command (rendered via {@html}, exact color). */
	const COMMAND_SVG_ICONS: Record<string, string> = {
		'adjustments.brightCont': BrightnessContrastSvg,
		'effects.brightCont': BrightnessContrastSvg
	};
	const LABEL_ICONS: Record<string, string> = {
		'Cut': '✂️',
		'Copy': '📄',
		'Paste': '📋',
		'Resize…': '📐',
		'Canvas Size…': '⬜',
		'Rotate 90°': '🔄',
		'Crop to Selection': '✂️',
		'Merge Down': '⇩',
		'Brightness…': '☀️',
		'Contrast…': '◑',
		'Blurs': '💧',
		'Photo': '🖼️',
		'Render': '☁️',
		'Stylize': '🟨',
		'Noise': '✨',
		'Object': '🔘',
		'Distort': '⚪️'
	};

	let bar: HTMLDivElement;
	let openMenu = $state<string | null>(null);
	let openSub = $state<string | null>(null);

	function toggle(label: string, enabled: boolean) {
		if (!enabled) return;
		openSub = null;
		openMenu = openMenu === label ? null : label;
	}

	/**
	 * A submenu header click only ever OPENS its submenu — never closes it.
	 * Hovering the header already opens it, so a toggle made the second click
	 * feel like it undid the first (click "Blurs" while hovering it and the
	 * submenu you just saw appear would vanish). Setting the same key again is
	 * a no-op, so any number of clicks leaves it open; it still switches to a
	 * different submenu, and it lets the keyboard open one with Enter.
	 */
	function openSubmenu(key: string) {
		openSub = key;
	}

	function activate(entry: MenuEntry) {
		if (entry.type === 'command' && commands.isEnabled(entry.commandId)) {
			commands.run(entry.commandId);
		}
		openMenu = null;
		openSub = null;
	}

	// --- Applied-effects browser (same menu as the Layer Effects "add"
	// flyout, but picking runs the DESTRUCTIVE effects.* command instead
	// of adding a live layer effect). ---
	function pickAppliedEffect(effectId: string) {
		const commandId = `effects.${effectId}`;
		if (commands.isEnabled(commandId)) commands.run(commandId);
		openMenu = null;
		openSub = null;
	}

	/** Adjustments browser: item ids ARE command ids (Standard + AI). */
	function pickCommand(commandId: string) {
		if (commands.isEnabled(commandId)) commands.run(commandId);
		openMenu = null;
		openSub = null;
	}

	function repeatApplied() {
		const last = $lastApplied;
		openMenu = null;
		openSub = null;
		if (!last) return;
		// Effects repeat re-opens the filter dialog with the last-used
		// settings (restored from persisted defaults) instead of instantly
		// re-applying. Routing through the registered command also honours
		// custom-dialog overrides. Falls back to instant apply when the
		// command is gone/disabled.
		const cid = last.menu === 'effects' && last.effectId ? `effects.${last.effectId}` : null;
		if (!cid || !commands.run(cid)) last.apply();
	}

	function iconOf(entry: MenuEntry): string {
		if (entry.type === 'command')
			return COMMAND_SVG_ICONS[entry.commandId] ?? COMMAND_ICONS[entry.commandId] ?? '';
		if (entry.type === 'disabled') return LABEL_ICONS[entry.label] ?? '';
		return '';
	}

	function isSvgIcon(entry: MenuEntry): boolean {
		return entry.type === 'command' && entry.commandId in COMMAND_SVG_ICONS;
	}

	function labelOf(entry: MenuEntry): {
		text: string;
		shortcut?: string;
		disabled: boolean;
		icon: string;
		checked: boolean;
		checkable: boolean;
	} {
		if (entry.type === 'command') {
			return {
				text: commands.label(entry.commandId),
				shortcut: commands.shortcut(entry.commandId),
				disabled: !commands.isEnabled(entry.commandId),
				icon: iconOf(entry),
				checked: commands.isChecked(entry.commandId),
				checkable: commands.hasCheck(entry.commandId)
			};
		}
		if (entry.type === 'disabled') {
			return {
				text: entry.label,
				shortcut: entry.shortcut,
				disabled: true,
				icon: iconOf(entry),
				checked: false,
				checkable: false
			};
		}
		return { text: '', disabled: true, icon: '', checked: false, checkable: false };
	}

	/**
	 * Closes the open menu on any press outside the menu bar. Listens to
	 * `pointerdown` in the CAPTURE phase: the canvas calls preventDefault() on
	 * pointerdown (which suppresses the compatibility `mousedown` entirely)
	 * and widgets like the colour picker stop propagation — a bubbling
	 * `mousedown` listener never saw those clicks, so the menu stayed open.
	 */
	function onGlobalPointerDown(e: PointerEvent) {
		if (!openMenu) return;
		if (bar && !bar.contains(e.target as Node)) {
			openMenu = null;
			openSub = null;
		}
	}
	function onGlobalKeyDown(e: KeyboardEvent) {
		if (e.key === 'Escape' && openMenu) openMenu = null;
	}

	onMount(() => {
		document.addEventListener('pointerdown', onGlobalPointerDown, true);
		document.addEventListener('keydown', onGlobalKeyDown);
		return () => {
			document.removeEventListener('pointerdown', onGlobalPointerDown, true);
			document.removeEventListener('keydown', onGlobalKeyDown);
		};
});

</script>

	<div bind:this={bar} class="flex h-full items-stretch px-1 select-none">
	{#each $menus as menu (menu.label)}
		<div class="relative">
			<button
				class="menubar-btn"
				class:open={openMenu === menu.label}
				onclick={() => toggle(menu.label, menu.enabled)}
				onmouseenter={() => openMenu && menu.enabled && (openMenu = menu.label)}
			>
				{menu.label}
			</button>
			{#if openMenu === menu.label}
				{#if menu.label === 'Effects'}
					<!-- Shared browser: identical columns to the Layer Effects
					     "add" menu; a pick runs the applied effects.* command. -->
					<EffectBrowserMenu
						placement="down"
						ariaLabel="Effects"
						repeatLabel={$lastApplied?.menu === 'effects'
							? `Repeat ${$lastApplied.name}`
							: null}
						onRepeat={repeatApplied}
						getLabel={(id, fallback) => commands.label(`effects.${id}`) || fallback}
						isEnabled={(id) => commands.isEnabled(`effects.${id}`)}
						getShortcut={(id) => commands.shortcut(`effects.${id}`)}
						onPick={pickAppliedEffect}
					/>
				{:else if menu.label === 'Adjustments'}
					<!-- Same browser as Effects: Standard + AI columns and a filter. -->
					<EffectBrowserMenu
						placement="down"
						ariaLabel="Adjustments"
						groups={$adjustmentGroups}
						repeatLabel={$lastApplied?.menu === 'adjustments'
							? `Repeat ${$lastApplied.name}`
							: null}
						onRepeat={repeatApplied}
						getLabel={(id, fallback) => commands.label(id) || fallback}
						isEnabled={(id) => commands.isEnabled(id)}
						getShortcut={(id) => commands.shortcut(id)}
						onPick={pickCommand}
					/>
				{:else}
					<div class="menu-panel">
					{#if CATEGORY[menu.label] && $lastApplied?.menu === CATEGORY[menu.label]}
						<button
							class="menu-item"
							onclick={() => {
								$lastApplied?.apply();
								openMenu = null;
							}}
						>
							<span class="menu-ic">🔄</span>
							<span class="menu-text">Repeat {$lastApplied!.name}</span>
						</button>
						<div class="menu-separator"></div>
					{/if}
					{#each menu.entries as entry, i (i)}
						{#if entry.type === 'separator'}
							<div class="menu-separator"></div>
						{:else if entry.type === 'split'}
							<!-- The whole row is the FIRST command (e.g. Save as PNG); only the
							     extra parts (e.g. JPG) are their own inline buttons. -->
							{@const mainId = entry.parts[0].commandId}
							<div
								class="menu-item menu-split"
								class:disabled={!commands.isEnabled(mainId)}
								role="button"
								tabindex="0"
								onclick={() => activate({ type: 'command', commandId: mainId })}
								onkeydown={(e) => {
									if (e.key === 'Enter' || e.key === ' ') {
										e.preventDefault();
										activate({ type: 'command', commandId: mainId });
									}
								}}
							>
								<span class="menu-ic">{entry.icon ?? ''}</span>
								<span class="menu-text">
									{#each entry.parts as part, k (part.commandId)}
										{#if k > 0}
											<span class="menu-split-sep">/</span>
											<button
												class="menu-split-btn"
												disabled={!commands.isEnabled(part.commandId)}
												onclick={(e) => {
													e.stopPropagation();
													activate({ type: 'command', commandId: part.commandId });
												}}
											>{part.label}</button>
										{:else}
											<span>{part.label}</span>
										{/if}
									{/each}
								</span>
								{#if commands.shortcut(entry.parts[0].commandId)}
									<span class="menu-shortcut">{commands.shortcut(entry.parts[0].commandId)}</span>
								{/if}
							</div>
						{:else if entry.type === 'recent'}
							{@const subKey = menu.label + '/Open Recent'}
							<div
								class="sub-holder"
								role="group"
								onpointerenter={() => ($recentImages.length ? (openSub = subKey) : null)}
								onpointerleave={() => (openSub = null)}
							>
								<button
									class="menu-item"
									class:open={openSub === subKey}
									class:disabled={!$recentImages.length}
									disabled={!$recentImages.length}
									onclick={() => openSubmenu(subKey)}
								>
									<span class="menu-ic">🕘</span>
									<span class="menu-text">Open Recent</span>
									<span class="menu-chevron">▸</span>
								</button>
								{#if openSub === subKey}
									<div class="menu-panel sub-panel recent-panel">
										<RecentGallery
											inMenu
											onDone={() => {
												openMenu = null;
												openSub = null;
											}}
										/>
									</div>
								{/if}
							</div>
						{:else if entry.type === 'submenu'}
							{@const subKey = menu.label + '/' + entry.label}
							<div
								class="sub-holder"
								role="group"
								onpointerenter={() => (openSub = subKey)}
								onpointerleave={() => (openSub = null)}
							>
								<button
									class="menu-item"
									class:open={openSub === subKey}
									onclick={() => openSubmenu(subKey)}
								>
									<span class="menu-ic">{LABEL_ICONS[entry.label] ?? ''}</span>
									<span class="menu-text">{entry.label}</span>
									<span class="menu-chevron">▸</span>
								</button>
								{#if openSub === subKey}
									<div class="menu-panel sub-panel">
										{#each entry.entries as sub, j (j)}
											{#if sub.type === 'separator'}
												<div class="menu-separator"></div>
											{:else}
												{@const subInfo = labelOf(sub)}
												<button
													class="menu-item"
													class:disabled={subInfo.disabled}
													disabled={subInfo.disabled}
													onclick={() => activate(sub)}
												>
													{#if subInfo.checkable}<span class="menu-check">{subInfo.checked ? '✓' : ''}</span>{/if}
													<span class="menu-ic">
														{#if isSvgIcon(sub)}
															<span class="menu-svg">{@html iconOf(sub)}</span>
														{:else}
															{subInfo.icon || ''}
														{/if}
													</span>
													<span class="menu-text">{subInfo.text}</span>
													{#if subInfo.shortcut}<span class="menu-shortcut">{subInfo.shortcut}</span>{/if}
												</button>
											{/if}
										{/each}
									</div>
								{/if}
							</div>
						{:else}
							{@const info = labelOf(entry)}
							<button
								class="menu-item"
								class:disabled={info.disabled}
								disabled={info.disabled}
								onclick={() => activate(entry)}
							>
								{#if info.checkable}<span class="menu-check">{info.checked ? '✓' : ''}</span>{/if}
								<span class="menu-ic">
									{#if isSvgIcon(entry)}
										<span class="menu-svg">{@html iconOf(entry)}</span>
									{:else}
										{info.icon || ''}
									{/if}
								</span>
								<span class="menu-text">{info.text}</span>
								{#if info.shortcut}<span class="menu-shortcut">{info.shortcut}</span>{/if}
							</button>
						{/if}
					{/each}
					</div>
				{/if}
			{/if}
		</div>
	{/each}
</div>
