import { m } from '../../i18n';
import type { EffectDefinition, EffectSettings } from '../types';
import { makeGlFilter } from '../shaders';

const RADIUS = 10;

// Lens defocus: every pixel becomes the even average of a disc around it. The
// samples lie on a sunflower spiral, which covers a disc without gaps or
// visible rings. A big disc leaves space between them; that is filled by
// further passes, each with a disc just big enough for the gaps left over.
const FIRST_SAMPLES = 192;
const FILL_SAMPLES = 64;
/** Gaps up to this many pixels are already smoothed by the texture filter. */
const NO_GAP = 1.5;

const fragment = (samples: number) => `
	precision highp float;
	in vec2 vTextureCoord;
	uniform highp vec4 uInputSize;
	uniform sampler2D uTexture;
	out vec4 finalColor;

	uniform float uRadius;

	void main()
	{
		vec4 acc = vec4(0.0);
		float count = 0.0;
		vec2 dir = vec2(1.0, 0.0);
		// Turns by the golden angle.
		const mat2 turn = mat2(-0.7373688781, 0.6754902943, -0.6754902943, -0.7373688781);
		for (int i = 0; i < ${samples}; i++)
		{
			float r = uRadius * sqrt((float(i) + 0.5) / ${samples}.0);
			vec2 uv = vTextureCoord + dir * r * uInputSize.zw;
			dir = turn * dir;
			// Nothing outside the picture counts, so its edges stay solid.
			if (uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) continue;
			acc += texture(uTexture, uv);
			count += 1.0;
		}
		finalColor = count > 0.0 ? acc / count : texture(uTexture, vTextureCoord);
	}
`;

const pass = (samples: number, radius: number) =>
	makeGlFilter(fragment(samples), { uRadius: { value: radius, type: 'f32' } });

/** Distance between neighbouring samples on a disc. */
const gap = (samples: number, radius: number) => radius * Math.sqrt(Math.PI / samples);

const definition: EffectDefinition = {
	label: m.unfocus(),
	icon: '🔮',
	params: [
		{
			key: 'radius',
			label: m.radius(),
			min: 0,
			max: 1000,
			step: 1,
			default: RADIUS
		}
	],
	filter: (settings: EffectSettings) => {
		// The setting has always been the width of the disc, not its radius.
		const radius = settings.radius / 2;
		const chain = [pass(FIRST_SAMPLES, radius)];
		for (let open = gap(FIRST_SAMPLES, radius); open > NO_GAP; open = gap(FILL_SAMPLES, open))
			chain.push(pass(FILL_SAMPLES, open));
		return chain;
	},
	isNoop: (settings: EffectSettings) => settings.radius <= 0
};

export default definition;
