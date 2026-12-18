import { expect, test } from './app';
import type { Page } from '@playwright/test';

/** Paints straight pen strokes (synthetic pointer events with pressure) with
 * a brush tip on a white picture and returns the red channel of row `row`. */
async function paint(app: Page, tip: string, strokes: { y: number; pressure: number; back?: boolean }[], size = 16, row = 50) {
	return app.evaluate(
		async ({ tip, strokes, size, row }) => {
			const { lib } = window.kit;
			const { openSurfaceAsDocument } = await lib('services/fileService.ts');
			const ui = await lib('state/ui.ts');
			ui.brushPressure.set(true);
			const r = await (await lib('render/EditorRenderer.ts')).rendererReady;
			const w = 200, h = 100;
			const c = new OffscreenCanvas(w, h);
			const g = c.getContext('2d')!;
			g.fillStyle = '#fff';
			g.fillRect(0, 0, w, h);
			const doc = await openSurfaceAsDocument(r.surfaces.createFromBitmap(c.transferToImageBitmap()), w, h, tip);
			ui.activeToolId.set('brush');
			ui.brushMode.set('paint');
			ui.brushTip.set(tip);
			ui.brushSize.set(size);
			ui.brushOpacity.set(100);
			ui.foregroundColor.set({ r: 0, g: 0, b: 0, a: 255 });
			// The view settles a moment after the picture opens.
			let last = '';
			for (let i = 0; i < 40; i++) {
				await window.kit.frame();
				const now = `${doc.view.panX},${doc.view.panY},${doc.view.zoom}`;
				if (now === last && i > 3) break;
				last = now;
			}
			const canvas = document.querySelector('canvas')!;
			const box = canvas.getBoundingClientRect();
			const send = (type: string, x: number, y: number, pressure: number) =>
				canvas.dispatchEvent(
					new PointerEvent(type, {
						pointerId: 7, pointerType: 'pen', isPrimary: true, pressure,
						clientX: box.left + doc.view.panX + x * doc.view.zoom,
						clientY: box.top + doc.view.panY + y * doc.view.zoom,
						button: type === 'pointermove' ? -1 : 0, buttons: type === 'pointerup' ? 0 : 1, bubbles: true
					})
				);
			for (const s of strokes) {
				for (let x = 20; x <= 180; x += 4) send(x === 20 ? 'pointerdown' : 'pointermove', x, s.y, s.pressure);
				// Back over the same line within the same stroke.
				if (s.back) for (let x = 176; x >= 20; x -= 4) send('pointermove', x, s.y, s.pressure);
				send('pointerup', s.back ? 20 : 180, s.y, 0);
				await window.kit.frame();
			}
			const { extractStraightBytes } = await lib('render/readback.ts');
			const px = extractStraightBytes(r, r.surfaces.getTexture(doc.activeLayer.surfaceId)).pixels as Uint8ClampedArray;
			// The column through the middle, top to bottom (red channel).
			return Array.from({ length: h }, (_, y) => px[(y * w + 100) * 4]).concat(
				Array.from({ length: w }, (_, x) => px[(row * w + x) * 4])
			);
		},
		{ tip, strokes, size, row }
	);
}

const column = (v: number[]) => v.slice(0, 100);
const ink = (v: number[]) => column(v).reduce((s, x) => s + (255 - x), 0);

test('every brush tip paints', async ({ app }) => {
	for (const tip of ['round', 'pencil', 'ink', 'calligraphy', 'airbrush', 'charcoal', 'spray', 'bristle']) {
		const v = await paint(app, tip, [{ y: 50, pressure: 1 }], 20);
		expect(ink(v), tip).toBeGreaterThan(200);
	}
});

test('within a stroke a pencil builds up only to the pressure, an airbrush keeps adding', async ({ app }) => {
	const once = ink(await paint(app, 'pencil', [{ y: 50, pressure: 0.5 }]));
	const twice = ink(await paint(app, 'pencil', [{ y: 50, pressure: 0.5, back: true }]));
	expect(Math.abs(twice - once)).toBeLessThanOrEqual(once * 0.02);
	const harder = ink(await paint(app, 'pencil', [{ y: 50, pressure: 1 }]));
	expect(harder).toBeGreaterThan(once * 1.3);
	const air1 = ink(await paint(app, 'airbrush', [{ y: 50, pressure: 1 }]));
	const air2 = ink(await paint(app, 'airbrush', [{ y: 50, pressure: 1, back: true }]));
	expect(air2).toBeGreaterThan(air1 * 1.3);
});

test('the ink pen gets wider the harder one presses', async ({ app }) => {
	const width = (v: number[]) => column(v).filter((x) => x < 128).length;
	const light = width(await paint(app, 'ink', [{ y: 50, pressure: 0.2 }], 24));
	const hard = width(await paint(app, 'ink', [{ y: 50, pressure: 1 }], 24));
	expect(hard).toBeGreaterThanOrEqual(20);
	expect(light).toBeLessThan(hard / 2);
});

