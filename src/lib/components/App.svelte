<script lang="ts">
	// Layer: components (top-level shell). Wires the whole editor together.
	// Two layouts share ONE tree: the desktop shell (menubar, toolbar column,
	// sidebar, status strip) and the phone shell (top bar, bottom tool row,
	// bottom sheets). Only the chrome around the canvas is swapped — the
	// <EditorCanvas> itself stays mounted, so rotating a phone across the
	// breakpoint never re-creates the renderer.
	import { m } from '../i18n';
	import './mobile/mobile.css';
	import { onMount } from 'svelte';
	import { documents } from '../state/documents';
	import { registerBuiltinCommands } from '../services/commands';
	import { startShortcutService } from '../services/shortcutService';
	import { startThumbnails } from '../state/thumbnails';
	import { startLayerThumbnails } from '../state/layerThumbnails';
	import { isMobile, closeMobileSheet } from '../state/mobile';
	import { loadEffects } from '../effects';
	import { sessionRestore } from '../services/sessionService';
	import { showNotice } from '../state/ui';
	import { listenForOpenRequests } from '../platform/desktopFiles';
	import { listenForAndroidShares } from '../platform/android';
	import { openFiles, openPaths } from '../services/fileService';
	import { routeExternalLinks } from '../platform/updates';
	import { checkAtStart } from '../services/updateService';
	import { registerOfflineCache } from '../platform/offline';

	import MenuBar from './shell/MenuBar.svelte';
	import TabBar from './shell/TabBar.svelte';
	import ToolOptions from './shell/ToolOptions.svelte';
	import Toolbar from './shell/Toolbar.svelte';
	import Sidebar from './shell/Sidebar.svelte';
	import ColorBar from './shell/ColorBar.svelte';
	import StatusBar from './shell/StatusBar.svelte';
	import ZoomBar from './shell/ZoomBar.svelte';
	import EditorCanvas from './canvas/EditorCanvas.svelte';
	import StartScreen from './start/StartScreen.svelte';
	import DialogHost from './dialogs/DialogHost.svelte';
	import ContextMenu from './common/ContextMenu.svelte';
	import Toast from './common/Toast.svelte';
	import ColorPickerPanel from './shell/ColorPickerPanel.svelte';
	import EffectPanel from './panels/EffectPanel.svelte';
	import MobileTopBar from './mobile/MobileTopBar.svelte';
	import MobileToolBar from './mobile/MobileToolBar.svelte';
	import MobileCanvasOverlay from './mobile/MobileCanvasOverlay.svelte';
	import MobileSheets from './mobile/MobileSheets.svelte';
	import { colorPicker, layerEffectsPanelOpen } from '../state/ui';

	let hasDocs = $derived($documents.docs.length > 0);
	let colorOpen = $derived($colorPicker !== null);
	let mobile = $derived($isMobile);

	// --- Desktop tab tray: two rows when there is room, one when not --------
	// The tray floats over the right quarter of the menubar + options strip
	// (2 rows, 64px). When the tool options grow into it (narrow window, or a
	// tool with many options) the tray collapses to ONE row inside the
	// menubar line only, where it cannot cover anything. The options' width
	// does not depend on the tray mode, so this cannot oscillate.
	const TRAY_FRACTION = 0.75; // tray starts at 75% of the width (layout.css)
	const TRAY_GAP = 8;
	let menubarEl: HTMLDivElement | undefined = $state();
	let optionsEl: HTMLDivElement | undefined = $state();
	let trayCompact = $state(false);
	/** Compact tray start: right after the menubar labels. */
	let trayLeft = $state<number | null>(null);

	/** With two rows the tool options are a plate that ends, rounded, behind
	 * their last control; the rest of both rows is one surface for the tabs. */
	const PLATE_PAD = 12;
	let plateWidth = $state<number | null>(null);
	let plated = $derived(hasDocs && !colorOpen && !mobile && plateWidth !== null);

	/** Right edge of the last visible control inside a strip (its root is
	 * full-width, so measure the root's children). */
	function contentRight(strip: HTMLElement | undefined): number {
		const root = strip?.firstElementChild;
		if (!root) return 0;
		let right = 0;
		for (const child of root.children) {
			const r = child.getBoundingClientRect();
			if (r.width > 0) right = Math.max(right, r.right);
		}
		return right;
	}

	function updateTrayMode(): void {
		const twoRowLeft = window.innerWidth * TRAY_FRACTION;
		const optionsRight = contentRight(optionsEl);
		trayCompact = optionsRight + PLATE_PAD > twoRowLeft - TRAY_GAP;
		plateWidth = trayCompact ? null : Math.ceil(optionsRight + PLATE_PAD);
		const menuRight = contentRight(menubarEl);
		// The single row uses all the room right of the last menu (Effects).
		trayLeft = trayCompact ? Math.round(menuRight + TRAY_GAP) : null;
	}

	$effect(() => {
		if (mobile || !hasDocs || colorOpen || !optionsEl) return;
		updateTrayMode();
		// Re-measure on window resize, tool switches and any change in the
		// options content (sliders appearing, text changing width, …).
		const ro = new ResizeObserver(updateTrayMode);
		const watch = () => {
			ro.disconnect();
			for (const strip of [optionsEl, menubarEl]) {
				if (!strip) continue;
				ro.observe(strip); // the strips resize with the window
				const root = strip.firstElementChild;
				if (!root) continue;
				ro.observe(root);
				for (const child of root.children) ro.observe(child);
			}
		};
		watch();
		const mo = new MutationObserver(() => {
			watch();
			updateTrayMode();
		});
		mo.observe(optionsEl, { childList: true, subtree: true });
		window.addEventListener('resize', updateTrayMode);
		return () => {
			ro.disconnect();
			mo.disconnect();
			window.removeEventListener('resize', updateTrayMode);
		};
	});

	// Leaving the phone layout closes any open sheet.
	$effect(() => {
		if (!mobile) closeMobileSheet();
	});

	onMount(() => {
		registerBuiltinCommands();
		// The effect catalog is its own chunk: fetched now, in parallel with
		// the canvas setup, instead of blocking the first paint.
		loadEffects().catch((err) => {
			console.error('[effects] catalog failed to load:', err);
			showNotice(m.effects_could_not_be_loaded_please_reload(), 'error');
		});
		const stopShortcuts = startShortcutService();
		const stopLinks = routeExternalLinks();
		const stopThumbs = startThumbnails();
		const stopLayerThumbs = startLayerThumbnails();
		// Desktop app: images the OS asks us to open ("Open with", double
		// click). Only after the session restore — it skips itself when
		// documents are already open.
		let stopOpenRequests = () => {};
		let stopOpenWatch = () => {};
		let listening = false;
		stopOpenWatch = sessionRestore.subscribe((s) => {
			if (s.phase !== 'done' || listening) return;
			listening = true;
			void checkAtStart();
			queueMicrotask(() => stopOpenWatch());
			const stopDesktop = listenForOpenRequests((paths) => void openPaths(paths));
			// Android app: images shared with it ("Send to", "Open with").
			const stopAndroid = listenForAndroidShares(
				(files) => void openFiles(files),
				(n) => showNotice(m.could_not_read_shared_file_s({ value: n }), 'error')
			);
			stopOpenRequests = () => {
				stopDesktop();
				stopAndroid();
			};
		});
		// The boot splash from app.html is THE loading indicator: it stays,
		// unchanged, until startup is complete — the shell is mounted AND the
		// session restore has finished (images back, or none to restore) — and
		// then fades out once. No second, different-looking spinner in between.
		const splash = document.getElementById('boot-splash');
		let stopSplashWatch = () => {};
		if (splash) {
			let gone = false;
			const hide = () => {
				if (gone) return;
				gone = true;
				stopSplashWatch();
				splash.classList.add('gone');
				setTimeout(() => splash.remove(), 300);
				registerOfflineCache();
			};
			stopSplashWatch = sessionRestore.subscribe((s) => {
				if (s.phase !== 'done') return;
				// one frame for the restored document / start screen to paint
				requestAnimationFrame(hide);
				setTimeout(hide, 150); // background tabs pause rAF
			});
		}
		return () => {
			stopOpenWatch();
			stopOpenRequests();
			stopSplashWatch();
			stopShortcuts();
			stopLinks();
			stopThumbs();
			stopLayerThumbs();
		};
	});
