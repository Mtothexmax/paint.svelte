<script lang="ts">
	// Layer: components -> hosts <canvas> and what is drawn over it, and feeds
	// events to the tools (canvasTools.svelte.ts). No pixi symbols imported here.
	import { m } from '../../i18n';
	import { onMount } from 'svelte';
	import { get, type Writable } from 'svelte/store';
	import { documentRegistry, RegistryEvents } from '../../core/document/registry';
	import { getEditorRenderer, initEditorRenderer } from '../../render/EditorRenderer';
	import { zoomBy } from '../../render/Viewport';
	import { applyCheckerTheme } from '../../services/commands';
	import { openFiles } from '../../services/fileService';
	import { restoreSession, startSessionPersistence, type SessionPersistence } from '../../services/sessionService';
	import { gradientAction, gradientMode, gradientRepeat } from '../../state/gradients';
	import { lineAction } from '../../state/lines';
	import { moveTransformAction, registerPasteFloat } from '../../state/moveTransform';
	import { pluginHandles } from '../../state/pluginHandles';
	import { polygonAction } from '../../state/polygon';
	import { textAction } from '../../state/text';
	import { activeToolId, backgroundColor, brushSize, foregroundColor, moveToolMode } from '../../state/ui';
	import { pixelGrid } from '../../state/view';
	import BrushRing from './BrushRing.svelte';
	import { keepCanvasFocus } from './canvasFocus';
	import { CanvasTools } from './canvasTools.svelte';
	import { onPaste, watchNativePaste } from './clipboardPaste';
	import ColorProbeHud from './ColorProbeHud.svelte';
	import DragPoints from './DragPoints.svelte';
	import { handleKeyDown, handleKeyUp } from './keyboard';
	import LinePreview from './LinePreview.svelte';
	import { clearPasteCatcher } from './pasteCatcher';
	import PixelGrid from './PixelGrid.svelte';
	import PluginHandles from './PluginHandles.svelte';
	import { handlePointerDown } from './pointerDown';
	import { handleCancelPointer, handleEndPointer } from './pointerRelease';
	import ShapePreview from './ShapePreview.svelte';
	import TextDraftEditor from './TextDraftEditor.svelte';
	import { loadToolCode } from './toolEngines';
	import { EYEDROPPER } from './tools';
	import { TouchGestures } from './touchGestures';
	import TransformHandles from './TransformHandles.svelte';

	let host = $state<HTMLDivElement>()!;
	let canvasEl: HTMLCanvasElement;
	let pasteCatcherEl: HTMLTextAreaElement;

	const tools = new CanvasTools(() => host);
	const { view, text, shape, line, gradient, polygon, move, probe } = tools;
	const touch = new TouchGestures(tools);

	if (import.meta.env.DEV) {
		// Dev-only hook for headless probes (same convention as __REGISTRY__):
		// live access to the move engine + overlay hit-testing.
		Object.assign(window, {
			__MOVE__: { engine: () => move.engine, transformHandleAt: move.handleAt.bind(move) }
		});
	}

	function onKeyDown(e: KeyboardEvent) {
		handleKeyDown(e, tools);
		watchNativePaste(e);
		// Shift constrains the live shape/selection to a square.
		if (e.key === 'Shift' && !e.repeat) tools.setSquare(true);
	}

	function onKeyUp(e: KeyboardEvent) {
		handleKeyUp(e, tools);
		if (e.key === 'Shift') tools.setSquare(false);
	}

	function onWheel(e: WheelEvent) {
		e.preventDefault();
		// Zooming would orphan the text-draft overlay — commit it first. The
		// other drafts are view-dependent too — cancel them (nothing painted yet).
		if (text.draft) void text.commit();
		if (shape.draft) shape.cancel();
		if (line.draft) line.cancel();
		if (gradient.draft) gradient.cancel();
		const doc = documentRegistry.active;
		if (!doc || !view.ready) return;
		tools.setView(zoomBy(doc.view, view.screenPoint(e), Math.exp(-e.deltaY * 0.0015)));
	}

	function onDrop(e: DragEvent) {
		e.preventDefault();
		if (e.dataTransfer?.files?.length) void openFiles(e.dataTransfer.files);
	}

	function listen(signal: AbortSignal) {
		touch.attach(host, signal);
		host.addEventListener('wheel', onWheel, { passive: false, signal });
		host.addEventListener('pointerdown', (e) => handlePointerDown(e, tools), { signal });
		host.addEventListener('pointermove', (e) => tools.pointerMove(e), { signal });
		host.addEventListener('pointerup', (e) => handleEndPointer(e, tools), { signal });
		host.addEventListener('pointercancel', (e) => handleCancelPointer(e, tools), { signal });
		host.addEventListener(
			'pointerenter',
			() => {
				tools.pointerInside = true;
				move.sync();
			},
			{ signal }
		);
		host.addEventListener('pointerleave', () => tools.pointerLeave(), { signal });
		host.addEventListener('dragover', (e) => e.preventDefault(), { signal });
		host.addEventListener('drop', onDrop, { signal });
		window.addEventListener('keydown', onKeyDown, { capture: true, signal });
		window.addEventListener('keyup', onKeyUp, { signal });
		// Space released while the window was unfocused never sends keyup.
		window.addEventListener('blur', () => (tools.spaceHeld = false), { signal });
		window.addEventListener('paste', onPaste, { signal });
	}

	/** A request from an options strip: runs it once, then clears the store. */
	function onRequest<T>(store: Writable<T | null>, run: (request: T) => void): () => void {
		return store.subscribe((request) => {
			if (!request) return;
			run(request);
			store.set(null);
		});
	}

	/** Follows the document and the options strips; returns the cleanups. */
	function follow(): Array<() => void> {
		// Paint.NET paste: Ctrl+V floats the image over the active layer
		// with Move Selected Pixels (see clipboardService.pasteAt).
		registerPasteFloat((surfaceId, rect, hooks) => {
			const engine = move.ensureEngine();
			if (!engine) {
				getEditorRenderer().surfaces.dispose(surfaceId);
				return false;
			}
			if (engine.floating) engine.drop();
			activeToolId.set('move-pixels');
			engine.setMode(get(moveToolMode));
			const ok = engine.beginPaste(surfaceId, rect, hooks);
			move.sync();
			return ok;
		});
		return [
			() => registerPasteFloat(null),
			documentRegistry.events.on(RegistryEvents.active, () => {
				view.updateStatus();
				// A float belongs to its document — switching docs resets it
				// even when staying on the move tool.
				if (move.floating) move.engine!.cancel();
				tools.viewChanged();
				tools.updateArmed();
			}),
			documentRegistry.events.on(RegistryEvents.changed, () => {
				view.updateStatus();
				move.sync();
				text.layersChanged();
			}),
			activeToolId.subscribe((tool) => {
				// Pinta / Paint.NET: leaving Move Selected Pixels places
				// the floating pixels (a paste included).
				if (tool !== 'move-pixels' && move.floating) move.drop();
				move.selectAllForHandles();
				tools.viewChanged();
				tools.updateArmed();
			}),
			brushSize.subscribe(() => tools.refreshRing()),
			onRequest(polygonAction, (a) => (a === 'finish' ? polygon.finish() : polygon.cancel())),
			onRequest(textAction, (a) => (a === 'commit' ? void text.commit() : text.cancel())),
			onRequest(lineAction, (a) => (a === 'commit' ? line.finish() : line.cancel())),
			onRequest(gradientAction, (a) => (a === 'commit' ? gradient.finish() : gradient.cancel())),
			onRequest(moveTransformAction, (a) => (a === 'apply' ? move.drop() : move.cancel())),
			// Gradient inputs live-update the preview mid-edit.
			...[gradientMode, gradientRepeat, foregroundColor, backgroundColor].map((store) =>
				store.subscribe(() => gradient.queuePreview())
			),
			// The handles (rotate) and the corner draggers (distort) depend on the
			// sub-mode, so switching it must redraw them even when nothing is
			// floating yet. The engine may be created later (see ensureEngine).
			moveToolMode.subscribe((mode) => {
				move.engine?.setMode(mode);
				move.selectAllForHandles();
				move.sync();
			})
		];
	}

	onMount(() => {
		const mounted = new AbortController();
		const { signal } = mounted;
		let cleanups: Array<() => void> = [];
		let session: SessionPersistence | null = null;

		void initEditorRenderer(canvasEl).then(() => {
			if (signal.aborted) return;
			// Prefetch the tool code (its own chunk) now that the canvas is up,
			// so it is ready long before the first stroke or paste.
			void loadToolCode().catch((err) => console.error('[tools] failed to load tool code:', err));
			view.ready = true;
			getEditorRenderer().onViewChanged = () => tools.viewChanged();
			view.measure();
			keepCanvasFocus(pasteCatcherEl, text, signal);
			const ro = new ResizeObserver(() => view.measure());
			ro.observe(host);
			cleanups = [() => ro.disconnect(), () => (getEditorRenderer().onViewChanged = null), ...follow()];
			listen(signal);
			view.updateStatus();
			tools.updateArmed();
			applyCheckerTheme();
			session = startSessionPersistence();
			void restoreSession();
		});

		return () => {
			mounted.abort();
			polygon.stopEdgePan();
			probe.clear();
			session?.stop();
			for (const cleanup of cleanups) cleanup();
		};
	});
