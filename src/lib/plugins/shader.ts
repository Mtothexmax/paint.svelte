// Layer: plugins. GPU path: turns a plugin's GLSL into a filter of the app's
// own Pixi pipeline — the same route the built-in effects take, so live
// preview, layer effects and undo work the same way.
//
// A pass defines `vec4 effect(vec2 p)`: `p` is the pixel position (centre of
// the first pixel = 0.5, 0.5; y grows downwards), the result is straight RGBA
// in 0..1. `pixel(p)` reads the input, `uSize` is the image size in pixels and
// every control is a uniform `u_<key>`.

import type { Filter } from 'pixi.js';
import { documentRegistry } from '../core/document/registry';
import { makeGlFilter, type GlUniform } from '../effects/shaders';
import type { EffectSettings } from '../effects/types';
import type { PluginControl, PluginEffect } from './types';

const uniformName = (key: string) => `u_${key.replace(/[^A-Za-z0-9]+/g, '_')}`;

function fragment(pass: string, controls: PluginControl[]): string {
	const uniforms = controls
		.filter((c) => c.type !== 'text')
		.map((c) => `uniform ${c.type === 'color' ? 'vec3' : 'float'} ${uniformName(c.key)};`)
		.join('\n');
	// With the version line Pixi compiles it as GLSL ES 3.00 (otherwise 1.00).
	// `#line 1`: compiler messages count in the plugin's own lines.
	return `#version 300 es
precision highp float;
in vec2 vTextureCoord;
out vec4 finalColor;
uniform vec4 uInputSize;
uniform sampler2D uTexture;
uniform vec2 uSize;
${uniforms}
vec4 pixel(vec2 p)
{
	vec4 c = texture(uTexture, clamp(p, vec2(0.5), uSize - 0.5) * uInputSize.zw);
	return c.a > 0.0 ? vec4(c.rgb / c.a, c.a) : vec4(0.0);
}
#line 1
${pass}
void main()
{
	vec4 c = clamp(effect(vTextureCoord * uInputSize.xy), 0.0, 1.0);
	finalColor = vec4(c.rgb * c.a, c.a);
}
`;
}

/** Compiles every pass; returns the compiler's message, or null when fine. */
export function shaderError(effect: PluginEffect): string | null {
	const canvas = document.createElement('canvas');
	canvas.width = canvas.height = 1;
	const gl = canvas.getContext('webgl2');
	if (!gl) return 'WebGL 2 is not available on this device.';
	try {
		for (const [i, pass] of effect.shader.entries()) {
			if (/#\s*version/.test(pass)) return '#version is added by the app; please remove it.';
			const shader = gl.createShader(gl.FRAGMENT_SHADER)!;
			gl.shaderSource(shader, fragment(pass, effect.controls));
			gl.compileShader(shader);
			if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
				const log = (gl.getShaderInfoLog(shader) ?? '').replace(/\0/g, '').trim();
				return `${effect.shader.length > 1 ? `pass ${i + 1}: ` : ''}${log || 'it does not compile.'}`;
			}
		}
		return null;
	} finally {
		gl.getExtension('WEBGL_lose_context')?.loseContext();
	}
}

/** New filters for the current settings, one per pass. */
export function shaderFilters(effect: PluginEffect, settings: EffectSettings): Filter[] {
	const doc = documentRegistry.active;
	return effect.shader.map((pass) => {
		const uniforms: Record<string, GlUniform> = {
			uSize: { value: [doc?.width ?? 1, doc?.height ?? 1], type: 'vec2<f32>' }
		};
		for (const c of effect.controls) {
			if (c.type === 'text') continue;
			const v = settings[c.key];
			uniforms[uniformName(c.key)] =
				c.type === 'color'
					? { value: [((v >> 16) & 255) / 255, ((v >> 8) & 255) / 255, (v & 255) / 255], type: 'vec3<f32>' }
					: { value: v, type: 'f32' };
		}
		return makeGlFilter(fragment(pass, effect.controls), uniforms);
	});
}
