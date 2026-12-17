import { m } from '../../i18n';
import { BufferImageSource, type Filter } from 'pixi.js';
import { claheCurves, type ClaheGrid } from '../cpu/clahe';
import { runCpuAlgorithm } from '../cpu/run';
import { makeGlFilter } from '../shaders';
import type { CpuImage, EffectDefinition, EffectSettings } from '../types';

// CLAHE — Contrast Limited Adaptive Histogram Equalization: local histogram
// equalisation per tile with a contrast cap, tiles blended bilinearly.
//
// The worker counts the tiles' histograms once per picture, grid and channel
// choice (`prepare`); the tone curves made from them are small, and a shader
// applies them. So only the number of tiles and the channels cost a new count.

const FRAGMENT = `#version 300 es
precision highp float;
precision highp int;
in vec2 vTextureCoord;
out vec4 finalColor;
uniform vec4 uInputPixel;
uniform highp sampler2D uTexture;
uniform highp sampler2D uCurves;
uniform vec2 uSize;
uniform vec2 uTiles;
uniform float uRgb;
uniform float uAmount;

float border(float i, float n, float size)
{
	return floor(i * size / n + 0.5);
}
float centre(float i, float n, float size)
{
	return (border(i, n, size) + border(i + 1.0, n, size) - 1.0) / 2.0;
}
// The two tiles whose centres lie around pixel p, and how far it is between.
vec3 neighbours(float p, float n, float size)
{
	if (p <= centre(0.0, n, size)) return vec3(0.0);
	if (p >= centre(n - 1.0, n, size)) return vec3(n - 1.0, n - 1.0, 0.0);
	float i = clamp(floor((p + 0.5) * n / size - 0.5), 0.0, n - 2.0);
	if (centre(i, n, size) > p) i -= 1.0;
	else if (centre(i + 1.0, n, size) < p) i += 1.0;
	float from = centre(i, n, size);
	return vec3(i, i + 1.0, (p - from) / (centre(i + 1.0, n, size) - from));
}

vec3 curve(float tileX, float tileY, vec3 v)
{
	int row = int(tileY * uTiles.x + tileX);
	ivec3 bin = ivec3(floor(clamp(v, 0.0, 1.0) * 255.0 + 0.5));
	if (uRgb < 0.5) return texelFetch(uCurves, ivec2(bin.r, row), 0).rrr;
	return vec3(
		texelFetch(uCurves, ivec2(bin.r, row), 0).r,
		texelFetch(uCurves, ivec2(bin.g, row), 0).g,
		texelFetch(uCurves, ivec2(bin.b, row), 0).b
	);
}
vec3 equalised(vec2 p, vec3 v)
{
	vec3 x = neighbours(p.x, uTiles.x, uSize.x);
	vec3 y = neighbours(p.y, uTiles.y, uSize.y);
	return mix(
		mix(curve(x.x, y.x, v), curve(x.y, y.x, v), x.z),
		mix(curve(x.x, y.y, v), curve(x.y, y.y, v), x.z),
		y.z
	);
}

// sRGB <-> CIE Lab, D65.
const vec3 WHITE = vec3(0.95047, 1.0, 1.08883);
vec3 toLinear(vec3 c)
{
	return mix(pow((c + 0.055) / 1.055, vec3(2.4)), c / 12.92, vec3(lessThanEqual(c, vec3(0.04045))));
}
vec3 fromLinear(vec3 c)
{
	return mix(1.055 * pow(max(c, 0.0), vec3(1.0 / 2.4)) - 0.055, 12.92 * c, vec3(lessThanEqual(c, vec3(0.0031308))));
}
vec3 toF(vec3 t)
{
	return mix((24389.0 / 27.0 * t + 16.0) / 116.0, pow(t, vec3(1.0 / 3.0)), vec3(greaterThan(t, vec3(216.0 / 24389.0))));
}
vec3 fromF(vec3 t)
{
	vec3 cube = t * t * t;
	return mix((116.0 * t - 16.0) / (24389.0 / 27.0), cube, vec3(greaterThan(cube, vec3(216.0 / 24389.0))));
}

void main()
{
	vec2 p = floor(vTextureCoord * uInputPixel.xy);
	vec4 c = texelFetch(uTexture, ivec2(p), 0);
	if (c.a <= 0.0)
	{
		finalColor = vec4(0.0);
		return;
	}
	vec3 rgb = c.rgb / c.a;
	if (uRgb > 0.5) rgb = mix(rgb, equalised(p, rgb), uAmount);
	else
	{
		vec3 l = toLinear(rgb);
		vec3 f = toF(vec3(
			dot(l, vec3(0.4124564, 0.3575761, 0.1804375)),
			dot(l, vec3(0.2126729, 0.7151522, 0.072175)),
			dot(l, vec3(0.0193339, 0.119192, 0.9503041))
		) / WHITE);
		float lightness = 1.16 * f.y - 0.16;
		float fy = (mix(lightness, equalised(p, vec3(lightness)).r, uAmount) + 0.16) / 1.16;
		vec3 xyz = WHITE * fromF(f + (fy - f.y));
		rgb = fromLinear(vec3(
			dot(xyz, vec3(3.2404542, -1.5371385, -0.4985314)),
			dot(xyz, vec3(-0.969266, 1.8760108, 0.041556)),
			dot(xyz, vec3(0.0556434, -0.2040259, 1.0572252))
		));
	}
	finalColor = vec4(clamp(rgb, 0.0, 1.0) * c.a, c.a);
}
`;

