import { writeFileSync } from 'node:fs';
import type { Page } from '@playwright/test';
import { expect, test } from './app';

/* Every tool on the canvas with the mouse, the keyboard and fingers.
   CANVAS_LOG=<file> writes down the picture, the view and everything drawn
   over the canvas after each step: two logs must be the same after a change
   that is not meant to change anything. */

interface Step {
	step: string;
	labels: string[];
	view: number[];
	overlay: string[];
	print: string;
	layers: number;
}

const DRAGGER = 'div.pointer-events-none.z-20';

async function setup(app: Page) {
	await app.evaluate(async () => {
		const doc = await window.kit.noise(400, 300);
		(window as any).doc = doc;
		(window as any).ui = await window.kit.lib('state/ui.ts');
		(window as any).renderer = await (await window.kit.lib('render/EditorRenderer.ts')).rendererReady;
		(await window.kit.lib('render/EditorRenderer.ts')).getEditorRenderer();
		await (await window.kit.lib('components/canvas/toolEngines.ts')).loadToolCode();
		doc.view = { zoom: 1, panX: 150, panY: 80 };
		(window as any).renderer.refreshActiveView();
		await window.kit.frame();
	});
	const log: Step[] = [];
	const box = (await app.locator('div:has(> canvas)').first().boundingBox())!;
	/** Image pixel → page position, with the view as it is now. */
	const at = async (x: number, y: number) => {
		const v = await app.evaluate(() => ({ ...(window as any).doc.view }));
		return { x: box.x + v.panX + x * v.zoom, y: box.y + v.panY + y * v.zoom };
	};
	const tool = (id: string) =>
		app.evaluate(async (id) => {
			(window as any).ui.activeToolId.set(id);
			await window.kit.frame();
		}, id);
	const move = async (x: number, y: number) => {
		const p = await at(x, y);
		await app.mouse.move(p.x, p.y, { steps: 3 });
	};
	const press = async (x: number, y: number, button: 'left' | 'right' = 'left') => {
		await move(x, y);
		await app.mouse.down({ button });
	};
	const drag = async (from: [number, number], to: [number, number], button: 'left' | 'right' = 'left') => {
		await press(...from, button);
		await move(...to);
		await app.mouse.up({ button });
	};
	const click = async (x: number, y: number) => {
		await press(x, y);
		await app.mouse.up();
	};
	const note = async (step: string): Promise<Step> => {
		const s: Omit<Step, 'step'> = await app.evaluate(async () => {
			await window.kit.frame();
			await window.kit.frame();
			const { doc } = window as any;
			const host = document.querySelector('div:has(> canvas)')!;
			const overlay = [...host.querySelectorAll('*')]
				.filter((e) => e.tagName !== 'CANVAS' && !e.hasAttribute('aria-label'))
				.map((e) => [e.tagName, e.getAttribute('class')?.trim(), e.getAttribute('style'), e.getAttribute('d'), e.getAttribute('title')].join('|'))
				.sort();
			return {
				labels: doc.history.labels(),
				view: [doc.view.zoom, doc.view.panX, doc.view.panY],
				overlay: [`cursor ${(host as HTMLElement).style.cursor}`, ...overlay],
				print: await window.kit.print(doc),
				layers: doc.layers.length
			};
		});
		log.push({ step, ...s });
		return { step, ...s };
	};
	const done = (name: string) => {
		if (process.env.CANVAS_LOG) writeFileSync(`${process.env.CANVAS_LOG}-${name}.json`, JSON.stringify(log, null, 1));
	};
	return { tool, move, press, drag, click, note, at, done, box };
}

const last = (s: Step) => s.labels[s.labels.length - 1];

