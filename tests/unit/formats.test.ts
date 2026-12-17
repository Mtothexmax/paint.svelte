import { describe, expect, it } from 'vitest';
import { decodeTga, encodeTga } from '../../src/lib/core/formats/tga';
import { decodeTiff, encodeTiff, isTiffData } from '../../src/lib/core/formats/tiff';
import { decodePdn, encodePdn, isPdnData } from '../../src/lib/core/formats/pdn';

/** Colourful pixels with every kind of transparency. */
function picture(width: number, height: number, seed = 1): Uint8ClampedArray<ArrayBuffer> {
	const px = new Uint8ClampedArray(width * height * 4);
	let s = seed;
	for (let i = 0; i < px.length; i++) {
		s = (s * 1103515245 + 12345) & 0x7fffffff;
		px[i] = s >> 16;
	}
	return px;
}

describe('TGA', () => {
	it('gives back what was written', () => {
		const pixels = picture(37, 21);
		const out = decodeTga(encodeTga({ width: 37, height: 21, pixels }));
		expect([out.width, out.height]).toEqual([37, 21]);
		expect(Array.from(out.pixels)).toEqual(Array.from(pixels));
	});
});

describe('TIFF', () => {
	it('gives back what was written', async () => {
		const pixels = picture(64, 33);
		const file = await encodeTiff({ width: 64, height: 33, pixels });
		expect(isTiffData(file)).toBe(true);
		const out = await decodeTiff(file.buffer);
		expect([out.width, out.height]).toEqual([64, 33]);
		expect(Array.from(out.pixels)).toEqual(Array.from(pixels));
	});
});

describe('PDN', () => {
	const image = () => ({
		width: 50,
		height: 40,
		layers: [
			{ name: 'Background', visible: true, opacity: 255, blend: 0, pixels: picture(50, 40, 7) },
			{ name: 'Ümläut & <Tags>', visible: false, opacity: 120, blend: 1, pixels: picture(50, 40, 9) }
		]
	});

	it('keeps layers with their settings and pixels', async () => {
		const src = image();
		const buffer = await (await encodePdn(src as never)).arrayBuffer();
		expect(isPdnData(new Uint8Array(buffer))).toBe(true);
		const out = await decodePdn(buffer, () => true);
		expect(out?.layers.map((l) => [l.name, l.visible, l.opacity, l.blend])).toEqual(
			src.layers.map((l) => [l.name, l.visible, l.opacity, l.blend])
		);
		out!.layers.forEach((l, i) => expect(Array.from(l.pixels)).toEqual(Array.from(src.layers[i].pixels)));
	});

	it('refuses sizes the app cannot open', async () => {
		const buffer = await (await encodePdn(image() as never)).arrayBuffer();
		expect(await decodePdn(buffer, () => false)).toBeNull();
	});
});