interface Counted extends ClaheGrid {
	width: number;
	height: number;
	histograms: Uint32Array;
}

/** The last count of a picture; gone with its pixels. */
const counted = new WeakMap<Uint8ClampedArray, Counted>();

async function count({ pixels, width, height }: CpuImage, s: EffectSettings, signal: AbortSignal): Promise<Counted> {
	const tiles = Math.max(1, Math.min(32, Math.round(s.tiles)));
	const grid: ClaheGrid = { tilesX: Math.min(tiles, width), tilesY: Math.min(tiles, height), mode: s.mode };
	const last = counted.get(pixels);
	if (last && last.tilesX === grid.tilesX && last.tilesY === grid.tilesY && last.mode === grid.mode) return last;
	const bytes = await runCpuAlgorithm('claheHistograms', { pixels, width, height }, { ...grid }, signal);
	const result = { ...grid, width, height, histograms: new Uint32Array(bytes.buffer) };
	counted.set(pixels, result);
	return result;
}

function claheFilter(data: Counted, s: EffectSettings): Filter {
	const curves = new BufferImageSource({
		resource: claheCurves(data.histograms, data, s.clipLimit),
		width: 256,
		height: data.tilesX * data.tilesY,
		format: 'rgba32float',
		alphaMode: 'no-premultiply-alpha',
		scaleMode: 'nearest',
		autoGenerateMipmaps: false
	});
	const filter = makeGlFilter(
		FRAGMENT,
		{
			uSize: { value: [data.width, data.height], type: 'vec2<f32>' },
			uTiles: { value: [data.tilesX, data.tilesY], type: 'vec2<f32>' },
			uRgb: { value: data.mode === 1 ? 1 : 0, type: 'f32' },
			uAmount: { value: Math.max(0, Math.min(100, s.amount)) / 100, type: 'f32' }
		},
		0,
		{ uCurves: curves }
	);
	const destroy = filter.destroy.bind(filter);
	filter.destroy = () => {
		destroy();
		curves.destroy();
	};
	return filter;
}

const definition: EffectDefinition = {
	label: m.clahe_equalization(),
	icon: '📊',
	params: [
		{ key: 'clipLimit', label: m.contrast_limit(), min: 1, max: 10, step: 0.1, default: 2 },
		{ key: 'tiles', label: m.tiles_per_side(), min: 1, max: 32, step: 1, default: 8 },
		{ key: 'amount', label: m.amount_2(), min: 0, max: 100, step: 1, default: 100 },
		{
			key: 'mode',
			label: m.channels(),
			kind: 'select',
			default: 0,
			options: [
				{ value: 0, label: m.luminance_keeps_colours() },
				{ value: 1, label: m.rgb_channels_separately() }
			]
		}
	],
	prepare: count,
	filter: (s, _live, data) => (data ? claheFilter(data as Counted, s) : []),
	isNoop: (s) => s.amount <= 0
};

export default definition;
