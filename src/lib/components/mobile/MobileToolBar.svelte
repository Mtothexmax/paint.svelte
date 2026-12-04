<script lang="ts">
	// Layer: components/mobile. Bottom bar on phones: foreground/background
	// swatches (tap = colour picker, which takes over the screen like on the
	// desktop) and every tool in one thumb-reachable, scrollable row.
	import Toolbar from '../shell/Toolbar.svelte';
	import { foregroundColor, backgroundColor, toggleColorPicker } from '../../state/ui';
	import { rgbaToCss } from '../../core/color';
	import { closeMobileSheet } from '../../state/mobile';
</script>

<nav class="m-tools select-none">
	<button
		class="m-colors"
		aria-label="Colours"
		title="Colours"
		onclick={() => {
			closeMobileSheet();
			toggleColorPicker('fg');
		}}
	>
		<span class="m-color m-color-bg" style="background:{rgbaToCss($backgroundColor)}"></span>
		<span class="m-color m-color-fg" style="background:{rgbaToCss($foregroundColor)}"></span>
	</button>
	<div class="m-tool-scroll"><Toolbar row /></div>
</nav>
