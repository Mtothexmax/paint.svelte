<script lang="ts">
	// Layer: components (top-level shell). Wires the whole editor together.
	// Two layouts share ONE tree: the desktop shell (menubar, toolbar column,
	// sidebar, status strip) and the phone shell (top bar, bottom tool row,
	// bottom sheets). Only the chrome around the canvas is swapped — the
	// <EditorCanvas> itself stays mounted, so rotating a phone across the
	// breakpoint never re-creates the renderer.
	import './mobile/mobile.css';
	import { onMount } from 'svelte';
	import { documents } from '../state/documents';
	import { registerBuiltinCommands } from '../services/commands';
	import { startShortcutService } from '../services/shortcutService';
	import { startThumbnails } from '../state/thumbnails';
	import { startLayerThumbnails } from '../state/layerThumbnails';
	import { isMobile, closeMobileSheet } from '../state/mobile';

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

	// Leaving the phone layout closes any open sheet.
	$effect(() => {
		if (!mobile) closeMobileSheet();
	});

	onMount(() => {
		registerBuiltinCommands();
		const stopShortcuts = startShortcutService();
		const stopThumbs = startThumbnails();
		const stopLayerThumbs = startLayerThumbnails();
		return () => {
			stopShortcuts();
			stopThumbs();
			stopLayerThumbs();
		};
	});
</script>

<div
	class="relative flex h-screen w-screen flex-col overflow-hidden"
	class:mobile-shell={mobile}
	oncontextmenu={(e) => e.preventDefault()}
>
	{#if mobile}
		<MobileTopBar />
	{:else}
		<div class="menubar-strip"><MenuBar /></div>
	{/if}

	{#if hasDocs && !colorOpen}
		<div class="options-strip" class:m-opts={mobile}><ToolOptions /></div>
		{#if !mobile}<div class="tab-tray-overlay"><TabBar /></div>{/if}
	{/if}

	<div class="relative flex min-h-0 flex-1">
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
</div>