test('shapes, lines and gradients: draft, bend, commit, cancel', async ({ app }) => {
	const { tool, move, press, drag, click, note, done } = await setup(app);
	const start = await note('start');
	await tool('shape');
	await press(40, 40);
	await move(140, 100);
	expect((await note('shape draft')).print).toBe(start.print);
	await app.keyboard.down('Shift');
	await note('shape square');
	await app.keyboard.up('Shift');
	await note('shape free again');
	await app.mouse.up();
	const shape = await note('shape');
	expect(last(shape)).toBe('Shape');
	await drag([200, 40], [260, 90], 'right');
	expect((await note('shape right button')).print).not.toBe(shape.print);
	await press(10, 10);
	await move(30, 30);
	await app.keyboard.press('Escape');
	await app.mouse.up();
	const before = await note('shape cancelled');

	await tool('line');
	await drag([50, 150], [200, 200]);
	let s = await note('line draft');
	expect(s.overlay.filter((o) => o.includes('line-nub'))).toHaveLength(4);
	await drag([100, 166.67], [100, 240]);
	await note('line bent');
	await app.keyboard.press('Enter');
	s = await note('line');
	expect(last(s)).toBe('Line');
	expect(s.print).not.toBe(before.print);
	await drag([50, 250], [200, 260]);
	await app.keyboard.press('Escape');
	expect((await note('line cancelled')).print).toBe(s.print);

	await app.evaluate(() => (window as any).ui.backgroundColor.set({ r: 250, g: 90, b: 20, a: 128 }));
	await tool('gradient');
	await drag([50, 50], [300, 200]);
	const draft = await note('gradient draft');
	expect(draft.print).toBe(s.print);
	expect(draft.overlay.filter((o) => o.includes('line-nub'))).toHaveLength(2);
	await drag([300, 200], [200, 250]);
	await note('gradient end moved');
	await app.keyboard.press('Enter');
	s = await note('gradient');
	expect(last(s)).toBe('Gradient');
	await drag([50, 50], [300, 200]);
	await tool('brush');
	expect((await note('gradient dropped with its tool')).print).toBe(s.print);
	await click(100, 100);
	await note('dab');
	done('drafts');
});

test('text: write, move, edit again, switch layers', async ({ app }) => {
	const { tool, drag, click, move, note, at, done } = await setup(app);
	const editor = app.locator('textarea.text-draft');
	await tool('text');
	await click(60, 60);
	await expect(editor).toBeFocused();
	await app.keyboard.type('Hello');
	await note('text draft');
	await drag([60, 60], [90, 100]); // its handle
	await note('text moved');
	await app.keyboard.press('Control+Enter');
	await expect.poll(() => app.evaluate(() => (window as any).doc.layers.length)).toBe(2);
	const s = await note('text');
	await move(95, 105);
	await click(95, 105);
	await expect(editor).toHaveValue('Hello');
	await expect(editor).toBeFocused();
	await app.keyboard.press('End');
	await app.keyboard.type(' you');
	await note('text edited');
	await click(250, 220);
	await expect.poll(() => app.evaluate(() => (window as any).doc.layers[1].text.text)).toMatch(/you/);
	expect((await note('text again')).print).not.toBe(s.print);
	await expect(editor).toBeFocused();
	await app.keyboard.type('Second');
	await app.getByText('Background', { exact: true }).click(); // in the layers panel
	await expect.poll(() => app.evaluate(() => (window as any).doc.layers.length)).toBe(3);
	expect(await app.evaluate(() => (window as any).doc.activeLayerId === (window as any).doc.layers[0].id)).toBe(true);
	await note('other layer');
	await click(20, 250);
	await expect(editor).toBeFocused();
	await app.keyboard.press('Escape');
	await note('cancelled');
	const p = await at(200, 20);
	await app.mouse.move(p.x, p.y);
	await app.mouse.wheel(0, -200);
	await note('zoomed');
	done('text');
});