test('the round brush is narrower under light pressure', async ({ app }) => {
	const width = (v: number[]) => column(v).filter((x) => x < 128).length;
	const light = width(await paint(app, 'round', [{ y: 50, pressure: 0.1 }], 30));
	const full = width(await paint(app, 'round', [{ y: 50, pressure: 1 }], 30));
	expect(full).toBeGreaterThanOrEqual(24);
	expect(light).toBeLessThan(full / 2);
});

test('finger pressure: real pressure, else the size of the touch, else full', async ({ app }) => {
	const got = await app.evaluate(async () => {
		const { penPressure } = await window.kit.lib('components/canvas/stroke.svelte.ts');
		(await window.kit.lib('state/ui.ts')).brushPressure.set(true);
		const ev = (o: PointerEventInit) => penPressure(new PointerEvent('pointermove', o));
		return [
			ev({ pointerType: 'pen', pressure: 0.3 }),
			ev({ pointerType: 'mouse', pressure: 0.5 }),
			ev({ pointerType: 'touch', pressure: 0.7, width: 1, height: 1 }),
			ev({ pointerType: 'touch', pressure: 0.5, width: 20, height: 22 }),
			ev({ pointerType: 'touch', pressure: 0.5, width: 60, height: 58 }),
			ev({ pointerType: 'touch', pressure: 0.5, width: 1, height: 1 })
		];
	});
	expect(got[0]).toBeCloseTo(0.3);
	expect(got[1]).toBe(1);
	expect(got[2]).toBe(1); // a finger pressing 0.7 is already pressing hard
	expect(got[3]).toBeCloseTo(8 / 26);
	expect(got[4]).toBe(1);
	expect(got[5]).toBe(1);
});

test('switching pressure off paints every stroke at full size', async ({ app }) => {
	const got = await app.evaluate(async () => {
		const { penPressure } = await window.kit.lib('components/canvas/stroke.svelte.ts');
		const ui = await window.kit.lib('state/ui.ts');
		const light = () => penPressure(new PointerEvent('pointermove', { pointerType: 'pen', pressure: 0.1 }));
		let byDefault = true;
		ui.brushPressure.subscribe((v: boolean) => (byDefault = v))();
		const off = light();
		ui.brushPressure.set(true);
		const on = light();
		ui.brushPressure.set(false);
		return { byDefault, on, off };
	});
	expect(got.byDefault).toBe(false);
	expect(got.on).toBeCloseTo(0.1);
	expect(got.off).toBe(1);
	await app.evaluate(async () => {
		await window.kit.noise(60, 60);
		(await window.kit.lib('state/ui.ts')).activeToolId.set('brush');
	});
	// The switch sits at the top of the brush dropdown, which stays open.
	await app.locator('.isp-arrow').first().click();
	const sw = app.getByRole('switch', { name: /pressure/i });
	await expect(sw).toHaveAttribute('aria-checked', 'false');
	await sw.click();
	await expect(sw).toHaveAttribute('aria-checked', 'true');
	await app.waitForTimeout(300);
	await app.screenshot({ path: 'C:/Users/mtoth/AppData/Local/Temp/claude/8058e9f3efeb525e/d0f13fdd-39f9-4569-bf29-2a2d81f79dc4/scratchpad/druckschalter.png' });
	await sw.click();
	await expect(sw).toHaveAttribute('aria-checked', 'false');
});

test('the brush dropdown lists the tips and the two other modes', async ({ app }) => {
	await app.evaluate(async () => {
		(await window.kit.lib('state/ui.ts')).activeToolId.set('brush');
		await window.kit.noise(100, 100);
	});
	const arrow = app.locator('.isp-arrow').first();
	await arrow.click();
	const items = app.locator('.isp-menu .isp-item');
	expect(await items.count()).toBe(10);
	await app.screenshot({ path: 'C:/Users/mtoth/AppData/Local/Temp/claude/8058e9f3efeb525e/d0f13fdd-39f9-4569-bf29-2a2d81f79dc4/scratchpad/dropdown.png' });
	const state = () =>
		app.evaluate(async () => {
			const u = await window.kit.lib('state/ui.ts');
			const get = (store: any) => {
				let v;
				store.subscribe((x: unknown) => (v = x))();
				return v;
			};
			return [get(u.brushMode), get(u.brushTip)];
		});
	// Choosing exposure switches the mode; choosing a tip switches back.
	await items.nth(8).click();
	expect((await state())[0]).toBe('exposure');
	await arrow.click();
	await items.nth(1).click();
	expect(await state()).toEqual(['paint', 'pencil']);
});

