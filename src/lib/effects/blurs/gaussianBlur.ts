import { m } from '../../i18n';
import type { EffectDefinition, EffectSettings } from '../types';
import { makeGlFilter } from '../shaders';

const STRENGTH = 8;
/** Width (sigma, px) per step of strength: what Pixi's blur gave before. */
const SIGMA_PER_STRENGTH = 1.25;

const blurGradient =
	'linear-gradient(90deg, #2A7B9B 0%, #2A7B9B 3%, #57C785 3%, #57C785 6%, #2A7B9B 6%, #2A7B9B 10%, #57C785 10%, #57C785 15%, #2A7B9B 18%, #57C785 28%, #2A7B9B 45%, #57C785 70%, #2A7B9B 100%)';

// A true Gaussian, once across and once down. Neighbouring taps are read in
// pairs through one filtered sample placed between them by their weights, so
// half the reads suffice. Only pixels inside the picture count: its edges
// stay as solid as they were.
const FRAGMENT = `
	precision highp float;
	in vec2 vTextureCoord;
	uniform highp vec4 uInputSize;
	uniform sampler2D uTexture;
	out vec4 finalColor;

	uniform float uSigma;
	uniform vec2 uDir;

	float weight(float x)
	{
		return exp(-0.5 * x * x / (uSigma * uSigma));
	}

	void main()
	{
		vec2 step = uDir * uInputSize.zw;
		vec4 acc = texture(uTexture, vTextureCoord);
		float total = 1.0;
		float reach = ceil(3.0 * uSigma);
		for (int i = 0; i < 200; i++)
		{
			float k = 1.0 + 2.0 * float(i);
			if (k > reach) break;
			float w1 = weight(k);
			float w2 = k + 1.0 > reach ? 0.0 : weight(k + 1.0);
			float w = w1 + w2;
			float at = (k * w1 + (k + 1.0) * w2) / w;
			for (int side = 0; side < 2; side++)
			{
				vec2 uv = vTextureCoord + step * (side == 0 ? at : -at);
				// Where the pair's nearer pixel lies outside, leave it out.
				vec2 near = vTextureCoord + step * (side == 0 ? k : -k);
				if (near.x < 0.0 || near.y < 0.0 || near.x > 1.0 || near.y > 1.0) continue;
				vec2 far = vTextureCoord + step * (side == 0 ? k + 1.0 : -k - 1.0);
				bool farIn = far.x >= 0.0 && far.y >= 0.0 && far.x <= 1.0 && far.y <= 1.0;
				if (farIn)
				{
					acc += texture(uTexture, uv) * w;
					total += w;
				}
				else
				{
					acc += texture(uTexture, near) * w1;
					total += w1;
				}
			}
		}
		finalColor = acc / total;
	}
`;

const pass = (sigma: number, dir: [number, number]) =>
	makeGlFilter(FRAGMENT, {
		uSigma: { value: sigma, type: 'f32' },
		uDir: { value: dir, type: 'vec2<f32>' }
	});

const definition: EffectDefinition = {
	label: m.gaussian_blur(),
	icon: '💧',
	params: [
		{
			key: 'strength',
			label: m.blur_strength(),
			min: 0,
			max: 50,
			step: 1,
			default: STRENGTH,
			gradient: blurGradient
		}
	],
	filter: (settings: EffectSettings) => {
		const sigma = settings.strength * SIGMA_PER_STRENGTH;
		return [pass(sigma, [1, 0]), pass(sigma, [0, 1])];
	},
	isNoop: (settings: EffectSettings) => settings.strength <= 0
};

export default definition;
