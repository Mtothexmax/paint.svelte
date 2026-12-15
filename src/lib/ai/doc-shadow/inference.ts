// Layer: ai. Pure model math for DocShadow: source canvas in → shadow-free
// canvas out, same size. No renderer, no stores.
//
// Sharpness: the network runs on a downscaled copy (long side 512/1024), so
// its raw output is soft. We therefore only take the LIGHTING CORRECTION from
// it — a per-channel gain map  gain = model_out / model_in  — smooth it, scale
// it up to full resolution and multiply the ORIGINAL pixels with it. Text and
// fine detail stay exactly as sharp as in the source; only the illumination
// changes. (Verified locally: raw upscaled output is visibly blurred, the
// gain-transfer result keeps the source's sharpness.)

import * as ort from 'onnxruntime-web';
import { BackgroundRemovalError } from '../background-removal/types';

function yieldToUi(): Promise<void> {
	return new Promise((resolve) => setTimeout(resolve, 0));
}

function makeCanvas(w: number, h: number): HTMLCanvasElement {
	const c = document.createElement('canvas');
	c.width = Math.max(1, Math.round(w));
	c.height = Math.max(1, Math.round(h));
	return c;
}

/** Model input size: long side = `longSide`, aspect kept, multiples of 32. */
export function modelDims(width: number, height: number, longSide: number): { w: number; h: number } {
	const scale = longSide / Math.max(width, height);
	const snap = (v: number) => Math.max(32, Math.round((v * scale) / 32) * 32);
	return { w: snap(width), h: snap(height) };
}

/** Smallest denominator when dividing out/in: keeps near-black text from
 * producing huge, noisy gains. */
const MIN_IN = 8 / 255;
/** Gain clamp: deep shadows need a lot, but never invent light from nothing. */
const MAX_GAIN = 6;
const MIN_GAIN = 0.25;

/**
 * Rejects a broken model result. Some phone GPUs (WebGPU on Android) run the
 * graph without an error but return NaN / Infinity or all zeros, which made a
 * black or empty layer. Throwing here sends the run to the CPU retry.
 */
function checkOutput(out: Float32Array): void {
	let bad = 0;
	let max = 0;
	for (let i = 0; i < out.length; i++) {
		const v = out[i];
		if (!Number.isFinite(v)) bad++;
		else if (v > max) max = v;
	}
	if (bad > out.length * 0.001) throw new Error(`the model returned ${bad} invalid values`);
	if (max < 1e-3) throw new Error('the model returned an empty image');
}

function isAllTransparent(px: Uint8ClampedArray): boolean {
	for (let i = 3; i < px.length; i += 4) if (px[i] !== 0) return false;
	return true;
}

/** In-place separable box blur (one pass each way) on a single-channel plane. */
function boxBlur(plane: Float32Array, w: number, h: number, r: number): void {
	const tmp = new Float32Array(plane.length);
	const win = 2 * r + 1;
	for (let y = 0; y < h; y++) {
		const row = y * w;
		let acc = 0;
		for (let x = -r; x <= r; x++) acc += plane[row + Math.min(w - 1, Math.max(0, x))];
		for (let x = 0; x < w; x++) {
			tmp[row + x] = acc / win;
			acc += plane[row + Math.min(w - 1, x + r + 1)] - plane[row + Math.max(0, x - r)];
		}
	}
	for (let x = 0; x < w; x++) {
		let acc = 0;
		for (let y = -r; y <= r; y++) acc += tmp[Math.min(h - 1, Math.max(0, y)) * w + x];
		for (let y = 0; y < h; y++) {
			plane[y * w + x] = acc / win;
			acc += tmp[Math.min(h - 1, y + r + 1) * w + x] - tmp[Math.max(0, y - r) * w + x];
		}
	}
}

/**
 * Runs DocShadow on `source` (straight-alpha RGBA canvas, any size) and returns
 * a same-size canvas: original pixels × smoothed per-channel gain, original
 * alpha. Throws BackgroundRemovalError on inference failures.
 */
