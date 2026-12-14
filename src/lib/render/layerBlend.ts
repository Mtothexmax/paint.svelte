// Layer: render (pixi). Off-screen compositing for the "advanced" layer
// blend modes (difference, exclusion, overlay, darken, lighten,
// color-dodge, color-burn, hard-light, soft-light).
//
// Pixi v8 implements these as backdrop-sampling filters, and the WebGL
// backbuffer they sample only exists when rendering to the SCREEN —
// rendering the same sprite into a surface leaves the backdrop empty, so
// the layer silently composites as `normal` there (verified: difference
// over green read back as pure red). Merge-down, export, flatten and the
// clipboard all composite into surfaces, so they cannot use
// `sprite.blendMode` for these modes.
//
// This module blends through a dedicated filter whose backdrop is an
// explicit snapshot of the destination. The shader math is Pixi's own
// per-mode GLSL (MIT, from pixi.js advanced-blend-modes) over the same
// premultiplied inputs the live path sees, so off-screen results match the
// canvas exactly.

import { Filter, GlProgram, UniformGroup, defaultFilterVert, type Texture } from 'pixi.js';

/** Pixi blend-mode id → uMode index in the fragment shader below. */
const MODE_INDEX: Record<string, number> = {
	overlay: 0,
	darken: 1,
	lighten: 2,
	'color-dodge': 3,
	'color-burn': 4,
	'hard-light': 5,
	'soft-light': 6,
	difference: 7,
	exclusion: 8,
	// Native modes too: Pixi's GL blend functions give them their OWN
	// coverage, so over transparent pixels a multiply layer came out black /
	// opaque in exports, while the canvas (blending against the opaque
	// checkerboard) showed it see-through.
	multiply: 9,
	screen: 10,
	add: 11
};

/** uMode index for a non-normal blend mode composited into a SURFACE
 * (export, merge, flatten), or null for `normal`, which composites via
 * `sprite.blendMode`. */
export function advancedBlendModeIndex(mode: string): number | null {
	const i = MODE_INDEX[mode];
	return typeof i === 'number' ? i : null;
}