test('selections: rectangle, ellipse, lasso, polygon', async ({ app }) => {
	const { tool, move, press, drag, click, note, done } = await setup(app);
	await tool('select-rect');
	await press(50, 50);
	await move(150, 110);
	await note('rect draft');
	await app.keyboard.down('Shift');
	await note('rect square');
	await app.keyboard.up('Shift');
	await app.mouse.up();
	const rect = await note('rect');
	expect(rect.print).toContain('"rect"');
	await tool('select-ellipse');
	await app.keyboard.down('Control');
	await drag([130, 90], [250, 200]);
	await app.keyboard.up('Control');
	await note('ellipse added');
	await app.keyboard.down('Alt');
	await drag([60, 60], [90, 90]);
	await app.keyboard.up('Alt');
	const cut = await note('ellipse taken away');
	await press(10, 10);
	await move(80, 80);
	await app.keyboard.press('Escape');
	await app.mouse.up();
	expect((await note('Escape ends without a selection')).print).toContain('"selection":null');
	await tool('lasso');
	await press(40, 40);
	await move(200, 60);
	await move(120, 220);
	await note('lasso draft');
	await app.mouse.up();
	const lasso = await note('lasso');
	expect(lasso.print).not.toBe(cut.print);
	await tool('select-poly');
	await click(60, 200);
	await click(200, 210);
	await click(150, 280);
	await move(100, 280);
	await note('polygon draft');
	await click(60, 200); // the first point closes it
	const poly = await note('polygon');
	expect(poly.print).not.toBe(lasso.print);
	await click(300, 20);
	await click(380, 30);
	await click(340, 90);
	await app.keyboard.press('Enter');
	const poly2 = await note('polygon with Enter');
	expect(poly2.print).not.toBe(poly.print);
	await click(300, 120);
	await click(380, 130);
	await app.keyboard.press('Escape');
	await note('polygon cancelled');
	await click(300, 120);
	await click(380, 130);
	await tool('brush');
	expect((await note('polygon dropped with its tool')).print).toBe(poly2.print);
	done('selections');
});

test('moving pixels and selections: every handle mode', async ({ app }) => {
	const { tool, move, press, drag, note, done } = await setup(app);
	const start = await note('start');
	const mode = (m: string) => app.evaluate(async (m) => {
		(window as any).ui.moveToolMode.set(m);
		await window.kit.frame();
	}, m);
	await tool('select-rect');
	await drag([50, 50], [150, 130]);
	await tool('move-pixels');
	const ready = await note('handles');
	expect(ready.overlay.filter((o) => o.includes('z-20'))).toHaveLength(9);
	await press(100, 70);
	await move(140, 100);
	await note('moving');
	await app.mouse.up();
	await app.keyboard.press('ArrowRight');
	await app.keyboard.press('Shift+ArrowDown');
	await note('nudged');
	await drag([191, 170], [230, 200]); // a corner
	await note('scaled');
	await move(80, 150);
	await note('beside it');
	await app.keyboard.press('Enter');
	const moved = await note('placed');
	expect(moved.print).not.toBe(start.print);
	for (const m of ['rotate', 'distort', 'warp']) {
		await mode(m);
		await note(`${m} handles`);
	}
	await mode('distort');
	const corner = await app.evaluate(() => {
		const b = (window as any).renderer.getActiveSelectionBounds();
		return [b.x, b.y, b.width, b.height];
	});
	await drag([corner[0], corner[1]], [corner[0] + 15, corner[1] + 25]);
	await note('distorted');
	await mode('warp');
	await drag([corner[0] + corner[2], corner[1] + corner[3]], [corner[0] + corner[2] - 20, corner[1] + corner[3] + 10]);
	await note('warped');
	await tool('select-rect'); // another tool puts the pixels down
	const placed = await note('placed by another tool');
	expect(placed.print).not.toBe(moved.print);
	await app.keyboard.press('Control+d');
	await tool('move-pixels');
	await mode('rotate');
	await note('rotate selects everything');
	await drag([200, 5], [260, 30]);
	await note('turned');
	await app.evaluate(async () => (await window.kit.lib('state/moveTransform.ts')).moveTransformAction.set('cancel'));
	expect((await note('turn thrown away')).print).not.toBe(placed.print); // all selected now
	await mode('move');
	await app.keyboard.press('Control+d');

	await tool('select-ellipse');
	await drag([50, 50], [150, 130]);
	await tool('move-selection');
	await note('selection handles');
	await press(100, 90);
	await move(160, 110);
	await note('selection moving');
	await app.mouse.up();
	const sel = await note('selection moved');
	await app.keyboard.press('ArrowLeft');
	expect((await note('selection nudged')).print).not.toBe(sel.print);
	await drag([209, 150], [240, 190]);
	await note('selection scaled');
	done('move');
});

