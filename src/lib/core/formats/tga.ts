// Layer: core (framework-free). Truevision TGA: reads the usual variants
// (palette, grey, 15/16/24/32-bit colour, with or without RLE), writes
// uncompressed 32-bit BGRA, which every TGA reader understands.

import { m } from '../../i18n';

export interface RawImage {
	width: number;
	height: number;
	/** Straight (not premultiplied) RGBA. */
	pixels: Uint8ClampedArray<ArrayBuffer>;
}

const HEADER = 18;

export function decodeTga(b: Uint8Array): RawImage {
	if (b.length < HEADER) throw new Error(m.truncated_tga());
	const u16 = (o: number) => b[o] | (b[o + 1] << 8);
	const type = b[2];
	const rle = type >= 9;
	const kind = type & 7; // 1 palette, 2 colour, 3 grey
	const width = u16(12);
	const height = u16(14);
	const bits = b[16];
	const descriptor = b[17];
	const depthOk =
		kind === 1 ? bits === 8 && b[1] === 1 : kind === 2 ? [15, 16, 24, 32].includes(bits) : kind === 3 && (bits === 8 || bits === 16);
	if (![1, 2, 3, 9, 10, 11].includes(type) || !depthOk || !width || !height) throw new Error(m.unsupported_tga());

	const mapFirst = u16(3);
	const mapLength = u16(5);
	const mapBits = b[7];
	const mapStart = HEADER + b[0];
	const mapBytes = b[1] === 1 ? mapLength * ((mapBits + 7) >> 3) : 0;
	let p = mapStart + mapBytes;

	const pixels = new Uint8ClampedArray(width * height * 4);
	/** One stored colour at `o` into `pixels` at `d`. */
	const colour = (o: number, depth: number, d: number) => {
		if (depth === 15 || depth === 16) {
			const v = u16(o);
			pixels[d] = (((v >> 10) & 31) * 255) / 31;
			pixels[d + 1] = (((v >> 5) & 31) * 255) / 31;
			pixels[d + 2] = ((v & 31) * 255) / 31;
			pixels[d + 3] = 255;
		} else {
			pixels[d] = b[o + 2];
			pixels[d + 1] = b[o + 1];
			pixels[d + 2] = b[o];
			pixels[d + 3] = depth === 32 ? b[o + 3] : 255;
		}
	};
	const size = (bits + 7) >> 3;
	const total = width * height;
	const put = (i: number, o: number) => {
		// Rows are stored bottom-up unless bit 5 is set; bit 4: right to left.
		const sx = i % width;
		const sy = (i / width) | 0;
		const x = descriptor & 0x10 ? width - 1 - sx : sx;
		const y = descriptor & 0x20 ? sy : height - 1 - sy;
		const d = (y * width + x) * 4;
		if (kind === 3) {
			pixels[d] = pixels[d + 1] = pixels[d + 2] = b[o];
			pixels[d + 3] = size === 2 ? b[o + 1] : 255;
		} else if (kind === 1) {
			colour(mapStart + (b[o] - mapFirst) * ((mapBits + 7) >> 3), mapBits, d);
		} else {
			colour(o, bits, d);
		}
	};
	for (let i = 0; i < total; ) {
		if (p >= b.length) throw new Error(m.truncated_tga());
		let count = total;
		let repeat = false;
		if (rle) {
			const packet = b[p++];
			count = (packet & 127) + 1;
			repeat = packet > 127;
		}
		if (p + (repeat ? 1 : Math.min(count, total - i)) * size > b.length) throw new Error(m.truncated_tga());
		for (let n = 0; n < count && i < total; n++, i++) {
			put(i, p);
			if (!repeat) p += size;
		}
		if (repeat) p += size;
	}
	// Many writers leave the 4th byte at 0 without meaning "invisible".
	if (kind === 2 && bits === 32) {
		let visible = false;
		for (let i = 3; i < pixels.length && !visible; i += 4) visible = pixels[i] > 0;
		if (!visible) for (let i = 3; i < pixels.length; i += 4) pixels[i] = 255;
	}
	return { width, height, pixels };
}

export function encodeTga({ width, height, pixels }: RawImage): Uint8Array<ArrayBuffer> {
	if (width > 0xffff || height > 0xffff) throw new Error(m.too_large_for_tga());
	const out = new Uint8Array(HEADER + width * height * 4);
	out[2] = 2; // uncompressed colour
	out[12] = width & 255;
	out[13] = width >> 8;
	out[14] = height & 255;
	out[15] = height >> 8;
	out[16] = 32;
	out[17] = 8; // 8 alpha bits, bottom-up rows
	let o = HEADER;
	for (let y = height - 1; y >= 0; y--) {
		for (let i = y * width * 4, end = i + width * 4; i < end; i += 4, o += 4) {
			out[o] = pixels[i + 2];
			out[o + 1] = pixels[i + 1];
			out[o + 2] = pixels[i];
			out[o + 3] = pixels[i + 3];
		}
	}
	return out;
}
