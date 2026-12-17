<script lang="ts">
	// Canvas overlay: lines between the pixels (View ▸ Pixel Grid). They only
	// appear once a pixel is large enough on screen to tell them apart.
	import { onMount } from 'svelte';
	import { documentRegistry } from '../../core/document/registry';

	/** Smallest zoom that shows the grid. */
	const MIN_ZOOM = 6;

	let canvas: HTMLCanvasElement;

	// The view changes from many places (zoom, pan, resize, commands): this
	// small loop runs only while the grid is switched on.
	onMount(() => {
		let frame = 0;
		let drawn = '';
		const follow = () => {
			frame = requestAnimationFrame(follow);
			const doc = documentRegistry.active;
			const dpr = window.devicePixelRatio || 1;
			const w = Math.round(canvas.clientWidth * dpr);
			const h = Math.round(canvas.clientHeight * dpr);
			const show = !!doc && doc.view.zoom >= MIN_ZOOM;
			const key = show ? [w, h, doc.width, doc.height, doc.view.zoom, doc.view.panX, doc.view.panY].join() : '';
			if (key === drawn) return;
			drawn = key;
			canvas.width = w; // also clears it
			canvas.height = h;
			const g = canvas.getContext('2d');
			if (!show || !g) return;
			const size = doc.view.zoom * dpr;
			const x0 = doc.view.panX * dpr;
			const y0 = doc.view.panY * dpr;
			const line = Math.max(1, Math.round(dpr));
			// The visible part of the picture, in image pixels.
			const left = Math.max(0, Math.floor(-x0 / size));
			const top = Math.max(0, Math.floor(-y0 / size));
			const right = Math.min(doc.width, Math.ceil((w - x0) / size));
			const bottom = Math.min(doc.height, Math.ceil((h - y0) / size));
			if (left >= right || top >= bottom) return;
			// Dark and light dashes: visible on every colour.
			const dash = line * 2;
			const path = new Path2D();
			const half = line % 2 ? 0.5 : 0;
			for (let x = left; x <= right; x++) {
				const at = Math.round(x0 + x * size) + half;
				path.moveTo(at, y0 + top * size);
				path.lineTo(at, y0 + bottom * size);
			}
			for (let y = top; y <= bottom; y++) {
				const at = Math.round(y0 + y * size) + half;
				path.moveTo(x0 + left * size, at);
				path.lineTo(x0 + right * size, at);
			}
			g.lineWidth = line;
			g.setLineDash([dash, dash]);
			g.strokeStyle = 'rgba(0, 0, 0, 0.45)';
			g.stroke(path);
			g.lineDashOffset = dash;
			g.strokeStyle = 'rgba(255, 255, 255, 0.45)';
			g.stroke(path);
		};
		follow();
		return () => cancelAnimationFrame(frame);
	});
</script>

<canvas bind:this={canvas} class="pixel-grid" aria-hidden="true"></canvas>

<style>
	.pixel-grid {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		pointer-events: none;
	}
</style>
