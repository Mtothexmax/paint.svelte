// Layer: ai. Pinned model for document shadow removal (DocShadow, SD7K
// weights). The SINGLE place that knows this model's URL, size and checksum.
//
// Source: CXH-Research/DocShadow-SD7K (MIT, ICCV 2023); ONNX export by
// fabio-sim/DocShadow-ONNX-TensorRT v1.0.0 (MIT). Mirrored unmodified to
// Hugging Face because GitHub release downloads carry no CORS header, so a
// browser cannot fetch them. Verified 2026-12-04: browser fetch from the
// pinned resolve URL succeeds and the SHA-256 below matches the GitHub file.

import { m } from '../../i18n';

export type DocShadowQuality = 'fast' | 'high';

export interface DocShadowModel {
	repo: string;
	revision: string;
	file: string;
	byteSize: number;
	sha256: string;
	license: string;
}

export const DOC_SHADOW_MODEL: DocShadowModel = {
	repo: 'Mtothexmax/docshadow',
	revision: '402234ce6f0fae791eaa76cda48573629279e142',
	file: 'onnx/docshadow_sd7k.onnx',
	byteSize: 120041674,
	sha256: '8c09b9320a0fb3c53806cdf9cb8410b3706c77caed81f4ec1cb0bf2cbd14b049',
	license: 'MIT'
};

/**
 * The graph has dynamic height/width. The long image side is scaled to this
 * many pixels (aspect kept, both sides multiples of 32). Measured locally:
 * 1024 removes soft cast shadows almost completely, 512 leaves a grey residue
 * but is ~4× faster.
 */
export const QUALITY_LONG_SIDE: Record<DocShadowQuality, number> = {
	fast: 512,
	high: 1024
};

export const QUALITY_LABEL: Record<DocShadowQuality, string> = {
	fast: m.fast_512(),
	high: m.high_1024()
};

export const DEFAULT_DOC_SHADOW_QUALITY: DocShadowQuality = 'high';
