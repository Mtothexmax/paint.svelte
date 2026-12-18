import { m } from '../../i18n';
import type { EffectDefinition, EffectSettings } from '../types';
import { makeGlFilter } from '../shaders';

const AMOUNT = 4;
const QUALITY = 2;
const EDGE_MIRROR = 2;

// Paint.NET's Polar Inversion: a point at distance r from the centre takes its
// colour from the same direction at distance r * lerp(1, R²/r², amount), with
// R = half the shorter side. At amount 1 that is the true inversion r -> R²/r
// (the circle of radius R stays, inside and outside swap); higher amounts
// wrap the picture around itself again and again. Quality q takes q×q
// samples per pixel; where a sample falls outside the picture, the edge
// behaviour decides what it reads.
const POLAR_FRAGMENT = `
	in vec2 vTextureCoord;
	uniform sampler2D uTexture;
	out vec4 finalColor;

	uniform highp vec4 uInputSize;
	uniform vec2 uCenter;
	uniform float uAmount;
	uniform float uQuality;
	uniform float uEdge;

	vec4 edgeSample(vec2 s)
	{
		vec2 size = uInputSize.xy;
		bool inside = all(greaterThanEqual(s, vec2(0.0))) && all(lessThanEqual(s, size - 1.0));
		if (!inside)
		{
			if (uEdge < 0.5)
			{
				s = clamp(s, vec2(0.0), size - 1.0);
			}
			else if (uEdge < 1.5)
			{
				s = mod(s, size);
			}
			else if (uEdge < 2.5)
			{
				vec2 t = mod(s, 2.0 * size);
				s = mix(t, 2.0 * size - 1.0 - t, step(size, t));
			}
			else
			{
				return vec4(0.0);
			}
		}
		return texture(uTexture, (s + 0.5) * uInputSize.zw);
	}

	void main()
	{
		vec2 size = uInputSize.xy;
		vec2 centre = uCenter * size;
		vec2 p = vTextureCoord * size - 0.5;
		float radius = 0.5 * min(size.x, size.y);
		float r2 = radius * radius;
		int q = int(uQuality + 0.5);
		vec4 sum = vec4(0.0);
		float count = 0.0;
		for (int j = 0; j < 5; j++)
		{
			if (j >= q) break;
			for (int i = 0; i < 5; i++)
			{
				if (i >= q) break;
				vec2 rel = p - centre + (vec2(float(i), float(j)) + 0.5) / float(q) - 0.5;
				float d2 = dot(rel, rel);
				if (d2 < 1e-6) continue;
				vec2 td = rel * mix(1.0, r2 / d2, uAmount);
				sum += edgeSample(centre + td);
				count += 1.0;
			}
		}
		finalColor = count > 0.0 ? sum / count : texture(uTexture, vTextureCoord);
	}
`;

const definition: EffectDefinition = {
	label: m.polar_inversion(),
	icon: '🌐',
	params: [
		{
			key: 'amount',
			label: m.amount(),
			min: -4,
			max: 4,
			step: 0.1,
			default: AMOUNT
		},
		{
			key: 'quality',
			label: m.quality(),
			min: 1,
			max: 5,
			step: 1,
			default: QUALITY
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
		},
		{
			key: 'edge',
			label: m.edge_behavior(),
			kind: 'select',
			options: [
				{ value: 0, label: m.clamp() },
				{ value: 1, label: m.wrap() },
				{ value: 2, label: m.mirror() },
				{ value: 3, label: m.transparent() }
			],
			default: EDGE_MIRROR
		}
	],
	filter: (settings: EffectSettings) =>
		makeGlFilter(POLAR_FRAGMENT, {
			uCenter: {
				value: [(settings.centerX ?? 50) / 100, (settings.centerY ?? 50) / 100],
				type: 'vec2<f32>'
			},
			uAmount: { value: settings.amount ?? AMOUNT, type: 'f32' },
			uQuality: { value: settings.quality ?? QUALITY, type: 'f32' },
			uEdge: { value: settings.edge ?? EDGE_MIRROR, type: 'f32' }
		}),
	isNoop: (settings: EffectSettings) => (settings.amount ?? AMOUNT) === 0
};

export default definition;
