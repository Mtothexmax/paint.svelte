import { m } from '../../i18n';
import type { EffectDefinition, EffectSettings } from '../types';
import { ADJUST_GLSL, makeGlFilter } from '../shaders';

// Paint.NET's Highlights / Shadows. Shadows bends the dark tones, highlights
// the bright ones, up (positive) or down (negative). Each is a curve that
// leaves black and white where they are and never lets a darker tone overtake
// a brighter one.
const HLSH_FRAGMENT = `
	in vec2 vTextureCoord;
	out vec4 finalColor;

	uniform sampler2D uTexture;
	uniform float uHighlights;
	uniform float uShadows;

${ADJUST_GLSL}

	// Shadows: strongest around a third of the way up. Lifting adds
	// 2x(1-x)², darkening takes x(1-x)²; both keep the curve rising.
	vec3 shadowCurve(vec3 x, float s)
	{
		vec3 bend = x * (1.0 - x) * (1.0 - x);
		return x + bend * (s > 0.0 ? 2.0 * s : s);
	}

	// Highlights: the mirror image, strongest two thirds of the way up.
	vec3 highlightCurve(vec3 x, float h)
	{
		return 1.0 - shadowCurve(1.0 - x, -h);
	}

	void main()
	{
		vec4 c = adjustSample(uTexture, vTextureCoord);
		if (c.a <= 0.0)
		{
			finalColor = vec4(0.0);
			return;
		}

		vec3 rgb = shadowCurve(c.rgb, uShadows);
		rgb = highlightCurve(rgb, uHighlights);

		finalColor = adjustOutput(rgb, c.a);
	}
`;

const definition: EffectDefinition = {
	label: m.highlights_shadows(),
	icon: '🌗',
	params: [
		{
			key: 'highlights',
			label: m.highlights(),
			min: -100,
			max: 100,
			step: 1,
			default: 0,
			centerTick: true,
			gradient: 'linear-gradient(90deg, #404040 0%, #808080 50%, #fff 100%)'
		},
		{
			key: 'shadows',
			label: m.shadows(),
			min: -100,
			max: 100,
			step: 1,
			default: 0,
			centerTick: true,
			gradient: 'linear-gradient(90deg, #000 0%, #606060 70%, #b0b0b0 100%)'
		}
	],
	filter: (settings: EffectSettings) =>
		makeGlFilter(HLSH_FRAGMENT, {
			uHighlights: { value: settings.highlights / 100, type: 'f32' },
			uShadows: { value: settings.shadows / 100, type: 'f32' }
		}),
	isNoop: (settings: EffectSettings) => settings.highlights === 0 && settings.shadows === 0
};

export default definition;
