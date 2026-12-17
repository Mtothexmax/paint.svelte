import { m } from '../../i18n';
import { Texture, type Filter, type FilterSystem, type RenderSurface } from 'pixi.js';
import { createSurfaceTexture } from '../../render/surfaceTexture';
import { makeGlFilter, type GlUniform } from '../shaders';
import type { EffectDefinition } from '../types';

// Structure — local contrast / detail enhancement like Snapseed's Structure
// and Nik's Detail Extractor. The method (two detail bands, halo limiter, tone
// protection) is described in ../cpu/structure.ts, which Content-Aware Fill
// uses on its own pixels; this is the same on the graphics card.
//
// The blur there is three box blurs of radius r. Their exact combined kernel
// has a closed form (see `weight`), so one pass per direction is enough. Wide
// blurs average K × K pixels first and then take only every K-th sample.

const HEAD = `#version 300 es
precision highp float;
precision highp int;
in vec2 vTextureCoord;
out vec4 finalColor;
uniform vec4 uInputPixel;
uniform highp sampler2D uTexture;
`;

/** x = fine band, y = coarse band. */
const BANDS = `
uniform vec2 uRadius;
uniform vec2 uStep;
uniform vec2 uSize;
`;

const LUMA = `
float lumaAt(ivec2 p)
{
	vec4 c = texelFetch(uTexture, clamp(p, ivec2(0), ivec2(uSize) - 1), 0);
	return c.a > 0.0 ? dot(c.rgb / c.a, vec3(0.2126, 0.7152, 0.0722)) : 0.0;
}
`;

const AVERAGE = `${HEAD}${BANDS}${LUMA}
float average(ivec2 p, int k)
{
	int r = k / 2;
	float sum = 0.0;
	for (int y = -r; y <= r; y++)
		for (int x = -r; x <= r; x++) sum += lumaAt(p + ivec2(x, y));
	return sum / float(k * k);
}
void main()
{
	ivec2 p = ivec2(vTextureCoord * uInputPixel.xy);
	finalColor = vec4(average(p, int(uStep.x)), average(p, int(uStep.y)), 0.0, 1.0);
}
`;

const BLUR = `${HEAD}${BANDS}
uniform vec2 uDirection;
// How often three box blurs of radius r count the pixel d away.
float weight(float d, float r)
{
	float w = 2.0 * r + 1.0;
	if (d <= r) return (3.0 * w * w + 1.0) / 4.0 - d * d;
	float t = 3.0 * r + 1.0 - d;
	return t * (t + 1.0) / 2.0;
}
vec2 blur(ivec2 p, float r, int k)
{
	int n = int(3.0 * r) / k;
	ivec2 last = ivec2(uSize) - 1;
	vec2 sum = vec2(0.0);
	float total = 0.0;
	for (int i = -n; i <= n; i++)
	{
		float w = weight(float(abs(i) * k), r);
		sum += w * texelFetch(uTexture, clamp(p + ivec2(uDirection) * i * k, ivec2(0), last), 0).rg;
		total += w;
	}
	return sum / total;
}
void main()
{
	ivec2 p = ivec2(vTextureCoord * uInputPixel.xy);
	finalColor = vec4(blur(p, uRadius.x, int(uStep.x)).x, blur(p, uRadius.y, int(uStep.y)).y, 0.0, 1.0);
}
`;

const COMBINE = `${HEAD}
uniform highp sampler2D uBlurred;
uniform vec2 uGain;
uniform float uProtect;
const float KNEE = 0.06;
float limited(float x)
{
	return x / (1.0 + abs(x) / KNEE);
}
void main()
{
	ivec2 p = ivec2(vTextureCoord * uInputPixel.xy);
	vec4 c = texelFetch(uTexture, p, 0);
	if (c.a <= 0.0)
	{
		finalColor = vec4(0.0);
		return;
	}
	vec3 rgb = c.rgb / c.a;
	float l = dot(rgb, vec3(0.2126, 0.7152, 0.0722));
	vec2 blurred = texelFetch(uBlurred, p, 0).rg;
	float edge = (2.0 * l - 1.0) * (2.0 * l - 1.0);
	float tone = 1.0 - uProtect * edge * edge;
	float delta = (uGain.x * limited(l - blurred.x) + uGain.y * limited(blurred.x - blurred.y)) * tone;
	finalColor = vec4(clamp(rgb + delta, 0.0, 1.0) * c.a, c.a);
}
`;

const boxRadius = (radius: number) => Math.max(1, Math.round(radius / 1.7));
/** Odd, and small against the blur: 1 (every pixel) up to 9. */
const sampleStep = (r: number) => Math.min(9, 2 * Math.floor(r / 8) + 1);

/** One filter that renders its blur passes itself: the last pass needs the
 * picture AND the blurred brightness, in more than 8 bits. */
function structureFilter(amount: number, radius: number, protect: number): Filter {
	const fine = boxRadius(radius);
	const coarse = boxRadius(radius * 3);
	const vec2 = (x: number, y: number): GlUniform => ({ value: [x, y], type: 'vec2<f32>' });
	const bands = (w: number, h: number) => ({
		uRadius: vec2(fine, coarse),
		uStep: vec2(sampleStep(fine), sampleStep(coarse)),
		uSize: vec2(w, h)
	});

	const combine = makeGlFilter(
		COMBINE,
		{
			uGain: amount > 0 ? vec2(amount * 2.2, amount * 0.8) : vec2(amount * 0.9, amount * 0.6),
			uProtect: { value: protect, type: 'f32' }
		},
		0,
		{ uBlurred: Texture.EMPTY.source }
	);
	combine.apply = (system: FilterSystem, input: Texture, output: RenderSurface, clear: boolean) => {
		const { width, height } = input.frame;
		const a = createSurfaceTexture(width, height);
		const b = createSurfaceTexture(width, height);
		const passes = [
			makeGlFilter(AVERAGE, bands(width, height)),
			makeGlFilter(BLUR, { ...bands(width, height), uDirection: vec2(1, 0) }),
			makeGlFilter(BLUR, { ...bands(width, height), uDirection: vec2(0, 1) })
		];
		system.applyFilter(passes[0], input, a, true);
		system.applyFilter(passes[1], a, b, true);
		system.applyFilter(passes[2], b, a, true);
		combine.resources.uBlurred = a.source;
		system.applyFilter(combine, input, output, clear);
		combine.resources.uBlurred = Texture.EMPTY.source;
		for (const pass of passes) pass.destroy();
		a.destroy(true);
		b.destroy(true);
	};
	return combine;
}

const definition: EffectDefinition = {
	label: m.structure(),
	icon: '🏔️',
	params: [
		{ key: 'amount', label: m.structure(), min: -100, max: 100, step: 1, default: 40, centerTick: true },
		{ key: 'radius', label: m.detail_size_px(), min: 1, max: 60, step: 1, default: 6 },
		{ key: 'protect', label: m.protect_shadows_highlights(), min: 0, max: 100, step: 1, default: 50 }
	],
	filter: (s) => structureFilter(s.amount / 100, Math.max(1, s.radius), s.protect / 100),
	isNoop: (s) => s.amount === 0
};

export default definition;
