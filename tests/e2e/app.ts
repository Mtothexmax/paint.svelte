import { test as base, expect, type Page } from '@playwright/test';

/* Runs inside the page: the dev server hands out the app's own modules, so the
   tests work on the very instances the running app uses. */
export interface PageKit {
	lib(path: string): Promise<any>;
	/** Opens a document with noise as its only layer. */
	noise(width: number, height: number, seed?: number): Promise<any>;
	/** Fingerprint of everything a document shows and knows. */
	print(doc: any): Promise<string>;
	frame(): Promise<void>;
}
declare global {
	interface Window {
		kit: PageKit;
	}
}

async function install(page: Page): Promise<void> {
	await page.evaluate(() => {
		const lib = (path: string) => import(/* @vite-ignore */ `/paint.svelte/src/lib/${path}`);
		const hash = (bytes: ArrayLike<number>) => {
			let h = 2166136261;
			for (let i = 0; i < bytes.length; i++) h = Math.imul(h ^ bytes[i], 16777619);
			return (h >>> 0).toString(16);
		};
		window.kit = {
			lib,
			frame: () => new Promise((r) => requestAnimationFrame(() => r())),
			async noise(width, height, seed = 1) {
				const { rendererReady } = await lib('render/EditorRenderer.ts');
				const { openSurfaceAsDocument } = await lib('services/fileService.ts');
				const img = new ImageData(width, height);
				let s = seed;
				for (let i = 0; i < img.data.length; i++) {
					s = (s * 1103515245 + 12345) & 0x7fffffff;
					img.data[i] = i % 4 === 3 ? 255 - ((s >> 16) & 63) : (s >> 16) & 255;
				}
				const renderer = await rendererReady;
				const id = renderer.surfaces.createFromBitmap(await createImageBitmap(img));
				return openSurfaceAsDocument(id, width, height, `Test ${seed}`);
			},
			async print(doc) {
				const { rendererReady } = await lib('render/EditorRenderer.ts');
				const { extractStraightBytes } = await lib('render/readback.ts');
				const renderer = await rendererReady;
				const pixels = (id: string) => {
					const px = extractStraightBytes(renderer, renderer.surfaces.getTexture(id)).pixels as Uint8ClampedArray;
					// The colour of a fully transparent pixel means nothing.
					for (let i = 3; i < px.length; i += 4) if (!px[i]) px[i - 3] = px[i - 2] = px[i - 1] = 0;
					return hash(px);
				};
				const sel = doc.selection;
				return JSON.stringify({
					size: [doc.width, doc.height],
					layers: doc.layers.map((l: any) => [l.name, l.visible, l.opacity, l.blendMode, pixels(l.surfaceId)]),
					selection: sel.active ? [sel.kind, sel.rect, sel.inverted, pixels(sel.maskId)] : null
				});
			}
		};
	});
}

/** A loaded app. Fails the test when the page logs an error. */
export const test = base.extend<{ app: Page; allowErrors: RegExp[] }>({
	allowErrors: [[], { option: true }],
	app: async ({ page, allowErrors }, use) => {
		const errors: string[] = [];
		page.on('pageerror', (e) => errors.push(`${e.name}: ${e.message}`));
		page.on('console', (m) => {
			if (m.type() === 'error') errors.push(m.text());
		});
		await page.goto('./');
		await page.waitForFunction(() => !!document.querySelector('canvas'));
		await install(page);
		await page.evaluate(async () => {
			await (await window.kit.lib('render/EditorRenderer.ts')).rendererReady;
			await (await window.kit.lib('effects/registry.ts')).loadEffects();
		});
		await use(page);
		expect(errors.filter((e) => !allowErrors.some((a) => a.test(e)))).toEqual([]);
	}
});
export { expect };
