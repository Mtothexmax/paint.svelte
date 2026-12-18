import { m } from '../../i18n';
import type { EffectDefinition, EffectSettings } from '../types';
import { ADJUST_GLSL, makeGlFilter } from '../shaders';

// Paint.NET Posterize: 2..64 levels per channel, red, green and blue linked
// or set apart. Paint.NET cuts 0..255 into n EQUAL bins (value v lands in bin
// ceil(v*n/255) - 1) and gives bin j the value floor(255*j / (n-1)): black and
// white stay, and the levels lie evenly between them. Straight colour; the
// shader keeps alpha.
const POSTERIZE_FRAGMENT = `
	in vec2 vTextureCoord;
	out vec4 finalColor;

	uniform sampler2D uTexture;
	uniform vec3 uLevels;

${ADJUST_GLSL}

	void main()
	{
		vec4 c = adjustSample(uTexture, vTextureCoord);
		if (c.a <= 0.0)
		{
			finalColor = vec4(0.0);
			return;
		}

		vec3 n = clamp(floor(uLevels + 0.5), 2.0, 64.0);
		vec3 v = floor(clamp(c.rgb, 0.0, 1.0) * 255.0 + 0.5);
		// Whole numbers throughout; the half steps keep float division from
		// landing just below one.
		vec3 bin = max(floor((v * n + 254.5) / 255.0) - 1.0, 0.0);
		vec3 o = floor((255.0 * bin + 0.5) / (n - 1.0));
		finalColor = adjustOutput(o / 255.0, c.a);
	}
`;

const LEVELS = 16;

/** Levels per channel for the settings: one value when linked. */
export function posterizeLevels(s: EffectSettings): [number, number, number] {
	const all = s.levels ?? LEVELS;
	if ((s.linked ?? 1) !== 0) return [all, all, all];
	return [s.levelsR ?? all, s.levelsG ?? all, s.levelsB ?? all];
}

const level = (key: string, label: string, linked: number) => ({
	key,
	label,
	min: 2,
	max: 64,
	step: 1,
	default: LEVELS,
	showWhen: { key: 'linked', values: [linked] }
});

const definition: EffectDefinition = {
	label: m.posterize(),
	icon: '🎚',
	params: [
		level('levels', m.colors_per_channel(), 1),
		level('levelsR', m.red_channel(), 0),
		level('levelsG', m.green_channel(), 0),
		level('levelsB', m.blue_channel(), 0),
		{ key: 'linked', label: m.linked(), kind: 'checkbox', default: 1 }
	],
	filter: (settings: EffectSettings) =>
		makeGlFilter(POSTERIZE_FRAGMENT, {
			uLevels: { value: posterizeLevels(settings), type: 'vec3<f32>' }
		}),
	// Paint.NET's top value, 64, still changes the picture.
	isNoop: () => false
};

export default definition;