const FRAGMENT = `
	in vec2 vTextureCoord;
	out vec4 finalColor;

	uniform sampler2D uTexture;
	uniform sampler2D uBackdrop;
	uniform float uMode;

	float overlay(float base, float blend)
	{
		return (base < 0.5) ? (2.0 * base * blend) : (1.0 - 2.0 * (1.0 - base) * (1.0 - blend));
	}
	vec3 blendOverlay(vec3 base, vec3 blend, float opacity)
	{
		vec3 blended = vec3(
			overlay(base.r, blend.r),
			overlay(base.g, blend.g),
			overlay(base.b, blend.b)
		);
		return (blended * opacity + base * (1.0 - opacity));
	}

	vec3 blendDarken(vec3 base, vec3 blend, float opacity)
	{
		return (min(base, blend) * opacity + base * (1.0 - opacity));
	}

	vec3 blendLighten(vec3 base, vec3 blend, float opacity)
	{
		return (max(base, blend) * opacity + base * (1.0 - opacity));
	}

	float colorDodge(float base, float blend)
	{
		return base / (1.0 - blend);
	}
	vec3 blendColorDodge(vec3 base, vec3 blend, float opacity)
	{
		vec3 blended = vec3(
			colorDodge(base.r, blend.r),
			colorDodge(base.g, blend.g),
			colorDodge(base.b, blend.b)
		);
		return (blended * opacity + base * (1.0 - opacity));
	}

	float colorBurn(float base, float blend)
	{
		return max((1.0 - ((1.0 - base) / blend)), 0.0);
	}
	vec3 blendColorBurn(vec3 base, vec3 blend, float opacity)
	{
		vec3 blended = vec3(
			colorBurn(base.r, blend.r),
			colorBurn(base.g, blend.g),
			colorBurn(base.b, blend.b)
		);
		return (blended * opacity + base * (1.0 - opacity));
	}

	float hardLight(float base, float blend)
	{
		return (blend < 0.5) ? 2.0 * base * blend : 1.0 - 2.0 * (1.0 - base) * (1.0 - blend);
	}
	vec3 blendHardLight(vec3 base, vec3 blend, float opacity)
	{
		vec3 blended = vec3(
			hardLight(base.r, blend.r),
			hardLight(base.g, blend.g),
			hardLight(base.b, blend.b)
		);
		return (blended * opacity + base * (1.0 - opacity));
	}

	float softLight(float base, float blend)
	{
		return (blend < 0.5) ? (2.0 * base * blend + base * base * (1.0 - 2.0 * blend)) : (sqrt(base) * (2.0 * blend - 1.0) + 2.0 * base * (1.0 - blend));
	}
	vec3 blendSoftLight(vec3 base, vec3 blend, float opacity)
	{
		vec3 blended = vec3(
			softLight(base.r, blend.r),
			softLight(base.g, blend.g),
			softLight(base.b, blend.b)
		);
		return (blended * opacity + base * (1.0 - opacity));
	}

	vec3 blendDifference(vec3 base, vec3 blend, float opacity)
	{
		return (abs(blend - base) * opacity + base * (1.0 - opacity));
	}

	vec3 exclusion(vec3 base, vec3 blend)
	{
		return base + blend - 2.0 * base * blend;
	}
	vec3 blendExclusion(vec3 base, vec3 blend, float opacity)
	{
		return (exclusion(base, blend) * opacity + base * (1.0 - opacity));
	}

	void main()
	{
		vec4 back = texture(uBackdrop, vTextureCoord);
		vec4 front = texture(uTexture, vTextureCoord);
		// The canvas blends every layer against an OPAQUE backdrop (the
		// checkerboard). Over the part of the backdrop that has pixels the
		// math runs on its straight colour and keeps its coverage; with an
		// opaque backdrop this is exactly the on-screen result.
		float ab = back.a;
		vec3 base = ab > 0.0 ? back.rgb / ab : vec3(0.0);
		vec3 blended = base;
		if (uMode < 0.5) blended = blendOverlay(base, front.rgb, front.a);
		else if (uMode < 1.5) blended = blendDarken(base, front.rgb, front.a);
		else if (uMode < 2.5) blended = blendLighten(base, front.rgb, front.a);
		else if (uMode < 3.5) blended = blendColorDodge(base, front.rgb, front.a);
		else if (uMode < 4.5) blended = blendColorBurn(base, front.rgb, front.a);
		else if (uMode < 5.5) blended = blendHardLight(base, front.rgb, front.a);
		else if (uMode < 6.5) blended = blendSoftLight(base, front.rgb, front.a);
		else if (uMode < 7.5) blended = blendDifference(base, front.rgb, front.a);
		else if (uMode < 8.5) blended = blendExclusion(base, front.rgb, front.a);
		// Same results as Pixi's GL blend functions over an opaque backdrop
		// (front is premultiplied): multiply DST_COLOR / ONE_MINUS_SRC_ALPHA,
		// screen ONE / ONE_MINUS_SRC_COLOR, add ONE / ONE.
		else if (uMode < 9.5) blended = base * (front.rgb + 1.0 - front.a);
		else if (uMode < 10.5) blended = front.rgb + base * (1.0 - front.rgb);
		else blended = min(front.rgb + base, vec3(1.0));
		vec4 covered = vec4(clamp(blended, 0.0, 1.0) * ab, ab);
		// Where nothing lies underneath (ab < 1) the layer must still show
		// what it does to a backdrop, as plain pixels a viewer can put over
		// anything: multiply keeps its darkening (white turns transparent,
		// dark stays dark: exact over white), screen / add keep their
		// lightening (black turns transparent), other modes show the layer
		// as it is (Photoshop's rule for blending over transparency).
		vec4 alone = front;
		if (uMode > 8.5 && uMode < 9.5) {
			vec3 c = front.a > 0.0 ? front.rgb / front.a : vec3(0.0);
			vec3 m = 1.0 - front.a * (1.0 - c);
			float a = 1.0 - min(m.r, min(m.g, m.b));
			alone = vec4(clamp(m - (1.0 - a), 0.0, 1.0), a);
		} else if (uMode > 9.5) {
			alone = vec4(front.rgb, max(front.r, max(front.g, front.b)));
		}
		finalColor = covered + (1.0 - ab) * alone;
	}
`;

/**
 * Single-layer advanced blend over an explicit backdrop snapshot.
 * `backdrop` must cover exactly the sprite's destination rect (the caller
 * snapshots it) so `vTextureCoord` addresses both textures 1:1. The sprite
 * carries the layer opacity in its alpha, exactly like the live path.
 */
export class LayerBlendFilter extends Filter {
	constructor(modeIndex: number, backdrop: Texture) {
		super({
			glProgram: GlProgram.from({
				vertex: defaultFilterVert,
				fragment: FRAGMENT,
				name: 'layer-blend'
			}),
			resources: {
				blendStatics: new UniformGroup({ uMode: { value: modeIndex, type: 'f32' } }),
				uBackdrop: backdrop.source
			}
		});
	}
}
