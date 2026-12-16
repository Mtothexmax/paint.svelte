// Layer: services. Decodes a flat image file: whatever the browser knows,
// plus TIFF and TGA (core/formats, loaded on first use).

import type { RawImage } from '../core/formats/tga';
import { decodeClipboardImageBlob } from './clipboardService';

/** `accept` for file inputs: the browser's `image/*` misses these. */
export const EXTRA_IMAGE_TYPES = '.svg,.tif,.tiff,.tga';

const toBitmap = (image: RawImage) => createImageBitmap(new ImageData(image.pixels, image.width, image.height));

export async function decodeImageFile(file: File): Promise<ImageBitmap> {
	// TGA has no signature, so only the name tells.
	if (/\.tga$/i.test(file.name)) {
		const { decodeTga } = await import('../core/formats/tga');
		return toBitmap(decodeTga(new Uint8Array(await file.arrayBuffer())));
	}
	if (file.type === 'image/tiff' || /\.tiff?$/i.test(file.name)) {
		const { decodeTiff } = await import('../core/formats/tiff');
		return toBitmap(await decodeTiff(await file.arrayBuffer()));
	}
	return decodeClipboardImageBlob(file);
}
