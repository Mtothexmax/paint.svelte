<script lang="ts">
	// Canvas overlay: the points a script plugin shows on the picture, to be
	// dragged there (plugins/session.ts). Positions are image coordinates.
	import { m } from '../../i18n';
	import { onMount } from 'svelte';
	import { documentRegistry } from '../../core/document/registry';
	import type { ViewState } from '../../core/document/ImageDocument';
	import { pluginHandles } from '../../state/pluginHandles';
	import { imageToScreen, screenToImage } from '../../render/Viewport';

	let view = $state.raw<ViewState | null>(null);
	let root: HTMLDivElement;
	let drag: { index: number; pointer: number; dx: number; dy: number } | null = null;
	/** The moved point, shown at once and until the plugin has answered. */
	let held = $state.raw<{ index: number; x: number; y: number } | null>(null);

	// The view changes from many places (zoom, pan, resize, commands): this
	// small loop runs only while a plugin shows points.
	onMount(() => {
		let frame = 0;
		const follow = () => {
			const v = documentRegistry.active?.view ?? null;
			if (v?.zoom !== view?.zoom || v?.panX !== view?.panX || v?.panY !== view?.panY) view = v && { ...v };
			frame = requestAnimationFrame(follow);
		};
		follow();
		return () => cancelAnimationFrame(frame);
	});

	const points = $derived(
		view && $pluginHandles
			? $pluginHandles.points.map((p, i) => (held?.index === i ? imageToScreen(view!, held.x, held.y) : imageToScreen(view!, p.x, p.y)))
			: []
	);
	const path = $derived(
		($pluginHandles?.lines ?? [])
			.filter(([a, b]) => points[a] && points[b])
			.map(([a, b]) => `M${points[a].x} ${points[a].y}L${points[b].x} ${points[b].y}`)
			.join('')
	);

	function local(e: PointerEvent): { x: number; y: number } {
		const box = root.getBoundingClientRect();
		return { x: e.clientX - box.left, y: e.clientY - box.top };
	}

	function down(e: PointerEvent, index: number): void {
		if (drag || e.button !== 0) return;
		e.preventDefault();
		e.stopPropagation();
		const at = local(e);
		drag = { index, pointer: e.pointerId, dx: points[index].x - at.x, dy: points[index].y - at.y };
		(e.currentTarget as HTMLElement).focus({ preventScroll: true });
		(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
	}

	function move(e: PointerEvent, done = false): void {
		if (!drag || drag.pointer !== e.pointerId || !view) return;
		e.stopPropagation();
		const at = local(e);
		const p = done && held ? held : screenToImage(view, at.x + drag.dx, at.y + drag.dy);
		void show(drag.index, p.x, p.y, done);
		if (done) drag = null;
	}

	async function show(index: number, x: number, y: number, done: boolean): Promise<void> {
		const mine = { index, x, y };
		held = mine;
		await $pluginHandles?.move(index, x, y, done);
		// From now on the plugin's position counts, unless the point moved on.
		if (done && held === mine) held = null;
	}

	const STEPS: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
	function key(e: KeyboardEvent, index: number): void {
		const step = STEPS[e.key];
		const p = held?.index === index ? held : $pluginHandles?.points[index];
		if (!step || !p) return;
		e.preventDefault();
		e.stopPropagation();
		const by = e.shiftKey ? 10 : 1;
		void show(index, p.x + step[0] * by, p.y + step[1] * by, true);
	}
</script>

<div bind:this={root} class="pointer-events-none absolute inset-0 z-40">
	<svg class="absolute inset-0 h-full w-full" aria-hidden="true">
		<path d={path} fill="none" stroke="#000" stroke-opacity="0.55" stroke-width="2.5" />
		<path d={path} fill="none" stroke="#7cc4ff" stroke-width="1" />
	</svg>
	{#each points as p, i (i)}
		<button
			class="plugin-handle"
			style="left:{p.x}px; top:{p.y}px;"
			aria-label={m.point({ value: i + 1 })}
			onpointerdown={(e) => down(e, i)}
			onpointermove={move}
			onpointerup={(e) => move(e, true)}
			onpointercancel={(e) => move(e, true)}
			onkeydown={(e) => key(e, i)}
		></button>
	{/each}
</div>

<style>
	.plugin-handle {
		position: absolute;
		width: 24px;
		height: 24px;
		margin: -12px 0 0 -12px;
		padding: 0;
		border: 0;
		background: none;
		pointer-events: auto;
		touch-action: none;
		cursor: move;
	}
	.plugin-handle::before {
		content: '';
		position: absolute;
		inset: 6px;
		border: 1px solid #fff;
		border-radius: 50%;
		background: var(--accent);
		box-shadow: 0 0 0 1px rgba(0, 0, 0, 0.6);
	}
	.plugin-handle:hover::before,
	.plugin-handle:focus-visible::before {
		inset: 4px;
	}
	.plugin-handle:focus-visible {
		outline: none;
	}
	.plugin-handle:focus-visible::before {
		box-shadow:
			0 0 0 1px rgba(0, 0, 0, 0.6),
			0 0 0 3px var(--accent-ring);
	}
	@media (pointer: coarse) {
		.plugin-handle {
			width: 36px;
			height: 36px;
			margin: -18px 0 0 -18px;
		}
		.plugin-handle::before,
		.plugin-handle:hover::before {
			inset: 10px;
		}
	}
</style>
