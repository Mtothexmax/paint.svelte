import type { Page } from '@playwright/test';
import { expect, test } from './app';

/* Every kind of step that exchanges surfaces, run in page. */
const STEPS = () => {
	const { lib } = window.kit;
	return async () => {
		const [sel, layers, fx, size, fill, crop, text] = await Promise.all(
			['services/selectionService.ts', 'services/layersService.ts', 'render/effects.ts', 'render/resize.ts', 'services/fillService.ts', 'render/crop.ts', 'services/textService.ts'].map(lib)
		);
		const r = await (await lib('render/EditorRenderer.ts')).rendererReady;
		const red = { r: 220, g: 30, b: 40, a: 255 };
		const rect = (x: number, y: number, w: number, h: number) => sel.setRectSelection('rect', { x, y }, { x: x + w, y: y + h });
		return {
			r,
			steps: [
				['select', () => rect(40, 40, 60, 50)],
				['fill selection', () => sel.fillSelection(red)],
				['select ellipse', () => sel.setRectSelection('ellipse', { x: 120, y: 60 }, { x: 260, y: 190 })],
				['invert colours there', () => fx.invertColorsScoped(r)],
				['invert selection', () => sel.invertSelection()],
				['delete', () => sel.deleteSelection()],
				['deselect', () => sel.deselect()],
				['sepia', () => fx.sepiaScoped(r)],
				['add layer', () => layers.addLayer()],
				['select on it', () => rect(10, 100, 90, 90)],
				['fill it', () => sel.fillSelection({ r: 10, g: 200, b: 90, a: 255 })],
				['deselect again', () => sel.deselect()],
				['bucket', () => fill.applyFill(200, 20, red)],
				['blend mode', (d: any) => layers.setLayerBlendMode(d.activeLayerId, 'multiply')],
				['duplicate', (d: any) => layers.duplicateLayer(d.activeLayerId)],
				['flip', () => layers.flipLayer('horizontal')],
				['reorder', (d: any) => layers.moveLayer(d.activeLayerId, -1)],
				['merge down', (d: any) => { layers.selectLayer(d.layers[d.layers.length - 1].id); layers.mergeDown(); }],
				['hide', (d: any) => layers.setLayerVisibility(d.layers[0].id, false)],
				['delete layer', (d: any) => layers.deleteLayer(d.layers[0].id)],
				['blur', () => fx.gaussianBlurActiveLayer(r, 4)],
				['text', () => text.commitTextDraft({ text: 'Hi', x: 20, y: 20, family: 'Arial', size: 40, bold: false, italic: false, underline: false, strike: false, align: 'left', color: red })],
				['select for crop', () => rect(16, 8, 200, 150)],
				['crop', () => crop.cropToSelection(r)],
				['resize', () => size.resizeImage(r, 100, 80)],
				['bigger canvas', () => size.resizeCanvas(r, 160, 120, 0, 0)],
				['flatten', () => layers.flattenImage()],
				['invert', () => fx.invertColorsScoped(r)]
			] as [string, (d: any) => unknown][]
		};
	};
};

for (const pack of [false, true]) {
	test(`undo and redo give back every state exactly (${pack ? 'packed' : 'plain'})`, async ({ app }) => {
		const bad = await app.evaluate(
			async ([steps, pack]) => {
				const { r, steps: list } = await (0, eval)(`(${steps})`)()();
				const { packHistories } = await window.kit.lib('render/historyMemory.ts');
				const tidy = () => pack && packHistories(r.surfaces, [doc]);
				const doc = await window.kit.noise(320, 240);
				const states = [await window.kit.print(doc)];
				const out: string[] = [];
				for (const [name, run] of list) {
					const before = doc.history.length;
					await run(doc);
					if (doc.history.length !== before + 1) out.push(`${name}: ${doc.history.length - before} steps`);
					states.push(await window.kit.print(doc));
					tidy();
				}
				const compare = async (way: string) => {
					const i = doc.history.cursor + 1;
					if ((await window.kit.print(doc)) !== states[i]) out.push(`${way} to ${i}: ${doc.history.labels()[i] ?? 'end'}`);
					tidy();
				};
				for (let round = 0; round < 2; round++) {
					while (doc.history.undo()) await compare('undo');
					while (doc.history.redo()) await compare('redo');
				}
				return out;
			},
			[STEPS.toString(), pack] as const
		);
		expect(bad).toEqual([]);
	});
}

