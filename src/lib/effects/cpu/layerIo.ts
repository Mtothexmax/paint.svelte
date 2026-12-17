// Layer: effects/cpu. Moves pixels between the active layer (GPU surface) and
// CPU effects, and runs a CPU effect end to end (read → worker → apply).

import { m as msg } from '../../i18n';
import { documentRegistry } from '../../core/document/registry';
import type { EditorRenderer } from '../../render/EditorRenderer';
import { extractStraightBytes } from '../../render/readback';
import type { SurfaceId } from '../../core/layers/Layer';
import { showNotice } from '../../state/ui';
import { applyFilterSwap } from '../apply';
import { finishFloatingMove } from '../../state/moveTransform';
import type { CpuImage, EffectSettings, ResolvedEffect } from '../types';

/** The active layer's own pixels (no live layer effects) as straight RGBA8
 * at document size, or null without a document/layer. */
export function readActiveLayerPixels(renderer: EditorRenderer): CpuImage | null {
	// Floating pixels are not in the layer yet: place them first.
	finishFloatingMove();
	const doc = documentRegistry.active;
	const layer = doc?.activeLayer;
	if (!doc || !layer || !renderer.surfaces.has(layer.surfaceId)) return null;
	const { pixels, width, height } = extractStraightBytes(
		renderer,
		renderer.surfaces.getTexture(layer.surfaceId),
		doc.width,
		doc.height
	);
	const sel = doc.selection;
	if (!sel.active || !sel.maskId || !renderer.surfaces.has(sel.maskId)) return { pixels, width, height };
	// Selection coverage = the mask surface's alpha.
	const m = extractStraightBytes(renderer, renderer.surfaces.getTexture(sel.maskId), doc.width, doc.height).pixels;
	const mask = new Uint8Array(width * height);
	for (let i = 0; i < mask.length; i++) mask[i] = m[i * 4 + 3];
	return { pixels, width, height, mask };
}

/** Uploads straight RGBA8 pixels into a new surface (caller disposes it). */
export async function pixelsToSurface(
	renderer: EditorRenderer,
	pixels: Uint8ClampedArray,
	width: number,
	height: number
): Promise<SurfaceId> {
	const canvas = document.createElement('canvas');
	canvas.width = width;
	canvas.height = height;
	const ctx = canvas.getContext('2d')!;
	ctx.putImageData(new ImageData(new Uint8ClampedArray(pixels), width, height), 0, 0);
	const bitmap = await createImageBitmap(canvas);
	try {
		return renderer.surfaces.createFromBitmap(bitmap);
	} finally {
		bitmap.close();
	}
}

/** Applies already computed pixels to the active layer (one undo step,
 * scoped to the selection). */
export async function applyCpuResult(
	renderer: EditorRenderer,
	label: string,
	result: CpuImage
): Promise<boolean> {
	const doc = documentRegistry.active;
	if (!doc || doc.width !== result.width || doc.height !== result.height) return false;
	const id = await pixelsToSurface(renderer, result.pixels, result.width, result.height);
	try {
		return applyFilterSwap(renderer, label, () => [], renderer.surfaces.getTexture(id));
	} finally {
		renderer.surfaces.dispose(id);
	}
}

/** Runs a CPU effect (or one whose shader needs the pixels first) on the active layer and applies the result. */
export async function applyCpuEffect(
	renderer: EditorRenderer,
	def: ResolvedEffect,
	settings: EffectSettings
): Promise<boolean> {
	const input = readActiveLayerPixels(renderer);
	if (!input) return false;
	showNotice(msg.computing_more({ def: def.label }));
	const { signal } = new AbortController();
	try {
		if (def.prepare) {
			const prepared = await def.prepare(input, settings, signal);
			return applyFilterSwap(renderer, def.label, () => def.filter(settings, false, prepared));
		}
		if (!def.compute) return false;
		const pixels = await def.compute(input, settings, signal);
		return await applyCpuResult(renderer, def.label, { pixels, width: input.width, height: input.height });
	} catch (err) {
		showNotice(`${def.label} failed: ${err instanceof Error ? err.message : String(err)}`, 'error');
		return false;
	}
}
