// Layer: ai. Pinned models for AI upscaling (super-resolution). The SINGLE
// place that knows their URLs, sizes and checksums.
//
// realesrgan — Real-ESRGAN general v3 ×4 (SRVGGNetCompact, 1.2 M params;
//   Wang et al., ICCVW 2021), official xinntao weights exported 1:1 to ONNX by
//   vlad-grig/realesr-general-x4v3-onnx (BSD-3-Clause). Input `input`
//   [1,3,H,W] RGB 0..1, any H/W; output [1,3,4H,4W]. ~10× less compute than
//   Swin2SR — the phone-friendly choice. ×2 = ×4 result averaged 2×2.
// swin2sr — Swin2SR classical ×2 (Conde et al., 2022), ONNX export
//   Xenova/swin2SR-classical-sr-x2-64 (Apache-2.0). Input `pixel_values`
//   [1,3,H,W] RGB 0..1, H/W multiples of 8; output [1,3,2H,2W]. Heavy.
// Verified 2026-12-05: CORS open on the pinned resolve URLs, SHA-256 from the
// Hub's LFS metadata (and re-checked locally after download).

import { m } from '../../i18n';

export type UpscaleModelId = 'realesrgan' | 'swin2sr';

export interface UpscaleModel {
	id: UpscaleModelId;
	label: string;
	repo: string;
	revision: string;
	file: string;
	byteSize: number;
	sha256: string;
	license: string;
	credit: string;
	/** The network's own scale factor. */
	nativeScale: number;
	/** Output factors offered (each must divide nativeScale). */
	factors: number[];
	/** Tile core size in input pixels. */
	tile: number;
	/** Input sides must be multiples of this (window size). */
	multiple: number;
}

export const UPSCALE_MODELS: Record<UpscaleModelId, UpscaleModel> = {
	realesrgan: {
		id: 'realesrgan',
		label: m.real_esrgan_fast(),
		repo: 'vlad-grig/realesr-general-x4v3-onnx',
		revision: '0e95d93e454cf6b5de9bdf5a1c9e7ec340d38231',
		file: 'onnx/model.onnx',
		byteSize: 4866420,
		sha256: '7b10e80021ec3e0ff35017ae5022791879d93a799b2e201e1010a37510202266',
		license: 'BSD-3-Clause',
		credit: 'Real-ESRGAN general v3 (Wang et al., 2021)',
		nativeScale: 4,
		factors: [2, 4],
		tile: 256,
		multiple: 1
	},
	swin2sr: {
		id: 'swin2sr',
		label: m.swin2sr_slow(),
		repo: 'Xenova/swin2SR-classical-sr-x2-64',
		revision: '71e28a83cfb61f5dc95bafdeebf2815167914f2b',
		file: 'onnx/model.onnx',
		byteSize: 54428699,
		sha256: '6dde3fe2440543ccae7c40d175609f83c18aeaa3d8456745c4329ef97ae744bd',
		license: 'Apache-2.0',
		credit: 'Swin2SR classical ×2 (Conde et al., 2022)',
		nativeScale: 2,
		factors: [2],
		tile: 192,
		multiple: 8
	}
};

export const DEFAULT_UPSCALE_MODEL: UpscaleModelId = 'realesrgan';

/** Largest output side we allow (GPU texture limits, memory). */
export const MAX_OUTPUT_SIDE = 8192;
