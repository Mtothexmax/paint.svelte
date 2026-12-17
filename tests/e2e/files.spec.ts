import { expect, test } from './app';

test('layered formats keep the document', async ({ app }) => {
	const out = await app.evaluate(async () => {
		const { lib, noise } = window.kit;
		const [layers, psd, pdn] = await Promise.all(['services/layersService.ts', 'services/psdService.ts', 'services/pdnService.ts'].map(lib));
		const r = await (await lib('render/EditorRenderer.ts')).rendererReady;
		const doc = await noise(123, 77);
		layers.duplicateLayer(doc.activeLayerId);
		layers.flipLayer('vertical');
		layers.setLayerBlendMode(doc.activeLayerId, 'multiply');
		layers.setLayerVisibility(doc.layers[0].id, false);
		const any = () => true;
		const { extractStraightBytes } = await lib('render/readback.ts');
		const about = (d: any) => d.layers.map((l: any) => [l.name, l.visible, l.opacity, l.blendMode]);
		const pixels = (l: any) => extractStraightBytes(r, r.surfaces.getTexture(l.surfaceId)).pixels as Uint8ClampedArray;
		const copies = {
			psd: await psd.psdFileToDocument(r, new File([await psd.documentToPsdBlob(r, doc)], 'a.psd'), any),
			pdn: await pdn.pdnFileToDocument(r, new File([await pdn.documentToPdnBlob(r, doc)], 'a.pdn'), any)
		};
		return Object.entries(copies).map(([format, copy]) => {
			let worst = 0;
			doc.layers.forEach((l: any, i: number) => {
				const [x, y] = [pixels(l), pixels(copy.layers[i])];
				for (let k = 0; k < x.length; k++) worst = Math.max(worst, Math.abs(x[k] - y[k]));
			});
			return { format, size: [copy.width, copy.height], same: JSON.stringify(about(copy)) === JSON.stringify(about(doc)), worst };
		});
	});
	for (const o of out) {
		expect([o.format, o.size, o.same]).toEqual([o.format, [123, 77], true]);
		// Opening multiplies colour by alpha in 8 bits: one level on translucent pixels.
		expect(o.worst).toBeLessThanOrEqual(1);
	}
});

test('saved pictures open with the same pixels', async ({ app }) => {
	const differences = await app.evaluate(async () => {
		const { lib, noise } = window.kit;
		const [exp, dec, files] = await Promise.all(['render/export.ts', 'services/imageDecode.ts', 'services/fileService.ts'].map(lib));
		const { documentRegistry } = await lib('core/document/registry.ts');
		const { extractStraightBytes } = await lib('render/readback.ts');
		const r = await (await lib('render/EditorRenderer.ts')).rendererReady;
		const doc = await noise(90, 61);
		void dec;
		const pixels = (d: any) => extractStraightBytes(r, r.surfaces.getTexture(d.layers[0].surfaceId)).pixels as Uint8ClampedArray;
		const want = pixels(doc);
		const result: Record<string, number> = {};
		for (const [format, limit] of [['png', 2], ['webp', 60]] as const) {
			const blob = await exp.encodeDocument(r, doc, format);
			await files.openFiles([new File([blob], `a.${format}`, { type: blob.type })]);
			const opened = documentRegistry.active;
			if (opened === doc || opened.width !== 90 || opened.height !== 61) throw new Error(`${format} did not open`);
			const got = pixels(opened);
			let sum = 0;
			for (let i = 0; i < want.length; i++) sum += Math.abs(want[i] - got[i]);
			const mean = sum / want.length;
			if (mean > limit) result[format] = mean;
		}
		return result;
	});
	expect(differences).toEqual({});
});
