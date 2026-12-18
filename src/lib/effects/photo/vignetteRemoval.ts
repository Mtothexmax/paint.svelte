import { m } from '../../i18n';
import type { EffectDefinition, EffectSettings } from '../types';
import { makeGlFilter } from '../shaders';

/**
 * Vignette Removal: brightens the darkened corners a lens leaves on a photo.
 *
 * Model: lens vignetting is a smooth, radial loss of light that grows from
 * the optical centre towards the corners. We undo it with a radial gain
 *
 *     gain(r) = 1 + amount · ramp(r)^falloff
 *     ramp(r) = clamp((r − start) / (1 − start), 0, 1)
 *
 * where r is the distance from the centre, normalised so the farthest corner
 * of a centred image is r = 1 (a circle, like a real lens, not an ellipse).
 * The gain is applied in (approximately) linear light, so the corners get
 * brighter the way an exposure change would and colours do not shift.
 */
const VIGNETTE_REMOVAL_FRAGMENT = `
	in vec2 vTextureCoord;
	uniform sampler2D uTexture;
	out vec4 finalColor;

	uniform vec2 uCenter;
	// The picture's own shape (not the active document's: a live layer
	// effect may belong to another one).
	uniform highp vec4 uInputSize;
	#define uAspect (uInputSize.x / uInputSize.y)
	uniform float uAmount;
	uniform float uStart;
	uniform float uFalloff;

	void main()
	{
		vec4 c = texture(uTexture, vTextureCoord);
		if (c.a <= 0.0001)
		{
			finalColor = c;
			return;
		}

		// Circular distance in image-height units; corners of a centred
		// image are at r = 1.
		vec2 d = (vTextureCoord - uCenter) * vec2(uAspect, 1.0);
		float halfDiag = 0.5 * sqrt(uAspect * uAspect + 1.0);
		float r = length(d) / halfDiag;

		float ramp = clamp((r - uStart) / max(1.0 - uStart, 0.0001), 0.0, 1.0);
		float gain = 1.0 + uAmount * pow(ramp, uFalloff);

		// Premultiplied → straight → linear, apply gain, and back.
		vec3 straight = c.rgb / c.a;
		vec3 lin = pow(straight, vec3(2.2)) * gain;
		vec3 outRgb = pow(clamp(lin, 0.0, 1.0), vec3(1.0 / 2.2));
		finalColor = vec4(outRgb * c.a, c.a);
	}
`;

const definition: EffectDefinition = {
	label: m.vignette_removal(),
	icon: '🔆',
	params: [
		{
			key: 'amount',
			label: m.amount(),
			min: 0,
			max: 100,
			step: 1,
			default: 40
		},
		{
			key: 'start',
			label: m.start_radius(),
			min: 0,
			max: 90,
			step: 1,
			default: 25
		},
		{
			key: 'falloff',
			label: m.falloff(),
			min: 0.5,
			max: 4,
			step: 0.1,
			default: 2
		},
		// The optical centre is a POSITION in image space (yDown, like Bulge).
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
			VIGNETTE_REMOVAL_FRAGMENT,
			{
				uCenter: { value: [(settings.centerX ?? 50) / 100, (settings.centerY ?? 50) / 100], type: 'vec2<f32>' },
				// Amount 100 → up to 3× the light (≈ +1.6 EV) in the corners.
				uAmount: { value: ((settings.amount ?? 40) / 100) * 2, type: 'f32' },
				uStart: { value: (settings.start ?? 25) / 100, type: 'f32' },
				uFalloff: { value: settings.falloff ?? 2, type: 'f32' }
			},
			0
		),
	isNoop: (settings: EffectSettings) => (settings.amount ?? 40) <= 0
};

export default definition;
