import type { EffectDefinition, EffectSettings } from '../types';
import { makeGlFilter } from '../shaders';

/**
 * Adaptive Black & White — local (not global) contrast / thresholding.
 *
 * A global threshold fails on photographed pages: one corner is darker than
 * the other, so a single cut-off turns half the page black. Here every pixel
 * is compared with the AVERAGE BRIGHTNESS OF ITS OWN NEIGHBOURHOOD instead:
 *
 *     d = lum − localMean · (1 − offset)
 *
 * Pixels darker than their surroundings (ink, edges) go black, everything
 * else white — regardless of how bright that part of the page is overall.
 * "Hardness" blends from a soft local-contrast boost (greys kept) to a pure
 * 1-bit black/white segmentation.
 *
 * Passes (channels are used as scratch space between them):
 *   1. prep:  R = luminance, G = luminance, A = alpha
 *   2. blur G horizontally (Gaussian-weighted, radius r)
 *   3. blur G vertically   → G = local mean
 *   4. map:   compare R with G, write grey/black/white with the original alpha
 */

const PREP_FRAGMENT = `
	in vec2 vTextureCoord;
	uniform sampler2D uTexture;
	uniform vec3 uLumWeights;
	out vec4 finalColor;

	void main()
	{
		vec4 c = texture(uTexture, vTextureCoord);
		vec3 rgb = c.a > 0.0001 ? c.rgb / c.a : vec3(1.0);
		float lum = dot(rgb, uLumWeights);
		finalColor = vec4(lum, lum, 0.0, c.a);
	}
`;

const BLUR_FRAGMENT = `
	in vec2 vTextureCoord;
	uniform sampler2D uTexture;
	uniform highp vec4 uInputSize;
	uniform highp vec4 uInputClamp;
	uniform vec2 uDir;
	uniform float uRadius;
	out vec4 finalColor;

	const int MAX_R = 96;

	void main()
	{
		vec4 center = texture(uTexture, vTextureCoord);
		float sigma = max(uRadius * 0.5, 0.5);
		float sum = 0.0;
		float wsum = 0.0;
		for (int i = -MAX_R; i <= MAX_R; i++)
		{
			float fi = float(i);
			if (abs(fi) > uRadius) continue;
			// Clamp to the layer so the border does not pull the mean down.
			vec2 uv = clamp(vTextureCoord + uDir * fi * uInputSize.zw, uInputClamp.xy, uInputClamp.zw);
			float w = exp(-(fi * fi) / (2.0 * sigma * sigma));
			sum += texture(uTexture, uv).g * w;
			wsum += w;
		}
		finalColor = vec4(center.r, sum / wsum, 0.0, center.a);
	}
`;

const MAP_FRAGMENT = `
	in vec2 vTextureCoord;
	uniform sampler2D uTexture;
	uniform float uOffset;
	uniform float uContrast;
	uniform float uHardness;
	uniform float uInvert;
	out vec4 finalColor;

	void main()
	{
		vec4 c = texture(uTexture, vTextureCoord);
		float lum = c.r;
		float mean = c.g;
		// Below the (slightly lowered) local mean = ink.
		float d = lum - mean * (1.0 - uOffset);
		float v = clamp(0.5 + d * uContrast, 0.0, 1.0);
		// Hardness 1 → 1-bit; lower values keep a soft transition.
		float edge = mix(0.5, 0.002, uHardness);
		v = smoothstep(0.5 - edge, 0.5 + edge, v);
		if (uInvert > 0.5) v = 1.0 - v;
		finalColor = vec4(vec3(v) * c.a, c.a);
	}
`;

const definition: EffectDefinition = {
	label: 'Adaptive Black & White',
	icon: '◐',
	params: [
		{
			key: 'radius',
			label: 'Neighbourhood Radius',
			min: 2,
			max: 96,
			step: 1,
			default: 20
		},
		{
			key: 'offset',
			label: 'Threshold Offset (%)',
			min: -30,
			max: 50,
			step: 1,
			default: 8
		},
		{
			key: 'contrast',
			label: 'Contrast',
			min: 1,
			max: 100,
			step: 1,
			default: 25
		},
		{
			key: 'hardness',
			label: 'Hardness (%)',
			min: 0,
			max: 100,
			step: 1,
			default: 100
		},
		{
			key: 'invert',
			label: 'Invert (white on black)',
			kind: 'checkbox',
			default: 0
		}
	],
	filter: (settings: EffectSettings) => {
		const radius = Math.max(1, Math.round(settings.radius ?? 20));
		return [
			// (Pixi cannot sync an EMPTY uniform group, so the Rec. 709 luma
			// weights travel as a uniform instead of a shader constant.)
			makeGlFilter(PREP_FRAGMENT, {
				uLumWeights: { value: [0.2126, 0.7152, 0.0722], type: 'vec3<f32>' }
			}),
			makeGlFilter(BLUR_FRAGMENT, {
				uDir: { value: [1, 0], type: 'vec2<f32>' },
				uRadius: { value: radius, type: 'f32' }
			}),
			makeGlFilter(BLUR_FRAGMENT, {
				uDir: { value: [0, 1], type: 'vec2<f32>' },
				uRadius: { value: radius, type: 'f32' }
			}),
			makeGlFilter(MAP_FRAGMENT, {
				uOffset: { value: (settings.offset ?? 8) / 100, type: 'f32' },
				uContrast: { value: (settings.contrast ?? 25) * 0.4, type: 'f32' },
				uHardness: { value: (settings.hardness ?? 100) / 100, type: 'f32' },
				uInvert: { value: settings.invert ? 1 : 0, type: 'f32' }
			})
		];
	},
	// Always changes the image, even at the default settings.
	isNoop: () => false
};

export default definition;
