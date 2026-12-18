import { m } from '../../i18n';
import type { EffectDefinition, EffectSettings } from '../types';
import { makeGlFilter } from '../shaders';

const CELL_SIZE = 12;

// Voronoi "crystals": a jittered seed per grid cell, each pixel claims the
// colour of its nearest seed → jagged crystallised facets.
const CRYSTALIZE_FRAGMENT = `
	in vec2 vTextureCoord;
	uniform highp vec4 uInputSize;
	uniform sampler2D uTexture;
	out vec4 finalColor;

	uniform float uCellSize;

	// Dave Hoskins' hash without sine: even on large pictures too.
	vec2 hash22(vec2 p)
	{
		vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
		p3 += dot(p3, p3.yzx + 33.33);
		return fract((p3.xx + p3.yz) * p3.zy);
	}

	vec2 seed(vec2 cell)
	{
		return cell + hash22(cell);
	}

	void main()
	{
		vec2 px = vTextureCoord * uInputSize.xy;
		vec2 cell = floor(px / uCellSize);
		float bestD = 1e9;
		vec2 bestSeed = vec2(0.0);
		for (int x = -1; x <= 1; x++)
		{
			for (int y = -1; y <= 1; y++)
			{
				vec2 c = cell + vec2(float(x), float(y));
				vec2 s = seed(c);
				float d = length(px - s * uCellSize);
				if (d < bestD)
				{
					bestD = d;
					bestSeed = s;
				}
			}
		}
		// A seed beyond the edge takes its colour from the nearest pixel inside.
		vec2 at = clamp(bestSeed * uCellSize, vec2(0.5), uInputSize.xy - 0.5);
		vec2 uv = at * uInputSize.zw;
		finalColor = texture(uTexture, uv);
	}
`;

const definition: EffectDefinition = {
	label: m.crystalize(),
	icon: '💎',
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
			CRYSTALIZE_FRAGMENT,
			{ uCellSize: { value: settings.cellSize, type: 'f32' } }
		),
	isNoop: (settings: EffectSettings) => settings.cellSize <= 1
};

export default definition;