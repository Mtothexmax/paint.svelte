import { m } from '../../i18n';
import type { EffectDefinition, EffectSettings } from '../types';
import { makeGlFilter } from '../shaders';

const ANGLE = 45; // = 90 + 45 = 135 in shader terms: light from the upper right

const WIDTH = 8;
const SAMPLES = 128;

// Object: Bevel — lights the rim of the object as if it were raised. The
// height is the layer's alpha blurred with a Gaussian of sigma = width / 2, so
// the slope is about `width` pixels wide; its gradient is taken in the same
// pass (the Gaussian's derivative: the mean of alpha(s) * (s - p) / sigma²
// over Gaussian-spread samples) and scaled so a hard edge has slope 1 for
// every width. Outside the picture counts as transparent, so a layer without
// holes gets a bevelled frame. Pixels away from any edge stay as they are.
const BEVEL_FRAGMENT = `
	in vec2 vTextureCoord;
	out vec4 finalColor;

	uniform sampler2D uTexture;
	uniform highp vec4 uInputSize;
	uniform float uDepth;
	uniform float uAngle;
	uniform float uSigma;

	void main()
	{
		vec4 c = texture(uTexture, vTextureCoord);
		if (c.a < 0.01)
		{
			finalColor = c;
			return;
		}

		// Gaussian-spread sunflower: radius sigma * sqrt(-2 ln(1 - u)).
		vec2 grad = vec2(0.0);
		vec2 dir = vec2(1.0, 0.0);
		const mat2 turn = mat2(-0.7373688781, 0.6754902943, -0.6754902943, -0.7373688781);
		for (int i = 0; i < ${SAMPLES}; i++)
		{
			float u = (float(i) + 0.5) / ${SAMPLES}.0;
			vec2 off = dir * uSigma * sqrt(-2.0 * log(1.0 - u));
			dir = turn * dir;
			vec2 uv = vTextureCoord + off * uInputSize.zw;
			// Relative to the pixel's own alpha: the samples' offsets do not
			// add up to exactly zero, and an even area must stay unlit.
			float sa = (uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) ? 0.0 : texture(uTexture, uv).a;
			grad += (sa - c.a) * off;
		}
		// sqrt(2 pi) * sigma: a hard edge gets slope 1.
		grad *= 2.5066283 / (uSigma * ${SAMPLES}.0);

		// Light direction in radians.
		float rad = radians(uAngle);
		float lighting = dot(grad, vec2(cos(rad), sin(rad))) * uDepth;

		if (lighting > 0.0)
			c.rgb = clamp(c.rgb + lighting * c.a, 0.0, c.a);
		else
			c.rgb = clamp(c.rgb + lighting * vec3(0.3, 0.3, 0.4) * c.a, 0.0, c.a);

		finalColor = c;
	}
`;

const definition: EffectDefinition = {
	label: m.bevel(),
	icon: '🔲',
	params: [
		{
			key: 'depth',
			label: m.depth(),
			min: 0,
			max: 100,
			step: 1,
			default: 20
		},
		{
			key: 'width',
			label: m.width(),
			min: 1,
			max: 100,
			step: 1,
			default: WIDTH
		},
		// Rotation dial (0 = up, clockwise) pointing at the LIGHT. The shader's
		// `(lx, ly) = (cos rad, sin rad)` is the direction the light TRAVELS
		// (the top edge is lit when ly > 0), so `(lx, ly) = -dialDir` and
		// t = 90 + D — the same convention as Emboss.
		//
		// Default 45 rather than 135: 90 + 45 = 135, the old shader angle, so
		// the default look is unchanged (light from the upper right).
		{
			key: 'angle',
			label: m.light_angle(),
			min: 0,
			max: 360,
			step: 1,
			default: ANGLE,
			kind: 'angle'
		}
	],
	filter: (settings: EffectSettings) =>
		makeGlFilter(BEVEL_FRAGMENT, {
			uDepth: { value: settings.depth / 100, type: 'f32' },
			uSigma: { value: Math.max(0.5, (settings.width ?? WIDTH) / 2), type: 'f32' },
			// `90 + angle`: dial (0 = up, clockwise) -> the shader's light-travel vector.
			uAngle: { value: 90 + settings.angle, type: 'f32' }
		}),
	isNoop: (settings: EffectSettings) => settings.depth <= 0
};

export default definition;
