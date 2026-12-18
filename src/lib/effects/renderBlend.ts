// Layer: effects. Paint.NET's blend modes for the Render effects (Clouds,
// Flames): the rendered colour is laid over the layer with one of them. Not a
// folder of its own, so the effect catalog does not take it for an effect.

import { m } from '../i18n';
import type { EffectParam } from './types';

/** The select param; value = uBlend in RENDER_BLEND_GLSL. */
export function renderBlendParam(): EffectParam {
	return {
		key: 'blend',
		label: m.blend_mode(),
		kind: 'select',
		default: 0,
		options: [
			{ value: 0, label: m.normal() },
			{ value: 1, label: m.multiply() },
			{ value: 2, label: m.additive() },
			{ value: 3, label: m.color_burn() },
			{ value: 4, label: m.color_dodge() },
			{ value: 5, label: m.blend_reflect() },
			{ value: 6, label: m.glow() },
			{ value: 7, label: m.overlay() },
			{ value: 8, label: m.difference() },
			{ value: 9, label: m.negation() },
			{ value: 10, label: m.lighten() },
			{ value: 11, label: m.darken() },
			{ value: 12, label: m.screen() },
			{ value: 13, label: m.xor() }
		]
	};
}

/**
 * `renderBlend(base, top, topAlpha)`: `base` is the layer's PREMULTIPLIED
 * sample, `top` the rendered STRAIGHT colour; returns premultiplied. Where the
 * layer is see-through the rendered colour shows as it is, as in Paint.NET.
 * Needs `uniform float uBlend;`.
 */
export const RENDER_BLEND_GLSL = `
	vec3 blendMode(vec3 b, vec3 t)
	{
		int mode = int(uBlend + 0.5);
		if (mode == 1) return b * t;
		if (mode == 2) return min(b + t, 1.0);
		if (mode == 3) return mix(max(1.0 - (1.0 - b) / max(t, 1e-6), 0.0), vec3(0.0), step(t, vec3(0.0)));
		if (mode == 4) return mix(min(b / max(1.0 - t, 1e-6), 1.0), vec3(1.0), step(vec3(1.0), t));
		if (mode == 5) return mix(min(b * b / max(1.0 - t, 1e-6), 1.0), vec3(1.0), step(vec3(1.0), t));
		if (mode == 6) return mix(min(t * t / max(1.0 - b, 1e-6), 1.0), vec3(1.0), step(vec3(1.0), b));
		if (mode == 7) return mix(2.0 * b * t, 1.0 - 2.0 * (1.0 - b) * (1.0 - t), step(0.5, b));
		if (mode == 8) return abs(b - t);
		if (mode == 9) return 1.0 - abs(1.0 - b - t);
		if (mode == 10) return max(b, t);
		if (mode == 11) return min(b, t);
		if (mode == 12) return 1.0 - (1.0 - b) * (1.0 - t);
		if (mode == 13)
		{
			// Bit by bit: the shaders here have no integer vectors.
			vec3 x = floor(b * 255.0 + 0.5);
			vec3 y = floor(t * 255.0 + 0.5);
			vec3 r = vec3(0.0);
			float bit = 128.0;
			for (int i = 0; i < 8; i++)
			{
				vec3 xb = step(bit, x);
				vec3 yb = step(bit, y);
				r += abs(xb - yb) * bit;
				x -= xb * bit;
				y -= yb * bit;
				bit *= 0.5;
			}
			return r / 255.0;
		}
		return t;
	}

	vec4 renderBlend(vec4 base, vec3 top, float topAlpha)
	{
		float ab = base.a;
		vec3 b = ab > 0.0 ? clamp(base.rgb / ab, 0.0, 1.0) : vec3(0.0);
		// Paint.NET's weights: layer alone, rendered colour alone, both.
		float y = ab * (1.0 - topAlpha);
		float z = topAlpha * (1.0 - ab);
		float w = topAlpha * ab;
		float a = y + z + w;
		if (a <= 0.0) return vec4(0.0);
		vec3 c = (b * y + top * z + blendMode(b, top) * w) / a;
		return vec4(c * a, a);
	}
`;

/** Packed 0xRRGGBB → 0..1 rgb for a vec3 uniform. */
export function unpackColor(packed: number): [number, number, number] {
	const c = Math.max(0, Math.floor(packed)) & 0xffffff;
	return [((c >> 16) & 255) / 255, ((c >> 8) & 255) / 255, (c & 255) / 255];
}