test('brushes, stamp, recolor, picker, zoom and pan', async ({ app }) => {
	const { tool, move, press, drag, click, note, at, done } = await setup(app);
	await tool('brush');
	await move(100, 100);
	const ring = await note('brush ring');
	expect(ring.overlay.some((o) => o.includes('brush-preview-ring'))).toBe(true);
	await press(100, 100);
	await move(180, 140);
	await note('painting');
	await app.mouse.up();
	await note('stroke');
	for (const t of ['pencil', 'eraser', 'recolor']) {
		await tool(t);
		const before = await note(`${t} ready`);
		await drag([50, 200], [200, 220]);
		expect((await note(t)).print).not.toBe(before.print);
	}
	await tool('clone-stamp');
	await app.keyboard.down('Alt');
	await click(300, 60);
	await app.keyboard.up('Alt');
	await move(100, 250);
	const marker = await note('stamp source');
	expect(marker.overlay.some((o) => o.includes('clone-source-ring'))).toBe(true);
	await press(100, 250);
	await move(150, 260);
	await note('stamping');
	await app.mouse.up();
	expect((await note('stamped')).print).not.toBe(marker.print);
	await tool('eyedropper');
	await move(33, 44);
	await app.waitForTimeout(80);
	await note('picker');
	await click(33, 44);
	expect(await app.evaluate(() => {
		let c: any;
		(window as any).ui.foregroundColor.subscribe((v: unknown) => (c = v))();
		return c.r + c.g + c.b;
	})).toBeGreaterThan(0);
	await tool('pan');
	await drag([100, 100], [130, 120]);
	const panned = await note('pan');
	expect(panned.view).toEqual([1, 180, 100]);
	await tool('brush');
	await app.keyboard.down('Space');
	await drag([100, 100], [90, 95]);
	await note('pan with the space bar');
	await app.keyboard.up('Space');
	const p = await at(100, 100);
	await app.mouse.move(p.x, p.y);
	await app.mouse.wheel(0, -300);
	const wheel = await note('wheel');
	expect(wheel.view[0]).toBeGreaterThan(1.3);
	await tool('zoom');
	await click(100, 100);
	await drag([100, 100], [100, 100], 'right');
	expect((await note('zoom tool')).view[0]).toBeCloseTo(wheel.view[0], 5);
	done('brushes');
});

test('fingers: one paints, two zoom without painting', async ({ app }) => {
	const { tool, note, box, done } = await setup(app);
	await tool('brush');
	const cdp = await app.context().newCDPSession(app);
	const touch = (type: string, ...points: [number, number][]) =>
		cdp.send('Input.dispatchTouchEvent', { type: type as any, touchPoints: points.map(([x, y], id) => ({ x: box.x + 150 + x, y: box.y + 80 + y, id })) });
	const start = await note('start');
	await touch('touchStart', [100, 100]);
	await touch('touchMove', [140, 120]);
	await touch('touchEnd');
	const painted = await note('finger stroke');
	expect(painted.print).not.toBe(start.print);
	expect(painted.view).toEqual(start.view);
	await touch('touchStart', [100, 100]);
	await touch('touchStart', [100, 100], [200, 100]);
	await touch('touchMove', [80, 110], [240, 110]);
	await touch('touchMove', [60, 120], [260, 120]);
	await touch('touchEnd');
	const pinched = await note('pinch');
	expect(pinched.print).toBe(painted.print);
	expect(pinched.view[0]).toBeCloseTo(2, 1);
	await touch('touchStart', [100, 100]);
	await touch('touchMove', [120, 110]);
	await touch('touchEnd');
	expect((await note('finger stroke after the pinch')).print).not.toBe(painted.print);
	// While an effect's window shows its preview, one finger moves the view.
	await app.evaluate(async () => (await window.kit.lib('services/commandRegistry.ts')).commands.run('effects.gaussianBlur'));
	await expect.poll(() => app.evaluate(() => (window as any).renderer.hasActiveLayerFilterPreview())).toBe(true);
	await touch('touchStart', [20, 20]);
	await touch('touchMove', [50, 40]);
	await touch('touchEnd');
	expect((await note('finger during a preview')).view[1]).toBeCloseTo(pinched.view[1] + 30, 0);
	await app.evaluate(async () => (await window.kit.lib('services/dialogService.ts')).closeDialog());
	done('touch');
});

