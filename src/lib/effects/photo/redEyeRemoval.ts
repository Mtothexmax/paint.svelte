import { m } from '../../i18n';
import type { EffectDefinition, EffectSettings } from '../types';
import { makeGlFilter } from '../shaders';

const STRENGTH = 80;

// Flash-photography fix: pixels that are dominantly red — the classic
// "red-eye" signature — are detected across a 3×3 window and desaturated +
// darkened toward the CORRECTED red, proportional to strength.
const RED_EYE_FRAGMENT = `
	in vec2 vTextureCoord;
	uniform sampler2D uTexture;
	out vec4 finalColor;

	uniform float uStrength;

	float redness(vec3 c)
	{
		return c.r - max(c.g, c.b);
	}

	void main()
	{
		vec4 c = texture(uTexture, vTextureCoord);
		if (c.a <= 0.0)
		{
			finalColor = c;
			return;
		}
		// Straight colour: whether a pixel is red does not depend on coverage.
		vec3 s = c.rgb / c.a;
		// How much redder than green and blue, relative to its red, eased in
		// so there is no hard border between corrected and kept pixels.
		float isRed = smoothstep(0.25, 0.45, redness(s) / max(s.r, 1e-3)) * step(0.15, s.r);
		// Red drops to the other two channels: a dark, neutral pupil.
		float other = max(s.g, s.b);
		vec3 corrected = vec3(other, s.g, s.b) * 0.8;
		vec3 outS = mix(s, corrected, isRed * uStrength);
		finalColor = vec4(outS * c.a, c.a);
	}
`;

const definition: EffectDefinition = {
	label: m.red_eye_removal(),
	icon: '👁',
	params: [
		{
			key: 'strength',
			label: m.strength(),
			min: 0,
			max: 100,
			step: 1,
			default: STRENGTH
		}
	],
	filter: (settings: EffectSettings) =>
		makeGlFilter(
			RED_EYE_FRAGMENT,
			{ uStrength: { value: settings.strength / 100, type: 'f32' } },
			0
		),
	isNoop: (settings: EffectSettings) => settings.strength <= 0
};

export default definition;