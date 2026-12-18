import { m } from '../../i18n';
import type { EffectDefinition, EffectSettings } from '../types';
import { makeGlFilter } from '../shaders';
import { runCpuParallel } from '../cpu/run';

const RADIUS = 6;
const STRENGTH = 40;

/** Up to this radius the whole window fits into one shader pass (exact). */
const GPU_RADIUS = 6;
/** Samples for larger windows (live layer effects only): an estimate. */
const SAMPLES = 128;

// Paint.NET's Reduce Noise (see cpu/reduceNoise.ts for the idea): each
// channel's rank within the round window is its locally equalised value, and
// the pixel moves slightly away from it, less on bright pixels. Only pixels
// inside the picture count.
const FRAGMENT = `
	in vec2 vTextureCoord;
	uniform highp vec4 uInputSize;
	uniform sampler2D uTexture;
	out vec4 finalColor;

	uniform float uRadius;
	uniform float uStrength;

	vec3 straight8(vec4 c)
	{
		return c.a > 0.0 ? floor(clamp(c.rgb / c.a, 0.0, 1.0) * 255.0 + 0.5) : vec3(0.0);
	}

	void main()
	{
		vec2 texel = uInputSize.zw;
		vec4 c = texture(uTexture, vTextureCoord);
		vec3 v = straight8(c);
		vec3 below = vec3(0.0);
		float n = 0.0;
		int r = int(uRadius + 0.5);

		if (r <= ${GPU_RADIUS})
		{
			int cutoff = ((2 * r + 1) * (2 * r + 1) + 2) / 4;
			for (int dy = -${GPU_RADIUS}; dy <= ${GPU_RADIUS}; dy++)
			{
				for (int dx = -${GPU_RADIUS}; dx <= ${GPU_RADIUS}; dx++)
				{
					if (dx * dx + dy * dy > cutoff) continue;
					vec2 uv = vTextureCoord + vec2(float(dx), float(dy)) * texel;
					if (uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) continue;
					below += step(straight8(texture(uTexture, uv)), v - 0.5);
					n += 1.0;
				}
			}
		}
		else
		{
			vec2 dir = vec2(1.0, 0.0);
			const mat2 turn = mat2(-0.7373688781, 0.6754902943, -0.6754902943, -0.7373688781);
			for (int i = 0; i < ${SAMPLES}; i++)
			{
				vec2 off = floor(dir * (uRadius + 0.5) * sqrt((float(i) + 0.5) / ${SAMPLES}.0) + 0.5);
				dir = turn * dir;
				vec2 uv = vTextureCoord + off * texel;
				if (uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) continue;
				below += step(straight8(texture(uTexture, uv)), v - 0.5);
				n += 1.0;
			}
		}

		vec3 equalised = floor(below * 255.0 / max(n, 1.0));
		float intensity = dot(v, vec3(0.299, 0.587, 0.114)) / 255.0;
		float lerp = -0.2 * uStrength * (1.0 - 0.75 * intensity);
		vec3 o = clamp(floor(v + lerp * (equalised - v) + 0.5), 0.0, 255.0) / 255.0;
		finalColor = vec4(o * c.a, c.a);
	}
`;

const definition: EffectDefinition = {
	label: m.reduce_noise(),
	icon: '🧹',
	// As in Paint.NET: Radius 1..200 (default 6), Strength 0..1 (default 0.4,
	// shown here in percent; the key stays 'amount' so saved settings carry over).
	params: [
		{
			key: 'radius',
			label: m.radius(),
			min: 1,
			max: 200,
			step: 1,
			default: RADIUS
		},
		{
			key: 'amount',
			label: m.strength(),
			min: 0,
			max: 100,
			step: 1,
			default: STRENGTH
		}
	],
	filter: (settings: EffectSettings) =>
		makeGlFilter(FRAGMENT, {
			uRadius: { value: Math.max(1, Math.round(settings.radius ?? RADIUS)), type: 'f32' },
			uStrength: { value: (settings.amount ?? STRENGTH) / 100, type: 'f32' }
		}),
	compute: (input, settings, signal) =>
		runCpuParallel(
			'reduceNoise',
			input,
			{ radius: settings.radius ?? RADIUS, strength: (settings.amount ?? STRENGTH) / 100 },
			signal,
			Math.round(settings.radius ?? RADIUS)
		),
	usesCompute: (settings: EffectSettings) => Math.round(settings.radius ?? RADIUS) > GPU_RADIUS,
	isNoop: (settings: EffectSettings) => settings.amount <= 0
};

export default definition;
