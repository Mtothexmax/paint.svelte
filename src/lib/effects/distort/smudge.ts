import { m } from '../../i18n';
import type { EffectDefinition, EffectSettings } from '../types';
import { makeGlFilter } from '../shaders';

const STRENGTH = 40;

// Radial smudge centred on a focal point: pixels are pushed away from
// (or pulled toward, with negative strength) the chosen spot.
const SMUDGE_FRAGMENT = `
	in vec2 vTextureCoord;
	uniform sampler2D uTexture;
	out vec4 finalColor;

	uniform vec2 uCenter;
	uniform float uStrength;
	// The picture's own shape (not the active document's: a live layer
	// effect may belong to another one).
	uniform highp vec4 uInputSize;
	#define uAspect (uInputSize.x / uInputSize.y)

	void main()
	{
		vec2 p = (vTextureCoord - uCenter) * vec2(uAspect, 1.0);
		float r = length(p);
		float f = 1.0 + uStrength * exp(-r * 2.0);
		vec2 s = uCenter + f * p / vec2(uAspect, 1.0);
		finalColor = texture(uTexture, s);
	}
`;

const definition: EffectDefinition = {
	label: m.smudge(),
	icon: '🖱',
	params: [
		{
			key: 'strength',
			label: m.strength(),
			min: -100,
			max: 100,
			step: 1,
			default: STRENGTH,
			centerTick: true
		},
		// Focal point as a pad (image-space position -> Y runs downward).
		{
			key: 'center',
			label: m.center(),
			kind: 'xy',
			minX: 0,
			maxX: 100,
			minY: 0,
			maxY: 100,
			step: 1,
			default: 50,
			defaultY: 50,
			yDown: true
		}
	],
	filter: (settings: EffectSettings) =>
		makeGlFilter(
			SMUDGE_FRAGMENT,
			{
				uCenter: { value: [settings.centerX / 100, settings.centerY / 100], type: 'vec2<f32>' },
				// Pulling in stops short of -1: beyond it the picture would fold
				// over and the middle show mirrored.
				uStrength: { value: settings.strength * (settings.strength < 0 ? 0.0095 : 0.02), type: 'f32' }
			},
			0
		),
	isNoop: (settings: EffectSettings) => settings.strength === 0
};

export default definition;