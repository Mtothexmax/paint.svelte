// Layer: services. Paint.NET (.pdn) files: save a document with its layers
// (name, visibility, opacity, blend mode) and open one as a layered
// document. The format itself lives in core/formats/pdn.ts.
//
// Like PSD: live layer effects and text are written rendered into the layer
// pixels. Blend modes only one side knows become Normal.

import { m } from '../i18n';
import type { ImageDocument } from '../core/document/ImageDocument';
import type { EditorRenderer } from '../render/EditorRenderer';
import { extractStraightBytes } from '../render/readback';
import { layeredDocument } from './psdService';

/** Our blend-mode ids in the order of PDN_BLEND_OPS (null: we lack it). */
const BLEND_IDS = [
	'normal', 'multiply', 'add', 'color-burn', 'color-dodge', null, null,
	'overlay', 'difference', null, 'lighten', 'darken', 'screen', null
] as const;

export function isPdnFile(file: File): boolean {
	return /\.pdn$/i.test(file.name);
}

/** Blend modes of the document that Paint.NET does not have. */
export function blendModesLostInPdn(doc: ImageDocument): boolean {
	return doc.layers.some((l) => !(BLEND_IDS as readonly (string | null)[]).includes(l.blendMode));
}

export async function documentToPdnBlob(renderer: EditorRenderer, doc: ImageDocument): Promise<Blob> {
	const { encodePdn } = await import('../core/formats/pdn');
	const { width, height } = doc;
	const layers = doc.layers.map((layer) => {
		const tex = renderer.exportTextureFor(layer) ?? renderer.surfaces.getTexture(layer.surfaceId);
		return {
			name: layer.name,
			visible: layer.visible,
			opacity: Math.round(layer.opacity * 255),
			blend: Math.max(0, (BLEND_IDS as readonly (string | null)[]).indexOf(layer.blendMode)),
			pixels: new Uint8ClampedArray(extractStraightBytes(renderer, tex, width, height).pixels)
		};
	});
	return encodePdn({ width, height, layers });
}

/** Reads a PDN into a layered document (not yet opened); null when `check`
 * refuses its size. Throws when the file cannot be read. */
export async function pdnFileToDocument(
	renderer: EditorRenderer,
	file: File,
	check: (w: number, h: number) => boolean
): Promise<ImageDocument | null> {
	const { decodePdn } = await import('../core/formats/pdn');
	const image = await decodePdn(await file.arrayBuffer(), check);
	if (!image) return null;
	const { width, height } = image;
	return layeredDocument(
		renderer,
		file.name || 'Image.pdn',
		width,
		height,
		image.layers.map((l, i) => ({
			name: l.name || m.layer_2({ layers: i + 1 }),
			visible: l.visible,
			opacity: l.opacity / 255,
			blendMode: BLEND_IDS[l.blend] ?? 'normal',
			left: 0,
			top: 0,
			width,
			height,
			pixels: l.pixels
		}))
	);
}
