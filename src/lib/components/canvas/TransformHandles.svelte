<script lang="ts">
	// Canvas overlay for the two move tools: the handles around the selection.
	// Drags on them are hit-tested by the canvas (moveTools.svelte.ts).
	import { AXIS_COLORS } from '../../render/move/gizmo3d';
	import type { MoveTools } from './moveTools.svelte';

	let { move }: { move: MoveTools } = $props();

	const net = $derived(move.warpLines());
	const rings = $derived(move.ringPaths());
</script>

{#each move.visibleHandles() as point}
	{@const size = point.handle === 'pivot' ? 10 : 8}
	<div
		class="pointer-events-none absolute z-20 box-border border border-white bg-(--accent) shadow-[0_0_0_1px_var(--accent-lo)]"
		class:rounded-full={point.handle === 'pivot'}
		style="left:{point.sx - size / 2}px; top:{point.sy - size / 2}px; width:{size}px; height:{size}px;"
	></div>
{/each}
<!-- Warp sub-mode: the 4×4 control grid -->
{#if net}
	<svg class="pointer-events-none absolute inset-0 z-20 h-full w-full">
		<path d={net} fill="none" stroke="#000" stroke-opacity="0.55" stroke-width="2.5" />
		<path d={net} fill="none" stroke="#7cc4ff" stroke-width="1" />
	</svg>
{/if}
<!-- Rotate sub-mode: flat rotation handles (green tip line, blue turn
     line, red spin circle) -->
{#if rings.length}
	<svg class="pointer-events-none absolute inset-0 z-20 h-full w-full">
		{#each rings as ring (ring.axis)}
			<path
				d={ring.d}
				fill="none"
				stroke={AXIS_COLORS[ring.axis]}
				stroke-width="5"
				stroke-opacity="1"
				stroke-linecap="round"
				stroke-linejoin="round"
			/>
		{/each}
	</svg>
{/if}
