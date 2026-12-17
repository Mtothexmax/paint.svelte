import { describe, expect, it } from 'vitest';
import { hsvToRgb, parseColorText, rgbaToHex, rgbToHsv } from '../../src/lib/core/color';
import { pointInPolygon, rectFromCorners } from '../../src/lib/core/geometry';
import { MAX_DIMENSION, validateSize } from '../../src/lib/core/limits';
import { ImageDocument } from '../../src/lib/core/document/ImageDocument';
import { DocumentRegistry } from '../../src/lib/core/document/DocumentRegistry';
import { createRasterLayer } from '../../src/lib/core/layers/Layer';

const newDoc = (name = 'Test') => new ImageDocument({ name, width: 10, height: 10, surfaceId: `s-${name}` });

describe('colours', () => {
	it('survive RGB → HSV → RGB', () => {
		for (const [r, g, b] of [[0, 0, 0], [255, 255, 255], [12, 200, 99], [255, 0, 128], [1, 2, 3]]) {
			const { h, s, v } = rgbToHsv(r, g, b);
			const back = hsvToRgb(h, s, v);
			expect([back.r, back.g, back.b].map(Math.round)).toEqual([r, g, b]);
		}
	});
	it('are read from text', () => {
		const c = parseColorText('#ff8000');
		expect(c).not.toBeNull();
		expect(rgbaToHex({ r: 255, g: 128, b: 0, a: 255 }).toLowerCase()).toContain('ff8000');
		expect(parseColorText('not a colour')).toBeNull();
	});
});

describe('geometry', () => {
	it('makes a rectangle from any two corners', () => {
		expect(rectFromCorners({ x: 8, y: 2 }, { x: 3, y: 9 })).toEqual({ x: 3, y: 2, width: 5, height: 7 });
	});
	it('finds points in a polygon', () => {
		const tri = [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 0, y: 10 }];
		expect(pointInPolygon({ x: 2, y: 2 }, tri)).toBe(true);
		expect(pointInPolygon({ x: 9, y: 9 }, tri)).toBe(false);
	});
	it('limits image sizes', () => {
		expect(validateSize(800, 600).ok).toBe(true);
		expect(validateSize(0, 600).ok).toBe(false);
		expect(validateSize(1.5, 600).ok).toBe(false);
		expect(validateSize(MAX_DIMENSION + 1, 1).ok).toBe(false);
		expect(validateSize(16000, 16000).ok).toBe(false);
		expect(validateSize(5000, 100, 4096).ok).toBe(false);
	});
});

describe('documents', () => {
	it('order their layers', () => {
		const doc = newDoc();
		const a = createRasterLayer('a', 'A');
		const b = createRasterLayer('b', 'B');
		doc.insertLayer(a, 1);
		doc.insertLayer(b, 2);
		doc.moveLayer(b.id, 0);
		expect(doc.layers.map((l) => l.name)).toEqual(['B', 'Background', 'A']);
		expect(doc.removeLayer(a.id)).toBe(2);
		expect(doc.removeLayer(a.id)).toBe(-1);
	});
	it('know whether they were changed', () => {
		const doc = newDoc();
		expect(doc.modified).toBe(false);
		doc.setDirty(true);
		expect(doc.modified).toBe(true);
		doc.markSaved();
		expect(doc.modified).toBe(false);
	});
	it('move on to another tab when one closes', () => {
		const reg = new DocumentRegistry();
		const [a, b] = [newDoc('a'), newDoc('b')];
		reg.open(a);
		reg.open(b);
		expect(reg.active).toBe(b);
		reg.close(b.id);
		expect(reg.active).toBe(a);
		reg.close(a.id);
		expect([reg.active, reg.count]).toEqual([null, 0]);
	});
});
