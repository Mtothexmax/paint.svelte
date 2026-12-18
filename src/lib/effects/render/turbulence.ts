import { m } from '../../i18n';
import type { EffectDefinition, EffectSettings } from '../types';
import { makeGlFilter } from '../shaders';

const OCTAVES = 5;
const PERIOD = 200;
const ROUGHNESS = 50;
const SEED = 123;

// Like Paint.NET's Turbulence: a coloured kind of Clouds. Red, green and blue
// each get their own Perlin noise; every octave is half the size of the one
// before (Period = size of the largest, in pixels) and weighs Roughness as
// much. "Turbulence" adds up |noise| (dark, with bright ridges), "Fractal
// sum" adds up the noise itself (brighter, more colourful). The colours are
// fixed, as in Paint.NET. With "Blend with the layer" a fourth noise is the
// coverage and the layer shows through; otherwise the result replaces it.
const TURBULENCE_FRAGMENT = `
	in vec2 vTextureCoord;
	uniform highp vec4 uInputSize;
	uniform sampler2D uTexture;
	out vec4 finalColor;

	uniform float uOctaves;
	uniform float uPeriod;
	uniform float uRoughness;
	uniform float uSeed;
	uniform float uFractalSum;
	uniform float uBlendLayer;

	// Hash without sine (Dave Hoskins), one gradient angle per lattice point.
	float hash13(vec3 p3)
	{
		p3 = fract(p3 * 0.1031);
		p3 += dot(p3, p3.zyx + 31.32);
		return fract((p3.x + p3.y) * p3.z);
	}

	float gradientNoise(vec2 p, float seed)
	{
		vec2 i = floor(p);
		vec2 f = fract(p);
		vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
		float a00 = 6.2831853 * hash13(vec3(i, seed));
		float a10 = 6.2831853 * hash13(vec3(i + vec2(1.0, 0.0), seed));
		float a01 = 6.2831853 * hash13(vec3(i + vec2(0.0, 1.0), seed));
		float a11 = 6.2831853 * hash13(vec3(i + vec2(1.0, 1.0), seed));
		float n00 = dot(vec2(cos(a00), sin(a00)), f);
		float n10 = dot(vec2(cos(a10), sin(a10)), f - vec2(1.0, 0.0));
		float n01 = dot(vec2(cos(a01), sin(a01)), f - vec2(0.0, 1.0));
		float n11 = dot(vec2(cos(a11), sin(a11)), f - vec2(1.0, 1.0));
		// About -1..1.
		return 1.4 * mix(mix(n00, n10, u.x), mix(n01, n11, u.x), u.y);
	}

	float channel(vec2 px, float seed)
	{
		vec2 p = px / max(uPeriod, 1.0);
		float sum = 0.0;
		float weight = 0.0;
		float amp = 1.0;
		int octaves = int(uOctaves + 0.5);
		for (int o = 0; o < 12; o++)
		{
			if (o >= octaves) break;
			float n = gradientNoise(p + float(o) * 19.19, seed + float(o) * 7.0);
			sum += amp * (uFractalSum > 0.5 ? n : abs(n));
			weight += amp;
			p *= 2.0;
			amp *= uRoughness;
		}
		sum /= max(weight, 1e-6);
		return uFractalSum > 0.5 ? clamp(0.5 + 0.9 * sum, 0.0, 1.0) : clamp(1.8 * sum, 0.0, 1.0);
	}

	void main()
	{
		vec2 px = vTextureCoord * uInputSize.xy;
		float s = mod(uSeed, 1000.0) * 4.0;
		vec3 col = vec3(channel(px, s), channel(px, s + 1.0), channel(px, s + 2.0));
		if (uBlendLayer > 0.5)
		{
			float cover = channel(px, s + 3.0);
			finalColor = vec4(col * cover, cover) + texture(uTexture, vTextureCoord) * (1.0 - cover);
		}
		else
		{
			finalColor = vec4(col, 1.0);
		}
	}
`;

const definition: EffectDefinition = {
	label: m.turbulence(),
	icon: '🌪',
	params: [
		{ key: 'octaves', label: m.octaves(), min: 1, max: 10, step: 1, default: OCTAVES },
		{ key: 'period', label: m.period(), min: 2, max: 1000, step: 1, default: PERIOD },
		{ key: 'roughness', label: m.roughness(), min: 0, max: 100, step: 1, default: ROUGHNESS },
		{
			key: 'noise',
			label: m.noise(),
			kind: 'select',
			default: 0,
			options: [
				{ value: 0, label: m.turbulence() },
				{ value: 1, label: m.fractal_sum() }
			]
		},
		{ key: 'blendLayer', label: m.blend_with_the_layer(), kind: 'checkbox', default: 0 },
		{ key: 'seed', label: m.seed(), min: 0, max: 1000, step: 1, default: SEED }
	],
	filter: (settings: EffectSettings) =>
		makeGlFilter(TURBULENCE_FRAGMENT, {
			uOctaves: { value: settings.octaves ?? OCTAVES, type: 'f32' },
			uPeriod: { value: settings.period ?? PERIOD, type: 'f32' },
			uRoughness: { value: (settings.roughness ?? ROUGHNESS) / 100, type: 'f32' },
			uSeed: { value: settings.seed ?? SEED, type: 'f32' },
			uFractalSum: { value: settings.noise ?? 0, type: 'f32' },
			uBlendLayer: { value: settings.blendLayer ?? 0, type: 'f32' }
		}),
	isNoop: () => false
};

export default definition;
