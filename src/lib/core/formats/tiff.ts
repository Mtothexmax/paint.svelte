// Layer: core (framework-free). TIFF: reading goes through utif2 (loaded on
// first use; first page only), writing is one zlib-compressed RGBA strip
// with straight alpha.

import { m } from '../../i18n';
import { compress } from './compress';
import type { RawImage } from './tga';

export function isTiffData(b: Uint8Array): boolean {
	return (b[0] === 0x49 && b[1] === 0x49 && b[2] === 42 && b[3] === 0) || (b[0] === 0x4d && b[1] === 0x4d && b[2] === 0 && b[3] === 42);
}

export async function decodeTiff(buffer: ArrayBuffer): Promise<RawImage> {
	const mod = await import('utif2');
	const UTIF = (mod as unknown as { default?: typeof mod }).default ?? mod;
	const pages = UTIF.decode(buffer);
	// A page without a size is metadata only (camera raw, EXIF).
	const page = pages.find((d) => d.t256 && d.t257);
	if (!page) throw new Error(m.no_image_in_this_tiff());
	UTIF.decodeImage(buffer, page);
	const rgba = UTIF.toRGBA8(page);
	const { width, height } = page;
	if (!width || !height || rgba.length < width * height * 4) throw new Error(m.unsupported_tiff());
	const pixels = new Uint8ClampedArray(width * height * 4);
	pixels.set(rgba.subarray(0, pixels.length));
	// ExtraSamples 1: the colours are stored multiplied with alpha.
	if ((page.t338 as number[] | undefined)?.[0] === 1) {
		for (let i = 0; i < pixels.length; i += 4) {
			const a = pixels[i + 3];
			if (a === 0 || a === 255) continue;
			for (let c = 0; c < 3; c++) pixels[i + c] = (pixels[i + c] * 255) / a;
		}
	}
	return { width, height, pixels };
}

export async function encodeTiff({ width, height, pixels }: RawImage): Promise<Uint8Array<ArrayBuffer>> {
	const data = await compress(new Uint8Array(pixels.buffer, pixels.byteOffset, pixels.byteLength), 'deflate');
	const SHORT = 3;
	const LONG = 4;
	const RATIONAL = 5;
	const tags = 14;
	const extra = 8 + 2 + tags * 12 + 4; // values that do not fit into a tag
	const start = extra + 24;
	const out = new Uint8Array(start + data.length);
	const v = new DataView(out.buffer);
	v.setUint32(0, 0x002a4949, true); // "II", 42
	v.setUint32(4, 8, true);
	v.setUint16(8, tags, true);
	let o = 10;
	const tag = (id: number, type: number, count: number, value: number) => {
		v.setUint16(o, id, true);
		v.setUint16(o + 2, type, true);
		v.setUint32(o + 4, count, true);
		v.setUint32(o + 8, value, true);
		o += 12;
	};
	tag(256, LONG, 1, width);
	tag(257, LONG, 1, height);
	tag(258, SHORT, 4, extra); // bits per sample
	tag(259, SHORT, 1, 8); // zlib
	tag(262, SHORT, 1, 2); // RGB
	tag(273, LONG, 1, start);
	tag(277, SHORT, 1, 4);
	tag(278, LONG, 1, height);
	tag(279, LONG, 1, data.length);
	tag(282, RATIONAL, 1, extra + 8);
	tag(283, RATIONAL, 1, extra + 16);
	tag(284, SHORT, 1, 1);
	tag(296, SHORT, 1, 2); // inch
	tag(338, SHORT, 1, 2); // straight alpha
	for (let i = 0; i < 4; i++) v.setUint16(extra + i * 2, 8, true);
	for (const at of [extra + 8, extra + 16]) {
		v.setUint32(at, 96, true);
		v.setUint32(at + 4, 1, true);
	}
	out.set(data, start);
	return out;
}
