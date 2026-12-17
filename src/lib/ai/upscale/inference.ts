// Layer: ai. Pure model math for super-resolution: source canvas in →
// canvas `outScale` times the size out. No renderer, no stores.
//
// Tiled: the image is processed in tiles of `tile`×`tile` input pixels with
// OVERLAP context on every side (padded to the model's size multiple by edge
// replication); only each tile's core is written to the output, so seams
// never show and memory stays bounded for any image size.
// When outScale < the network's native scale (Real-ESRGAN ×4 → ×2), each
// tile's native result is box-averaged by nativeScale/outScale before it is
// written — the full native-size image never exists in memory.
// Alpha is not modelled — it is scaled bilinearly and re-attached.

import { m } from '../../i18n';
import * as ort from 'onnxruntime-web';
import { BackgroundRemovalError } from '../background-removal/types';
import type { UpscaleModel } from './models';

const OVERLAP = 16;

/** Yields to the event loop. A MessageChannel hop instead of setTimeout:
 * background tabs throttle timers (down to once a minute), which would
 * stall a long tiled run while the user looks at another tab. */
function yieldToUi(): Promise<void> {
	return new Promise((resolve) => {
		const ch = new MessageChannel();
		ch.port1.onmessage = () => {
			ch.port1.close();
			resolve();
		};
		ch.port2.postMessage(null);
	});
}

export function tileCount(model: UpscaleModel, width: number, height: number): number {
	return Math.ceil(width / model.tile) * Math.ceil(height / model.tile);
}

export async function runUpscale(
	session: ort.InferenceSession,
	model: UpscaleModel,
	source: HTMLCanvasElement,
	outScale: number,
	onTile: (done: number, total: number) => void,
	isStale: () => boolean
): Promise<HTMLCanvasElement> {
	const W = source.width;
	const H = source.height;
	if (W < 1 || H < 1) throw new BackgroundRemovalError('empty-source', m.the_layer_has_no_pixels());
	const native = model.nativeScale;
	const down = native / outScale; // integer by construction (factors divide nativeScale)
	const inv = 1 / (down * down);
	const TILE = model.tile;
	const MULT = model.multiple;
	const src = source.getContext('2d', { willReadFrequently: true })!.getImageData(0, 0, W, H).data;
	const OW = W * outScale;
	const OH = H * outScale;

	// Alpha: bilinear upscale of the source; RGB is replaced below.
	const result = document.createElement('canvas');
	result.width = OW;
	result.height = OH;
	const rctx = result.getContext('2d', { willReadFrequently: true })!;
	rctx.imageSmoothingEnabled = true;
	rctx.imageSmoothingQuality = 'high';
	rctx.drawImage(source, 0, 0, OW, OH);
	const outImg = rctx.getImageData(0, 0, OW, OH);
	const out = outImg.data;

	const inputName = session.inputNames[0];
	const outputName = session.outputNames[0];
	const total = Math.ceil(W / TILE) * Math.ceil(H / TILE);
	let done = 0;
	for (let ty = 0; ty < H; ty += TILE) {
		for (let tx = 0; tx < W; tx += TILE) {
			if (isStale()) throw new BackgroundRemovalError('aborted', m.cancelled());
			const x0 = Math.max(0, tx - OVERLAP);
			const y0 = Math.max(0, ty - OVERLAP);
			const x1 = Math.min(W, tx + TILE + OVERLAP);
			const y1 = Math.min(H, ty + TILE + OVERLAP);
			const pw = Math.ceil((x1 - x0) / MULT) * MULT;
			const ph = Math.ceil((y1 - y0) / MULT) * MULT;
			const n = pw * ph;
			const chw = new Float32Array(3 * n);
			for (let y = 0; y < ph; y++) {
				const sy = Math.min(y1 - 1, y0 + y);
				for (let x = 0; x < pw; x++) {
					const sx = Math.min(x1 - 1, x0 + x);
					const s = (sy * W + sx) * 4;
					const d = y * pw + x;
					chw[d] = src[s] / 255;
					chw[n + d] = src[s + 1] / 255;
					chw[2 * n + d] = src[s + 2] / 255;
				}
			}
			let res: Float32Array;
			const npw = pw * native;
			const nph = ph * native;
			try {
				const r = await session.run({ [inputName]: new ort.Tensor('float32', chw, [1, 3, ph, pw]) });
				const t = r[outputName];
				if (!t || t.data.length !== 3 * npw * nph) throw new Error(`unexpected output shape (${String(t?.dims)})`);
				res = t.data as Float32Array;
			} catch (err) {
				if (err instanceof BackgroundRemovalError) throw err;
				throw new BackgroundRemovalError(
					'inference-failed',
					m.upscaling_failed({ message: err instanceof Error ? err.message : m.unknown_error() })
				);
			}
			// Write the tile core (averaging down×down native pixels per output pixel).
			const nn = npw * nph;
			const cx1 = Math.min(W, tx + TILE);
			const cy1 = Math.min(H, ty + TILE);
			for (let oy = ty * outScale; oy < cy1 * outScale; oy++) {
				const ny0 = oy * down - y0 * native;
				for (let ox = tx * outScale; ox < cx1 * outScale; ox++) {
					const nx0 = ox * down - x0 * native;
					let r = 0;
					let g = 0;
					let b = 0;
					for (let dy = 0; dy < down; dy++) {
						const row = (ny0 + dy) * npw + nx0;
						for (let dx = 0; dx < down; dx++) {
							const i = row + dx;
							r += res[i];
							g += res[nn + i];
							b += res[2 * nn + i];
						}
					}
					const o = (oy * OW + ox) * 4;
					out[o] = r * inv * 255;
					out[o + 1] = g * inv * 255;
					out[o + 2] = b * inv * 255;
				}
			}
			onTile(++done, total);
			await yieldToUi();
		}
	}
	rctx.putImageData(outImg, 0, 0);
	return result;
}
