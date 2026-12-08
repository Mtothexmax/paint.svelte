// Layer: render. While Move Selected Pixels floats, the layer's surface is
// the "erased" layer (the hole where the pixels were lifted) — thumbnails
// would show the layer without the floating pixels (empty after Select All).
// The move engine registers a source that composes the layer as it will look
// after the drop; the thumbnail renderers use it for that one layer.

export interface FloatLayerPreview {
	docId: string;
	layerId: string;
	/** Temporary doc-sized surface — the caller disposes it. */
	surfaceId: string;
}

let source: (() => FloatLayerPreview | null) | null = null;

export function setFloatPreviewSource(fn: (() => FloatLayerPreview | null) | null): void {
	source = fn;
}

/** The composed floating layer of `docId`, or null when nothing floats there. */
export function floatLayerPreview(docId: string): FloatLayerPreview | null {
	const p = source?.() ?? null;
	return p && p.docId === docId ? p : null;
}