</script>

<div
	bind:this={host}
	class="relative h-full w-full overflow-hidden select-none"
	style="touch-action: none; {tools.cursor}"
>
	<!-- Centred, not pinned top-left: Pixi gives the canvas a fixed CSS size,
	which lags the host by up to one resize throttle while the window is
	dragged; centred, the picture stays still instead of jumping. -->
	<canvas
		bind:this={canvasEl}
		class="absolute block h-full w-full"
		style="touch-action:none; left:50%; top:50%; transform:translate(-50%, -50%);"
	></canvas>
	<!-- Chrome emits a 'paste' event for IMAGE clipboard content ONLY when an
	editable element holds focus. This offscreen textarea is that element; see
	./pasteCatcher.ts -->
	<textarea
		bind:this={pasteCatcherEl}
		tabindex="-1"
		aria-label={m.paste_target_ctrl_v_pastes_an_image()}
		rows="1"
		spellcheck="false"
		autocomplete="off"
		autocapitalize="off"
		inputmode="none"
		oninput={clearPasteCatcher}
		style="position:absolute;left:0;top:0;width:1px;height:1px;margin:0;padding:0;border:0;outline:none;resize:none;overflow:hidden;opacity:0;z-index:-1;color:transparent;background:transparent;"
	></textarea>
	{#if shape.draft && documentRegistry.active}
		<ShapePreview draft={shape.draft} view={view.shown} />
	{/if}
	<TextDraftEditor {text} />
	{#if line.draft && documentRegistry.active}
		<LinePreview draft={line.draft} view={view.shown} />
		<DragPoints
			points={line.points().map((p, i) => ({
				...p,
				title: i === 0 ? m.start_point() : i === 3 ? m.end_point() : m.control_point(),
				small: i === 1 || i === 2
			}))}
		/>
	{/if}
	{#if $pixelGrid}<PixelGrid />{/if}
	{#if $pluginHandles}<PluginHandles />{/if}
	{#if gradient.draft && documentRegistry.active}
		<DragPoints
			points={gradient.points().map((p, i) => ({
				...p,
				title: i === 0 ? m.gradient_start_foreground() : m.gradient_end_background()
			}))}
		/>
	{/if}
	<BrushRing {tools} />
	<!-- Color Picker: live RGB / alpha readout of the pixel under the pointer -->
	{#if tools.armed === EYEDROPPER && tools.pointerInside}
		<ColorProbeHud x={tools.pointerX} y={tools.pointerY} hostW={host.clientWidth} hostH={host.clientHeight} color={probe.color} />
	{/if}
	<TransformHandles {move} />
</div>