test('the phone colour pair swaps the colours', async ({ app }) => {
	await app.setViewportSize({ width: 400, height: 860 });
	await app.evaluate(async () => {
		const mobile = await window.kit.lib('state/mobile.ts');
		mobile.layoutMode.set('mobile');
		const ui = await window.kit.lib('state/ui.ts');
		ui.foregroundColor.set({ r: 255, g: 0, b: 255, a: 255 });
		ui.backgroundColor.set({ r: 0, g: 0, b: 0, a: 255 });
		await window.kit.noise(60, 60);
	});
	await app.locator('.m-tools .csp-swap').click();
	const fg = await app.evaluate(async () => {
		const ui = await window.kit.lib('state/ui.ts');
		let v: any;
		ui.foregroundColor.subscribe((x: any) => (v = x))();
		return v;
	});
	expect(fg).toEqual({ r: 0, g: 0, b: 0, a: 255 });
	// Only the icon in the brush button: no room for its name on a phone.
	await app.evaluate(async () => (await window.kit.lib('state/ui.ts')).activeToolId.set('brush'));
	expect(await app.locator('.isp-label-inline').count()).toBe(0);
	await app.screenshot({ path: 'C:/Users/mtoth/AppData/Local/Temp/claude/8058e9f3efeb525e/d0f13fdd-39f9-4569-bf29-2a2d81f79dc4/scratchpad/phone.png' });
	// The brush menu on a phone: switches with icons, tips without names.
	await app.locator('.isp-arrow').first().click();
	await expect(app.locator('.isp-menu .isp-item-label')).toHaveCount(0);
	await expect(app.locator('.isp-switch-label')).toHaveCount(0);
	await app.screenshot({ path: 'C:/Users/mtoth/AppData/Local/Temp/claude/8058e9f3efeb525e/d0f13fdd-39f9-4569-bf29-2a2d81f79dc4/scratchpad/phone-menu.png' });
});

test('dialogs put the caret into their first field on a computer, not on a phone', async ({ app }) => {
	const focused = async () => {
		await app.evaluate(async () => (await window.kit.lib('services/commandRegistry.ts')).commands.run('file.new'));
		await app.waitForTimeout(300);
		const tag = await app.evaluate(() => document.activeElement?.tagName ?? '');
		await app.keyboard.press('Escape');
		await app.waitForTimeout(200);
		return tag;
	};
	expect(await focused()).toBe('INPUT');
	await app.setViewportSize({ width: 400, height: 860 });
	await app.evaluate(async () => (await window.kit.lib('state/mobile.ts')).layoutMode.set('mobile'));
	expect(await focused()).not.toBe('INPUT');
	// A new picture on a phone starts upright.
	await app.evaluate(async () => (await window.kit.lib('services/commandRegistry.ts')).commands.run('file.new'));
	const inputs = app.locator('input[type=number]');
	await expect(inputs.nth(0)).toHaveValue('1080');
	await expect(inputs.nth(1)).toHaveValue('1920');
	await app.keyboard.press('Escape');
});

test('strokes bend through the pointer positions; smoothing leaves out small wobbles', async ({ app }) => {
	const run = (smoothing: boolean, pts: number[][]) =>
		app.evaluate(
			async ({ smoothing, pts }) => {
				const { Stroke } = await window.kit.lib('components/canvas/stroke.svelte.ts');
				(await window.kit.lib('state/ui.ts')).brushSmoothing.set(smoothing);
				const got: { x: number; y: number }[] = [];
				const s = new Stroke();
				s.engine = { lineTo: (p: { x: number; y: number }) => got.push({ x: p.x, y: p.y }), finish() {}, cancel() {} };
				const ev = (type: string, x: number, y: number) => new PointerEvent(type, { pointerId: 7, clientX: x, clientY: y, pointerType: 'mouse' });
				s.start(ev('pointerdown', pts[0][0], pts[0][1]));
				const id = (p: { clientX: number; clientY: number }) => ({ x: p.clientX, y: p.clientY });
				for (const [x, y] of pts.slice(1)) s.moveTo(ev('pointermove', x, y), { x, y }, id);
				s.finish();
				(await window.kit.lib('state/ui.ts')).brushSmoothing.set(false);
				return got;
			},
			{ smoothing, pts }
		);
	// A square's corners, far apart: the stroke passes every corner on a
	// curve, in small steps, and bulges past the straight edge between them.
	const square = [[0, 0], [100, 0], [100, 100], [0, 100], [0, 0], [100, 0]];
	const curve = await run(false, square);
	for (const [x, y] of square.slice(1)) expect(curve.some((p) => Math.hypot(p.x - x, p.y - y) < 0.01)).toBe(true);
	for (let i = 1; i < curve.length; i++) expect(Math.hypot(curve[i].x - curve[i - 1].x, curve[i].y - curve[i - 1].y)).toBeLessThan(3);
	expect(Math.max(...curve.map((p) => p.x))).toBeGreaterThan(105);
	// A shaky straight line: without smoothing the shake stays, with it the
	// line is (nearly) straight.
	const shaky = Array.from({ length: 60 }, (_, i) => [i * 4, 50 + (i % 2 ? 4 : -4)]);
	const spread = (ps: { y: number }[]) => {
		const ys = ps.slice(Math.floor(ps.length / 4)).map((p) => p.y);
		return Math.max(...ys) - Math.min(...ys);
	};
	const raw = await run(false, shaky);
	const smooth = await run(true, shaky);
	expect(spread(raw)).toBeGreaterThan(7);
	expect(spread(smooth)).toBeLessThan(3);
	// Inside the string's length nothing is drawn yet.
	expect(await run(true, [[0, 0], [5, 3], [8, -4]])).toHaveLength(0);
});
