<script lang="ts">
	// Layer: components/mobile. Floating controls over the canvas on phones:
	// zoom readout (tap = fit to screen), Layers, History and Effects buttons, and a
	// short gesture hint that fades out after the first few seconds.
	import { m } from '../../i18n';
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

<button class="m-zoom-badge" title={m.fit_to_screen()} onclick={() => commands.run('view.fitWindow')}>
	{$statusBar.zoomPct ?? 100} %
</button>

<div class="m-fab-col">
	<button
		class="m-fab"
		class:on={$mobileSheet === 'layers'}
		aria-label={m.layers_2()}
		title={m.layers_2()}
		onclick={() => toggleMobileSheet('layers')}
	>
		▤{#if layerCount}<span class="m-fab-n">{layerCount}</span>{/if}
	</button>
	<button
		class="m-fab"
		class:on={$mobileSheet === 'history'}
		aria-label={m.history()}
		title={m.history()}
		onclick={() => toggleMobileSheet('history')}>🕘</button
	>
	<!-- Lowest = closest to the thumb: effects are what a phone is used for most. -->
	<button
		class="m-fab"
		class:on={$mobileSheet === 'effects'}
		aria-label={m.effects()}
		title={m.effects()}
		onclick={() => toggleMobileSheet('effects')}><img src={EffectsIcon} alt="" draggable="false" /></button
	>
</div>

{#if showHint}
	<div class="m-hint">{m.n1_finger_tool_2_fingers_zoom_pan()}</div>
{/if}
