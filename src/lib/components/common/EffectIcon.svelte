<script lang="ts">
	// Layer: components. An effect's menu icon: an emoji, or the PNG a plugin
	// brings along (data URL, checked in plugins/package.ts).
	let { icon = '' }: { icon?: string } = $props();
</script>

{#if icon.startsWith('data:image/png')}
	<img src={icon} alt="" draggable="false" />
{:else}{icon}{/if}

<style>
	img {
		display: inline-block;
		width: 1.15em;
		height: 1.15em;
		object-fit: contain;
		vertical-align: middle;
	}
</style>
