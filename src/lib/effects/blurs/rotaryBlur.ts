import { m } from '../../i18n';
import type { EffectDefinition, EffectSettings } from '../types';
import { makeGlFilter } from '../shaders';

const ANGLE = 10;

const ROTARY_FRAGMENT = `
	in vec2 vTextureCoord;
	uniform highp vec4 uInputSize;
	uniform sampler2D uTexture;
	out vec4 finalColor;

	uniform vec2 uCenter;
	uniform float uAngle;

	void main()
	{
		// In pixels, so circles stay round on a picture that is not square.
		vec2 p = (vTextureCoord - uCenter) * uInputSize.xy;
		float r = length(p);
		if (r < 1e-3)
		{
			finalColor = texture(uTexture, vTextureCoord);
			return;
		}
		float base = atan(p.y, p.x);

		// About one sample per pixel along the arc, so no separate copies show.
		int n = int(clamp(ceil(abs(uAngle) * r) + 1.0, 2.0, 1024.0));
		vec4 acc = vec4(0.0);
		for (int i = 0; i < 1024; i++)
		{
			if (i >= n) break;
			float t = float(i) / float(n - 1) - 0.5;
			float a = base + uAngle * t;
			acc += texture(uTexture, uCenter + vec2(cos(a), sin(a)) * r * uInputSize.zw);
		}
		finalColor = acc / float(n);
	}
`;

const definition: EffectDefinition = {
	label: m.rotary_blur(),
	icon: '🌀',
	params: [
		// The dial traverses a full circle, so the range is the symmetric one it
		// can actually reach. This is not a behaviour change: the shader
		// averages over the arc `[-angle/2, +angle/2]`, which is the same set of
		// samples for +a and -a.
		{
			key: 'angle',
			label: m.angle(),
			kind: 'angle',
			min: -180,
			max: 180,
			step: 1,
			default: ANGLE
		},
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
			ROTARY_FRAGMENT,
			{
				uCenter: { value: [settings.centerX / 100, settings.centerY / 100], type: 'vec2<f32>' },
				uAngle: { value: (settings.angle * Math.PI) / 180, type: 'f32' }
			},
			0
		),
	isNoop: (settings: EffectSettings) => settings.angle === 0
};

export default definition;