test('steps take little memory, and closing gives all of it back', async ({ app }) => {
	const m = await app.evaluate(async () => {
		const { lib, noise, print } = window.kit;
		const [sel, mem, rr, files] = await Promise.all(
			['services/selectionService.ts', 'render/historyMemory.ts', 'render/EditorRenderer.ts', 'services/fileService.ts'].map(lib)
		);
		const { documentRegistry } = await lib('core/document/registry.ts');
		const { surfaces } = await rr.rendererReady;
		const count = () => surfaces.surfaces.size + surfaces.packed.size;
		const before = count();
		const doc = await noise(1600, 1200);
		const full = surfaces.bytesOf(doc.layers[0].surfaceId);
		const states: string[] = [await print(doc)];
		for (let i = 0; i < 20; i++) {
			sel.setRectSelectionUnrecorded('rect', { x: 40 * i, y: 30 * i }, { x: 40 * i + 50, y: 30 * i + 50 });
			sel.fillSelection({ r: i * 12, g: 80, b: 200, a: 255 });
			states.push(await print(doc));
		}
		mem.packHistories(surfaces, [doc]);
		const packed = mem.historyBytes(surfaces, doc);
		// Travelling keeps it small.
		for (let i = 0; i < 20; i++) doc.history.undo();
		const undone = mem.historyBytes(surfaces, doc);
		for (let i = 0; i < 20; i++) doc.history.redo();
		// A tight budget drops the oldest steps; the rest still works.
		mem.trimHistories(surfaces, [doc], packed / 2);
		const left = doc.history.length;
		while (doc.history.undo());
		const firstKept = (JSON.parse(await print(doc)).layers[0][4]) === JSON.parse(states[20 - left]).layers[0][4];
		documentRegistry.close(doc.id);
		void files;
		return { full, packed: packed / full, undone: undone / full, left, firstKept, leak: count() - before };
	});
	// 20 full copies without packing.
	expect(m.packed).toBeLessThan(0.2);
	expect(m.undone).toBeLessThan(0.2);
	expect(m.left).toBeLessThan(15);
	expect(m.left).toBeGreaterThanOrEqual(3);
	expect(m.firstKept).toBe(true);
	expect(m.leak).toBe(0);
});

test('more steps than the limit: the rest can still be undone', async ({ app }) => {
	const ok = await app.evaluate(async () => {
		const { lib, noise, print } = window.kit;
		const fx = await lib('render/effects.ts');
		const r = await (await lib('render/EditorRenderer.ts')).rendererReady;
		const doc = await noise(64, 64);
		const states: string[] = [await print(doc)];
		for (let i = 0; i < 106; i++) {
			if (i % 2) fx.invertColorsActiveLayer(r);
			else fx.gaussianBlurActiveLayer(r, 1);
			states.push(await print(doc));
		}
		const steps = doc.history.length;
		while (doc.history.undo());
		return { steps, same: (await print(doc)) === states[6] };
	});
	expect(ok).toEqual({ steps: 100, same: true });
});