export async function runDocShadow(
	session: ort.InferenceSession,
	source: HTMLCanvasElement,
	longSide: number,
	onPhase?: (phase: 'inferring' | 'compositing') => void,
	whitenPaper = false
): Promise<HTMLCanvasElement> {
	const width = source.width;
	const height = source.height;
	if (width < 1 || height < 1) throw new BackgroundRemovalError('empty-source', 'The source layer has no pixels.');
	const { w: mw, h: mh } = modelDims(width, height, longSide);

	// 1 — model input: downscaled copy over white (transparent areas read as paper).
	const sized = makeCanvas(mw, mh);
	const sctx = sized.getContext('2d', { willReadFrequently: true })!;
	sctx.fillStyle = '#ffffff';
	sctx.fillRect(0, 0, mw, mh);
	sctx.imageSmoothingEnabled = true;
	sctx.imageSmoothingQuality = 'high';
	sctx.drawImage(source, 0, 0, mw, mh);
	const px = sctx.getImageData(0, 0, mw, mh).data;
	const n = mw * mh;
	const chw = new Float32Array(3 * n);
	for (let i = 0; i < n; i++) {
		chw[i] = px[i * 4] / 255;
		chw[n + i] = px[i * 4 + 1] / 255;
		chw[2 * n + i] = px[i * 4 + 2] / 255;
	}
	await yieldToUi();

	// 2 — inference.
	onPhase?.('inferring');
	let out: Float32Array;
	try {
		const inputName = session.inputNames[0] ?? 'image';
		const res = await session.run({ [inputName]: new ort.Tensor('float32', chw, [1, 3, mh, mw]) });
		const t = res[session.outputNames[0] ?? 'result'];
		if (!t || t.data.length !== 3 * n) throw new Error(`unexpected output shape (${String(t?.dims)})`);
		out = t.data as Float32Array;
		checkOutput(out);
	} catch (err) {
		throw new BackgroundRemovalError(
			'inference-failed',
			`Shadow removal failed (${err instanceof Error ? err.message : 'unknown error'}).`
		);
	}
	await yieldToUi();

	// 3 — gain map at model resolution, smoothed so it only carries lighting.
	onPhase?.('compositing');
	const gains = [new Float32Array(n), new Float32Array(n), new Float32Array(n)];
	for (let ch = 0; ch < 3; ch++) {
		const g = gains[ch];
		for (let i = 0; i < n; i++) {
			const v = out[ch * n + i] / Math.max(chw[ch * n + i], MIN_IN);
			// A stray NaN / Infinity would turn the pixel black: keep it as is.
			g[i] = Number.isFinite(v) ? Math.min(MAX_GAIN, Math.max(MIN_GAIN, v)) : 1;
		}
		// Two box passes ≈ Gaussian; radius scales with model resolution.
		const r = Math.max(1, Math.round(Math.max(mw, mh) / 340));
		boxBlur(g, mw, mh, r);
		boxBlur(g, mw, mh, r);
	}

	// Optional "scanned" look: the model evens the lighting but keeps the
	// paper's own tone (light grey in most photos). Estimate the paper colour
	// per channel as the 85th percentile of the corrected model-res image
	// (paper is the majority of a page) and fold a constant gain into the map
	// so the paper lands on white. Capped so a dark page is not blown out.
	if (whitenPaper) {
		for (let ch = 0; ch < 3; ch++) {
			const g = gains[ch];
			const hist = new Uint32Array(256);
			for (let i = 0; i < n; i++) {
				const v = Math.min(255, Math.round(chw[ch * n + i] * g[i] * 255));
				hist[v]++;
			}
			let acc = 0;
			let paper = 255;
			for (let v = 0; v < 256; v++) {
				acc += hist[v];
				if (acc >= n * 0.85) {
					paper = Math.max(1, v);
					break;
				}
			}
			const k = Math.min(1.8, 250 / paper);
			if (k > 1) for (let i = 0; i < n; i++) g[i] *= k;
		}
	}
	await yieldToUi();

	// 4 — apply at full resolution (bilinear gain lookup) to the ORIGINAL pixels.
	const srcData = source.getContext('2d', { willReadFrequently: true })!.getImageData(0, 0, width, height);
	const sp = srcData.data;
	// Phone browsers that run out of canvas memory hand back all-zero pixels
	// instead of failing; the result would be a fully transparent layer.
	if (isAllTransparent(sp)) {
		throw new BackgroundRemovalError(
			'empty-source',
			`Could not read the layer's pixels (${width}×${height}) — the browser may be out of image memory. Try a smaller image or close other tabs.`
		);
	}
	const result = makeCanvas(width, height);
	const rctx = result.getContext('2d')!;
	const dst = rctx.createImageData(width, height);
	const dp = dst.data;
	const sx = mw / width;
	const sy = mh / height;
	const [g0, g1, g2] = gains;
	for (let y = 0; y < height; y++) {
		const fy = Math.min(mh - 1, Math.max(0, (y + 0.5) * sy - 0.5));
		const y0 = Math.floor(fy);
		const y1 = Math.min(mh - 1, y0 + 1);
		const ty = fy - y0;
		for (let x = 0; x < width; x++) {
			const fx = Math.min(mw - 1, Math.max(0, (x + 0.5) * sx - 0.5));
			const x0 = Math.floor(fx);
			const x1 = Math.min(mw - 1, x0 + 1);
			const tx = fx - x0;
			const a = y0 * mw + x0;
			const b = y0 * mw + x1;
			const c = y1 * mw + x0;
			const d = y1 * mw + x1;
			const w00 = (1 - tx) * (1 - ty);
			const w10 = tx * (1 - ty);
			const w01 = (1 - tx) * ty;
			const w11 = tx * ty;
			const o = (y * width + x) * 4;
			dp[o] = Math.min(255, sp[o] * (g0[a] * w00 + g0[b] * w10 + g0[c] * w01 + g0[d] * w11));
			dp[o + 1] = Math.min(255, sp[o + 1] * (g1[a] * w00 + g1[b] * w10 + g1[c] * w01 + g1[d] * w11));
			dp[o + 2] = Math.min(255, sp[o + 2] * (g2[a] * w00 + g2[b] * w10 + g2[c] * w01 + g2[d] * w11));
			dp[o + 3] = sp[o + 3];
		}
	}
	rctx.putImageData(dst, 0, 0);
	await yieldToUi();
	// Same silent failure on the result canvas: check a probe pixel row.
	const probe = rctx.getImageData(0, Math.floor(height / 2), width, 1).data;
	if (isAllTransparent(probe) && !isAllTransparent(sp.subarray(Math.floor(height / 2) * width * 4, (Math.floor(height / 2) + 1) * width * 4))) {
		throw new BackgroundRemovalError(
			'inference-failed',
			`Could not create the result image (${width}×${height}) — the browser may be out of image memory. Try a smaller image or close other tabs.`
		);
	}
	return result;
}
