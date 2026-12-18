import { m } from '../../i18n';
import type { EffectDefinition, EffectSettings } from '../types';
import { NOISE_GLSL, makeGlFilter } from '../shaders';

const SCALE = 4;
const SEED = 123;

// Twisting vortices: two orthogonal fBm fields displace the sampling domain
// ("Perlin-warped fBm"), producing a deterministic turbulent overturn.
const TURBULENCE_FRAGMENT = `
	in vec2 vTextureCoord;
	uniform highp vec4 uInputSize;
	out vec4 finalColor;
${NOISE_GLSL}

	uniform float uScale;
	uniform float uSeed;

	void main()
	{
		// Square noise on any picture shape; each seed jumps somewhere else.
		vec2 uv = vTextureCoord * vec2(uInputSize.x / uInputSize.y, 1.0);
		vec2 jump = vec2(mod(uSeed * 37.13, 97.0), mod(uSeed * 53.71, 89.0));
		vec2 warp = uv * (uScale * 3.0) + jump;
		vec2 off = vec2(fbm(warp), fbm(warp + vec2(6.3, 4.1))) - 0.5;
		vec2 q = uv + off * (0.35 / uScale);
		float n = fbm(q * uScale + jump);
		vec3 col = vec3(0.45) + n * vec3(0.0, 0.15, 0.3);
		finalColor = vec4(col * (0.6 + 0.4 * n), 1.0);
	}
`;

const definition: EffectDefinition = {
	label: m.turbulence(),
	icon: '🌪',
	params: [
		{
			key: 'scale',
			label: m.scale_2(),
			min: 1,
			max: 40,
			step: 1,
			default: SCALE
		},
		{
			key: 'seed',
			label: m.seed(),
			min: 0,
			max: 1000,
			step: 1,
			default: SEED
		}
	],
	filter: (settings: EffectSettings) =>
		makeGlFilter(
			TURBULENCE_FRAGMENT,
			{
				uScale: { value: settings.scale, type: 'f32' },
				uSeed: { value: settings.seed, type: 'f32' }
			},
			0
		),
	isNoop: () => false
};

export default definition;