</script>

<div
	class="relative flex h-screen w-screen flex-col overflow-hidden"
	class:mobile-shell={mobile}
	role="presentation"
	oncontextmenu={(e) => e.preventDefault()}
>
	{#if mobile}
		<MobileTopBar />
	{:else}
		<div class="menubar-strip" class:plated bind:this={menubarEl}><MenuBar /></div>
	{/if}

	{#if hasDocs && !colorOpen}
		<div
			class="options-strip"
			class:m-opts={mobile}
			class:plated
			style={plated ? `--plate:${plateWidth}px` : undefined}
			bind:this={optionsEl}
		>
			<ToolOptions />
		</div>
		{#if !mobile}
			<div
				class="tab-tray-overlay"
				class:compact={trayCompact}
				style={trayLeft !== null ? `left:${trayLeft}px` : undefined}
			>
				<TabBar />
			</div>
		{/if}
	{/if}

	<div class="main-row relative flex min-h-0 flex-1">
		{#if hasDocs && !colorOpen && !mobile}
			<div class="toolbar-col"><Toolbar /></div>
		{/if}

		<div class="relative flex min-h-0 min-w-0 flex-1 flex-col">
			<div class="relative min-h-0 flex-1">
				<EditorCanvas />
				{#if mobile && hasDocs && !colorOpen}
					<MobileCanvasOverlay />
				{/if}
				{#if !hasDocs && !colorOpen}
					<div class="absolute inset-0 z-10"><StartScreen /></div>
				{/if}
			</div>
			{#if hasDocs && !colorOpen && !mobile && $layerEffectsPanelOpen}
				<EffectPanel />
			{/if}
		</div>

		{#if hasDocs && !colorOpen && !mobile}
			<div class="sidebar-col"><Sidebar /></div>
		{/if}

		{#if colorOpen}
			<div class="absolute inset-0 z-30"><ColorPickerPanel /></div>
		{/if}
	</div>

	{#if mobile}
		{#if hasDocs && !colorOpen}<MobileToolBar />{/if}
		<MobileSheets />
	{:else}
		<div class="status-strip">
			<div class="flex h-full items-center"><ColorBar /></div>
			<div class="flex h-full flex-1 items-stretch border-l" style="border-color:var(--line);">
				<StatusBar />
			</div>
			<ZoomBar />
		</div>
	{/if}

	<DialogHost />
	<ContextMenu />
	<Toast />
</div>