test('dropped and pasted pictures', async ({ app }) => {
	const { note, done } = await setup(app);
	await app.evaluate(async () => {
		const c = new OffscreenCanvas(40, 30);
		const g = c.getContext('2d')!;
		g.fillStyle = '#f80';
		g.fillRect(0, 0, 40, 30);
		const data = new DataTransfer();
		data.items.add(new File([await c.convertToBlob()], 'x.png', { type: 'image/png' }));
		window.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }));
		window.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }));
	});
	await expect.poll(() => app.locator(DRAGGER).count()).toBe(9);
	await note('paste floats');
	await app.keyboard.press('Enter');
	const s = await note('paste placed');
	expect(s.labels.length).toBeGreaterThan(0);
	done('paste');
});

test('what is drawn over the canvas follows every zoom', async ({ app }) => {
	const { tool, drag, click, at } = await setup(app);
	const off = async (selector: string, points: [number, number][]) => {
		await app.evaluate(() => window.kit.frame());
		const nubs = await app.locator(selector).all();
		expect(nubs).toHaveLength(points.length);
		let worst = 0;
		for (const [i, nub] of nubs.entries()) {
			const b = (await nub.boundingBox())!;
			const p = await at(...points[i]);
			worst = Math.max(worst, Math.abs(b.x + b.width / 2 - p.x), Math.abs(b.y + b.height / 2 - p.y));
		}
		return worst;
	};
	for (const [id, points] of [
		['line', [[60, 60], [120, 80], [180, 100], [240, 120]]],
		['gradient', [[60, 60], [240, 120]]]
	] as [string, [number, number][]][]) {
		for (const zoom of ['key', 'menu command', 'size of the window']) {
			await tool(id);
			await drag([60, 60], [240, 120]);
			expect(await off('.line-nub', points), `${id} at first`).toBeLessThan(1.5);
			if (zoom === 'key') await app.keyboard.press('Control+=');
			else if (zoom === 'menu command') await app.evaluate(async () => (await window.kit.lib('services/commandRegistry.ts')).commands.run('view.actualSize'));
			else {
				const size = app.viewportSize()!;
				await app.setViewportSize({ width: size.width + (id === 'line' ? -80 : 80), height: size.height });
				await app.waitForTimeout(400);
			}
			expect.soft(await off('.line-nub', points), `${id} after ${zoom}`).toBeLessThan(1.5);
			await app.keyboard.press('Escape');
		}
	}
	await tool('select-rect');
	await drag([60, 60], [240, 120]);
	await tool('move-pixels');
	await app.keyboard.press('Control+=');
	const frame: [number, number][] = [[60, 60], [150, 60], [240, 60], [240, 90], [240, 120], [150, 120], [60, 120], [60, 90], [150, 90]];
	expect.soft(await off(DRAGGER, frame), 'handles').toBeLessThan(1.5);
	await tool('text');
	await click(80, 80);
	await app.keyboard.type('Hi');
	await app.evaluate(async () => (await window.kit.lib('services/commandRegistry.ts')).commands.run('view.zoomIn'));
	expect.soft(await off('.text-nub', [[80, 80]]), 'text').toBeLessThan(1.5);
	await app.keyboard.press('Escape');
});
