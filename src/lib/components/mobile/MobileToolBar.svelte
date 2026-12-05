<script lang="ts">
	// Layer: components/mobile. Bottom bar on phones: foreground/background
	// swatches (tap a square = colour picker for that slot, which takes over
	// the screen like on the desktop) and every tool in one thumb-reachable,
	// scrollable row.
	import Toolbar from '../shell/Toolbar.svelte';
	import { toggleColorPicker } from '../../state/ui';
	import { closeMobileSheet } from '../../state/mobile';
	import ColorSwatchPair from '../common/ColorSwatchPair.svelte';
</script>

<nav class="m-tools select-none">
	<!-- Tap a square to edit that colour (the picker shows the same pair). -->
	<ColorSwatchPair
		size={50}
		onpick={(slot) => {
			closeMobileSheet();
			toggleColorPicker(slot);
		}}
	/>
	<div class="m-tool-scroll"><Toolbar row /></div>
</nav>
