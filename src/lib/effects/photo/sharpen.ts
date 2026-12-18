import { m } from '../../i18n';
import type { EffectDefinition, EffectSettings } from '../types';
import { makeGlFilter } from '../shaders';

const AMOUNT = 50;

// Unsharp mask: amplifies the luminance difference between a pixel and its
// blurred neighbourhood via a classic 3×3 high-pass kernel.
const SHARPEN_FRAGMENT = `
	in vec2 vTextureCoord;
	uniform highp vec4 uInputSize;
	uniform sampler2D uTexture;
	out vec4 finalColor;

	uniform float uAmount;

	void main()
	{
		vec2 texel = uInputSize.zw;
		vec4 c = texture(uTexture, vTextureCoord);
		if (c.a <= 0.0)
		{
			finalColor = c;
			return;
		}

		// The colour is sharpened, the coverage kept: a half transparent pixel
		// beside an opaque one must not vanish. Neighbours count by their
		// coverage, so transparent ones add no black.
		vec4 acc = vec4(0.0);
		for (int y = -1; y <= 1; y++)
			for (int x = -1; x <= 1; x++)
				if (x != 0 || y != 0)
					acc += texture(uTexture, vTextureCoord + texel * vec2(float(x), float(y)));
		vec3 own = c.rgb / c.a;
		vec3 blurred = acc.a > 0.0 ? acc.rgb / acc.a : own;
		vec3 sharp = clamp(own + (own - blurred) * uAmount, 0.0, 1.0);
		finalColor = vec4(sharp * c.a, c.a);
	}
`;

const definition: EffectDefinition = {
	label: m.sharpen(),
	icon: '💠',
	params: [
		{
			key: 'amount',
			label: m.amount(),
			min: 0,
			max: 200,
			step: 1,
			default: AMOUNT
		}
	],
	filter: (settings: EffectSettings) =>
		makeGlFilter(
			SHARPEN_FRAGMENT,
			{ uAmount: { value: settings.amount * 0.02, type: 'f32' } }
		),
	isNoop: (settings: EffectSettings) => settings.amount <= 0
};

export default definition;