/** Drags between two image points of `window.doc` with the mouse. */
function dragOn(app: Page) {
	const at = (x: number, y: number) =>
		app.evaluate(
			([x, y]) => {
				const doc = (window as any).doc;
				const box = document.querySelector('canvas')!.getBoundingClientRect();
				return [box.left + doc.view.panX + x * doc.view.zoom, box.top + doc.view.panY + y * doc.view.zoom];
			},
			[x, y]
		);
	return async (x0: number, y0: number, x1: number, y1: number) => {
		const [a, b] = [await at(x0, y0), await at(x1, y1)];
		await app.mouse.move(a[0], a[1]);
		await app.mouse.down();
		await app.mouse.move((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, { steps: 4 });
		await app.mouse.move(b[0], b[1], { steps: 4 });
		await app.mouse.up();
	};
}

test('moved and pasted pixels, then undo', async ({ app }) => {
	const start = await app.evaluate(async () => {
		const { lib, noise, print, frame } = window.kit;
		const doc = await noise(400, 300);
		(window as any).doc = doc;
		(await lib('services/selectionService.ts')).setRectSelection('rect', { x: 40, y: 40 }, { x: 160, y: 120 });
		(await lib('state/ui.ts')).activeToolId.set('move-pixels');
		await frame();
		return print(doc);
	});
	await dragOn(app)(70, 60, 190, 170);
	const moved = await app.evaluate(async () => {
		const { lib, print } = window.kit;
		(await lib('state/moveTransform.ts')).finishFloatingMove();
		return print((window as any).doc);
	});
	expect(moved).not.toBe(start);
	// Cut the moved pixels and paste them as a layer (no system clipboard).
	const out = await app.evaluate(async () => {
		const { lib, print } = window.kit;
		const doc = (window as any).doc;
		Object.defineProperty(navigator, 'clipboard', { value: undefined, configurable: true });
		const clip = await lib('services/clipboardService.ts');
		const { finishFloatingMove } = await lib('state/moveTransform.ts');
		const { commands } = await lib('services/commandRegistry.ts');
		const { packHistories } = await lib('render/historyMemory.ts');
		const { surfaces } = await (await lib('render/EditorRenderer.ts')).rendererReady;
		void clip;
		const states = [await print(doc)];
		const from = doc.history.cursor;
		await commands.run('edit.cut');
		await commands.run('edit.pasteNewLayer');
		await new Promise((r) => setTimeout(r, 300));
		finishFloatingMove();
		const end = await print(doc);
		const labels = doc.history.labels();
		packHistories(surfaces, [doc]);
		while (doc.history.cursor > from) doc.history.undo();
		states.push(await print(doc));
		while (doc.history.redo());
		states.push(await print(doc));
		const layers = doc.layers.length;
		while (doc.history.cursor >= 1) doc.history.undo();
		return { back: states[0] === states[1], again: states[2] === end, labels, layers, first: await print(doc) };
	});
	expect(out.labels).toEqual(['Rectangle Select', 'Move Selection', 'Cut', 'Paste Into New Layer']);
	expect([out.back, out.again, out.layers]).toEqual([true, true, 2]);
	expect(out.first).toBe(start);
});

test('brush strokes with the mouse, then undo', async ({ app }) => {
	const start = await app.evaluate(async () => {
		const doc = await window.kit.noise(400, 300);
		(window as any).doc = doc;
		(await window.kit.lib('state/ui.ts')).activeToolId.set('brush');
		await window.kit.frame();
		return window.kit.print(doc);
	});
	const drag = dragOn(app);
	await drag(50, 50, 200, 120);
	await drag(60, 200, 300, 180);
	const painted = await app.evaluate(() => window.kit.print((window as any).doc));
	expect(painted).not.toBe(start);
	expect(await app.evaluate(() => (window as any).doc.history.labels())).toEqual(['Brush Stroke', 'Brush Stroke']);
	await app.waitForTimeout(700); // the history is packed shortly after
	const packed = await app.evaluate(async () => {
		const { surfaces } = await (await window.kit.lib('render/EditorRenderer.ts')).rendererReady;
		return surfaces.packed.size;
	});
	expect(packed).toBe(2);
	await app.keyboard.press('Control+z');
	await app.keyboard.press('Control+z');
	expect(await app.evaluate(() => window.kit.print((window as any).doc))).toBe(start);
	await app.keyboard.press('Control+y');
	await app.keyboard.press('Control+y');
	expect(await app.evaluate(() => window.kit.print((window as any).doc))).toBe(painted);
});
