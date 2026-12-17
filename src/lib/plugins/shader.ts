// Layer: plugins. Turns a plugin's GLSL into filters of the app's own Pixi
// pipeline — the same route the built-in effects take, so live preview, layer
// effects and undo work the same way.
//
// A pass defines `vec4 effect(vec2 p)`: `p` is the pixel position (centre of
// the first pixel = 0.5, 0.5; y grows downwards), the result is straight RGBA
// in 0..1. What else a pass can use is listed in PLUGINS.md.

import { m } from '../i18n';
import { BufferImageSource, type Filter } from 'pixi.js';
import { documentRegistry } from '../core/document/registry';
import { makeGlFilter, type GlUniform } from '../effects/shaders';
import type { EffectSettings } from '../effects/types';
import type { PluginDefinition, ShaderPass } from './definition';

/** A table of numbers a script hands to its shader: 4 per cell. */
export interface ShaderData {
	width: number;
	height: number;
	values: Float32Array;
}

const DATA = `
uniform highp sampler2D uData;
uniform vec2 uDataSize;
vec4 data(vec2 cell)
{
	return texelFetch(uData, ivec2(clamp(cell, vec2(0.0), uDataSize - 1.0)), 0);
}
`;

const NO_DATA: ShaderData = { width: 1, height: 1, values: new Float32Array(4) };
/** The table on the graphics card; only the newest one is kept there. */
let uploaded: { data: ShaderData; source: BufferImageSource } | null = null;

function dataSource(data: ShaderData): BufferImageSource {
	if (uploaded?.data === data) return uploaded.source;
	uploaded?.source.destroy();
	const source = new BufferImageSource({
		resource: data.values,
		width: data.width,
		height: data.height,
		format: 'rgba32float',
		alphaMode: 'no-premultiply-alpha',
		scaleMode: 'nearest',
		autoGenerateMipmaps: false
	});
	uploaded = { data, source };
	return source;
}

const HELPERS = `
vec4 pixel(vec2 p)
{
	vec4 c = texture(uTexture, clamp(p, vec2(0.5), uSize - 0.5) * uInputSize.zw);
	return c.a > 0.0 ? vec4(c.rgb / c.a, c.a) : vec4(0.0);
}
vec4 pixelOrClear(vec2 p)
{
	return any(lessThan(p, vec2(0.0))) || any(greaterThan(p, uSize)) ? vec4(0.0) : pixel(p);
}
vec4 over(vec4 top, vec4 bottom)
{
	float a = top.a + bottom.a * (1.0 - top.a);
	return a > 0.0 ? vec4((top.rgb * top.a + bottom.rgb * bottom.a * (1.0 - top.a)) / a, a) : vec4(0.0);
}
// Where the needle of an angle control points: 0 = up, 90 = right.
vec2 direction(float degrees)
{
	float a = radians(degrees);
	return vec2(sin(a), -cos(a));
}
float luma(vec3 c)
{
	return dot(c, vec3(0.299, 0.587, 0.114));
}
vec3 rgb2hsv(vec3 c)
{
	float hi = max(c.r, max(c.g, c.b));
	float d = hi - min(c.r, min(c.g, c.b));
	float h = 0.0;
	if (d > 0.0)
	{
		if (hi == c.r) h = mod((c.g - c.b) / d, 6.0);
		else if (hi == c.g) h = (c.b - c.r) / d + 2.0;
		else h = (c.r - c.g) / d + 4.0;
	}
	return vec3(h / 6.0, hi > 0.0 ? d / hi : 0.0, hi);
}
vec3 hsv2rgb(vec3 c)
{
	vec3 k = clamp(abs(mod(c.x * 6.0 + vec3(0.0, 4.0, 2.0), 6.0) - 3.0) - 1.0, 0.0, 1.0);
	return c.z * mix(vec3(1.0), k, c.y);
}
float random(vec2 p)
{
	uvec2 q = uvec2(ivec2(floor(p))) * uvec2(1597334677u, 3812015801u);
	uint n = (q.x ^ q.y) * 1597334677u;
	n = (n ^ (n >> 15)) * 2246822519u;
	return float((n ^ (n >> 13)) >> 8) / 16777215.0;
}
`;

function fragment(plugin: PluginDefinition, pass: ShaderPass): string {
	const uniforms = plugin.params.map((p) => `uniform ${p.kind === 'color' ? 'vec3' : 'float'} u_${p.key};`).join('\n');
	// With the version line Pixi compiles it as GLSL ES 3.00 (otherwise 1.00).
	// `#line`: compiler messages count in the lines of the plugin file.
	return `#version 300 es
precision highp float;
precision highp int;
in vec2 vTextureCoord;
out vec4 finalColor;
uniform vec4 uInputSize;
uniform sampler2D uTexture;
uniform vec2 uSize;
uniform vec4 uSelection;
${uniforms}
${HELPERS}${plugin.script === null ? '' : DATA}
#line ${pass.line}
${pass.code}
void main()
{
	vec4 c = clamp(effect(vTextureCoord * uInputSize.xy), 0.0, 1.0);
	finalColor = vec4(c.rgb * c.a, c.a);
}
`;
}

/** Compiles every pass; returns the compiler's message, or null when fine. */
export function shaderError(plugin: PluginDefinition): string | null {
	const canvas = document.createElement('canvas');
	canvas.width = canvas.height = 1;
	const gl = canvas.getContext('webgl2');
	if (!gl) return m.webgl_2_is_not_available_on_this_device();
	try {
		for (const pass of plugin.passes) {
			const shader = gl.createShader(gl.FRAGMENT_SHADER)!;
			gl.shaderSource(shader, fragment(plugin, pass));
			gl.compileShader(shader);
			if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS))
				return (gl.getShaderInfoLog(shader) ?? '').replace(/\0/g, '').trim() || m.it_does_not_compile();
		}
		return null;
	} finally {
		gl.getExtension('WEBGL_lose_context')?.loseContext();
	}
}

/** New filters for the current settings, one per pass. `live` (layer effect):
 * the whole image counts as selected, whatever is selected at the moment. */
export function shaderFilters(plugin: PluginDefinition, settings: EffectSettings, live = false, data: ShaderData | null = null): Filter[] {
	const doc = documentRegistry.active;
	const size: [number, number] = [doc?.width ?? 1, doc?.height ?? 1];
	const sel = !live && doc?.selection.active ? doc.selection.bounds : null;
	const table = plugin.script === null ? null : (data ?? NO_DATA);
	return plugin.passes.map((pass) => {
		const uniforms: Record<string, GlUniform> = {
			uSize: { value: size, type: 'vec2<f32>' },
			uSelection: { value: sel ? [sel.x, sel.y, sel.width, sel.height] : [0, 0, ...size], type: 'vec4<f32>' }
		};
		for (const p of plugin.params) {
			const v = settings[p.key];
			uniforms[`u_${p.key}`] =
				p.kind === 'color'
					? { value: [((v >> 16) & 255) / 255, ((v >> 8) & 255) / 255, (v & 255) / 255], type: 'vec3<f32>' }
					: { value: v, type: 'f32' };
		}
		if (!table) return makeGlFilter(fragment(plugin, pass), uniforms);
		uniforms.uDataSize = { value: [table.width, table.height], type: 'vec2<f32>' };
		return makeGlFilter(fragment(plugin, pass), uniforms, 0, { uData: dataSource(table) });
	});
}
