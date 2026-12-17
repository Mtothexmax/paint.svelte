<script lang="ts">
	// Canvas overlay: the points of an open line or gradient. The canvas'
	// pointer handlers drag them (a press close by is enough, see grabNear).
	import type { Point } from '../../core/geometry';

	let { points }: { points: Array<Point & { title: string; small?: boolean }> } = $props();
</script>

{#each points as p, i (i)}
	<div
		class="line-nub absolute z-40"
		class:line-ctrl={p.small}
		style="left:{p.x - 7}px; top:{p.y - 7}px;"
		title={p.title}
	></div>
{/each}
