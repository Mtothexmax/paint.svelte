<script lang="ts">
	// Layer: components/mobile. Floating controls over the canvas on phones:
	// zoom readout (tap = fit to screen), Layers, History and Effects buttons, and a
	// short gesture hint that fades out after the first few seconds.
	import { onMount } from 'svelte';
	import EffectsIcon from '@material-symbols/svg-400/rounded/wand_stars.svg';
	import { statusBar } from '../../state/ui';
	import { commands } from '../../services/commandRegistry';
	import { documentRegistry } from '../../core/document/registry';
	import { documents } from '../../state/documents';
	import { mobileSheet, toggleMobileSheet } from '../../state/mobile';

	let showHint = $state(true);
	const layerCount = $derived.by(() => {
		void $documents; // re-read on every registry change
		return documentRegistry.active?.layers.length ?? 0;
	});

	onMount(() => {
		const t = setTimeout(() => (showHint = false), 6000);
		return () => clearTimeout(t);
	});
</script>

<button class="m-zoom-badge" title="Fit to screen" onclick={() => commands.run('view.fitWindow')}>
	{$statusBar.zoomPct ?? 100} %
</button>

<div class="m-fab-col">
	<button
		class="m-fab"
		class:on={$mobileSheet === 'layers'}
		aria-label="Layers"
		title="Layers"
		onclick={() => toggleMobileSheet('layers')}
	>
		▤{#if layerCount}<span class="m-fab-n">{layerCount}</span>{/if}
	</button>
	<button
		class="m-fab"
		class:on={$mobileSheet === 'history'}
		aria-label="History"
		title="History"
		onclick={() => toggleMobileSheet('history')}>🕘</button
	>
	<!-- Lowest = closest to the thumb: effects are what a phone is used for most. -->
	<button
		class="m-fab m-fab-fx"
		class:on={$mobileSheet === 'effects'}
		aria-label="Effects"
		title="Effects"
		onclick={() => toggleMobileSheet('effects')}><img src={EffectsIcon} alt="" draggable="false" /></button
	>
</div>

{#if showHint}
	<div class="m-hint">1 finger: tool · 2 fingers: zoom &amp; pan</div>
{/if}
