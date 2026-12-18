import { m } from '../../i18n';
import type { EffectDefinition, EffectSettings } from '../types';
import { makeGlFilter } from '../shaders';

const CELL_SIZE = 10;

// Block mosaic: every cell shows the average colour of its pixels, taken at
// up to 8×8 places spread evenly over the cell (cut off at the picture's edge).
const PIXELATE_FRAGMENT = `
	in vec2 vTextureCoord;
	uniform highp vec4 uInputSize;
	uniform sampler2D uTexture;
	out vec4 finalColor;

	uniform float uCellSize;

	void main()
	{
		vec2 texel = uInputSize.zw;
		vec2 px = vTextureCoord * uInputSize.xy;
		vec2 lo = floor(px / uCellSize) * uCellSize;
		vec2 size = min(lo + uCellSize, uInputSize.xy) - lo;
		vec2 n = min(size, vec2(8.0));
		vec4 acc = vec4(0.0);
		for (int i = 0; i < 8; i++)
		{
			for (int j = 0; j < 8; j++)
			{
				if (float(i) >= n.x || float(j) >= n.y) continue;
				acc += texture(uTexture, (lo + (vec2(float(i), float(j)) + 0.5) * size / n) * texel);
			}
		}
		finalColor = acc / (n.x * n.y);
	}
`;

const definition: EffectDefinition = {
	label: m.pixelate(),
	icon: '🔲',
	params: [
		{
			key: 'cellSize',
			label: m.cell_size(),
			min: 2,
			max: 60,
			step: 1,
			default: CELL_SIZE
		}
	],
	filter: (settings: EffectSettings) =>
		makeGlFilter(
			PIXELATE_FRAGMENT,
			{ uCellSize: { value: settings.cellSize, type: 'f32' } }
		),
	isNoop: (settings: EffectSettings) => settings.cellSize <= 1
};

export default definition;