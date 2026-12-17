import { expect, test } from './app';

/* Each effect runs once with its default settings: shaders that do not
   compile or workers that fail show up as errors. */
test('every effect runs', async ({ app }) => {
	const result = await app.evaluate(async () => {
		const { lib, noise } = window.kit;
		const [{ getEffectCatalog }, apply, model, sel] = await Promise.all(
			['effects/registry.ts', 'effects/apply.ts', 'effects/types.ts', 'services/selectionService.ts'].map(lib)
		);
		const r = await (await lib('render/EditorRenderer.ts')).rendererReady;
		const doc = await noise(96, 64);
		const failed: string[] = [];
		const gl = r.app.renderer.gl as WebGL2RenderingContext;
		while (gl.getError());
		let ran = 0;
		for (const def of getEffectCatalog().effects) {
			const settings = { ...def.defaults };
			try {
				if (def.script || def.unlisted) continue;
				// This one fills the selection; all others work on the whole layer.
				if (def.id === 'contentAwareFill') sel.setRectSelection('rect', { x: 30, y: 20 }, { x: 50, y: 40 });
				if (def.isNoop?.(settings)) {
					// Nothing to do at its defaults: still build the shader.
					if (!def.compute && !def.prepare) apply.applyFilterSwap(r, def.id, () => def.filter(settings));
				} else if (model.needsPixels(def, settings)) {
					const { applyCpuEffect } = await lib('effects/cpu/layerIo.ts');
					if (!(await applyCpuEffect(r, def, settings))) failed.push(`${def.id}: gave no result`);
				} else apply.applyEffect(r, def, settings);
				ran++;
				const code = gl.getError();
				if (code) failed.push(`${def.id}: WebGL error ${code}`);
			} catch (err) {
				failed.push(`${def.id}: ${err}`);
			}
			while (doc.history.canUndo) doc.history.undo();
		}
		return { ran, failed };
	});
	expect(result.failed).toEqual([]);
	expect(result.ran).toBeGreaterThan(70);
});
