// Layer: services. Update Selection: grows (dilate) or shrinks (erode) the
// current selection by N pixels with round corners. The selection mask is
// read back once and two Euclidean distance maps are computed from it (to the
// nearest selected / unselected pixel), so every slider position is just a
// threshold — the dialog previews live. Cancel restores the selection as it
// was; Apply keeps the new one (selections are not undoable in this app).

import { documentRegistry } from '../core/document/registry';
import type { SelectionModel } from '../core/selection/SelectionModel';
import type { SurfaceId } from '../core/layers/Layer';
import { getEditorRenderer, hasEditorRenderer } from '../render/EditorRenderer';
import { extractStraightBytes } from '../render/readback';
import { boundsOfLoops } from '../render/selection';
import { recordSelection } from './selectionHistory';

export interface SelectionMorph {
	/** Shows the selection grown (`amount` > 0) or shrunk (< 0) by |amount| px. */
	preview(amount: number): Promise<void>;
	/** Keeps the current preview. */
	apply(): void;
	/** Restores the selection from before the dialog. */
	cancel(): void;
}

const INF = 1e20;

/**
 * 1-D squared Euclidean distance transform (Felzenszwalb & Huttenlocher) of
 * `f` (0 at feature cells, INF elsewhere), written to `d`.
 */
function edt1d(f: Float64Array, n: number, d: Float64Array, v: Int32Array, z: Float64Array): void {
	let k = 0;
	v[0] = 0;
	z[0] = -INF;
	z[1] = INF;
	for (let q = 1; q < n; q++) {
		let s = (f[q] + q * q - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
		while (s <= z[k]) {
			k--;
			s = (f[q] + q * q - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
		}
		k++;
		v[k] = q;
		z[k] = s;
		z[k + 1] = INF;
	}
	k = 0;
	for (let q = 0; q < n; q++) {
		while (z[k + 1] < q) k++;
		const dq = q - v[k];
		d[q] = dq * dq + f[v[k]];
	}
}

/** Squared distance of every cell of a w×h grid to the nearest cell where
 * `isFeature` is true. */
function edt2d(w: number, h: number, isFeature: (i: number) => boolean): Float32Array {
	const out = new Float32Array(w * h);
	const n = Math.max(w, h);
	const f = new Float64Array(n);
	const d = new Float64Array(n);
	const v = new Int32Array(n);
	const z = new Float64Array(n + 1);
	// columns
	for (let x = 0; x < w; x++) {
		for (let y = 0; y < h; y++) f[y] = isFeature(y * w + x) ? 0 : INF;
		edt1d(f, h, d, v, z);
		for (let y = 0; y < h; y++) out[y * w + x] = d[y];
	}
	// rows
	for (let y = 0; y < h; y++) {
		const row = y * w;
		for (let x = 0; x < w; x++) f[x] = out[row + x];
		edt1d(f, w, d, v, z);
		for (let x = 0; x < w; x++) out[row + x] = d[x];
	}
	return out;
}

/** Starts an Update Selection session on the active document, or null when
 * there is no selection. */
export function beginSelectionMorph(): SelectionMorph | null {
	const doc = documentRegistry.active;
	if (!doc || !hasEditorRenderer()) return null;
	const renderer = getEditorRenderer();
	const surfaces = renderer.surfaces;
	const sel = doc.selection;
	if (!sel.active || !sel.maskId || !surfaces.has(sel.maskId)) return null;

	const w = doc.width;
	const h = doc.height;
	const saved: SelectionModel = { ...sel, outlineLoops: sel.outlineLoops ? [...sel.outlineLoops] : null };
	const originalMask = sel.maskId;
	const { pixels } = extractStraightBytes(renderer, surfaces.getTexture(originalMask), w, h);
	const inside = new Uint8Array(w * h);
	for (let i = 0; i < w * h; i++) inside[i] = pixels[i * 4 + 3] > 127 ? 1 : 0;

	// Lazily: distance to the nearest selected pixel (grow) and, on a grid
	// padded by one unselected pixel so the canvas edge counts as outside, to
	// the nearest unselected one (shrink).
	let toInside: Float32Array | null = null;
	let toOutside: Float32Array | null = null;
	const pw = w + 2;
	const outsideDist = () =>
		(toOutside ??= edt2d(pw, h + 2, (i) => {
			const x = (i % pw) - 1;
			const y = Math.floor(i / pw) - 1;
			return x < 0 || y < 0 || x >= w || y >= h || !inside[y * w + x];
		}));
	const insideDist = () => (toInside ??= edt2d(w, h, (i) => inside[i] === 1));

	let previewMask: SurfaceId | null = null;
	let seq = 0;
	let finished = false;

	const restore = () => {
		Object.assign(sel, saved);
		renderer.refreshActiveSelection();
		documentRegistry.notifyChange(doc);
	};
	const dropPreview = () => {
		if (previewMask && previewMask !== originalMask && surfaces.has(previewMask)) surfaces.dispose(previewMask);
		previewMask = null;
	};

	return {
		async preview(amount: number) {
			if (finished) return;
			const r = Math.round(amount);
			const my = ++seq;
			if (r === 0) {
				dropPreview();
				restore();
				return;
			}
			const rgba = new Uint8ClampedArray(w * h * 4);
			const r2 = r * r;
			let any = false;
			if (r > 0) {
				const dist = insideDist();
				for (let i = 0; i < w * h; i++) {
					if (dist[i] <= r2) {
						rgba.fill(255, i * 4, i * 4 + 4);
						any = true;
					}
				}
			} else {
				const dist = outsideDist();
				for (let y = 0; y < h; y++) {
					const src = (y + 1) * pw + 1;
					for (let x = 0; x < w; x++) {
						if (dist[src + x] > r2) {
							rgba.fill(255, (y * w + x) * 4, (y * w + x) * 4 + 4);
							any = true;
						}
					}
				}
			}
			const bitmap = await createImageBitmap(new ImageData(rgba, w, h), { premultiplyAlpha: 'none' });
			if (my !== seq || finished) {
				bitmap.close();
				return;
			}
			const maskId = surfaces.createFromBitmap(bitmap);
			bitmap.close();
			dropPreview();
			previewMask = maskId;
			sel.maskId = maskId;
			sel.active = any;
			sel.kind = 'lasso';
			sel.rect = null;
			sel.points = null;
			sel.composite = true;
			sel.inverted = false;
			sel.outlineLoops = any ? renderer.computeMaskOutline(maskId, w, h) : [];
			sel.bounds = sel.outlineLoops.length ? boundsOfLoops(sel.outlineLoops) : null;
			renderer.refreshActiveSelection();
			documentRegistry.notifyChange(doc);
		},
		apply() {
			if (finished) return;
			finished = true;
			if (!previewMask || sel.maskId !== previewMask) return;
			// One history step from the selection before the dialog to the
			// previewed one: go back to the original, then re-apply as a
			// recorded change.
			const result: SelectionModel = { ...sel };
			Object.assign(sel, saved);
			recordSelection('Update Selection', () => {
				Object.assign(sel, result);
				renderer.refreshActiveSelection();
				documentRegistry.notifyChange(doc);
				return true;
			});
			if (surfaces.has(originalMask) && originalMask !== sel.maskId) surfaces.dispose(originalMask);
		},
		cancel() {
			if (finished) return;
			finished = true;
			dropPreview();
			restore();
		}
	};
}
