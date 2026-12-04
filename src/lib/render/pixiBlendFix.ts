// Layer: render (pixi). Works around two Pixi v8 (8.20) bugs that shift the
// backdrop of the "advanced" layer blend modes (overlay, darken, lighten,
// color-dodge, color-burn, hard-light, soft-light, difference, exclusion) on
// screens whose devicePixelRatio is not 1 (Windows 125 % / 150 % scaling,
// HiDPI laptops). Symptom: an Overlay layer looks offset against the layers
// below it.
//
// 1. Resolution mismatch. `BlendModeFilter` uses Filter's default resolution
//    (1), but `FilterSystem.getBackTexture` copies the backdrop at the ROOT
//    target's resolution (= devicePixelRatio). Input and backdrop textures
//    then have different pixel sizes, so the same `vTextureCoord` addresses
//    different places in each. Fix: blend filters inherit the root resolution.
//
// 2. Float rounding. `getBackTexture` converts the (already pixel-aligned)
//    bounds with `Math.floor(minX * resolution)`; e.g. at 1.75 that yields
//    6.9999… → 6, one device pixel off. Fix: round, which is exact for
//    aligned bounds.
//
// Verified live: "difference" of a layer over an identical copy reads back
// pure black on screen at resolutions 1, 1.25, 1.5, 1.75 and 2 with both
// fixes (before: visible offset at everything but 1).

import { BlendModeFilter, FilterSystem, TexturePool, type Bounds, type RenderTarget, type Texture } from 'pixi.js';

let installed = false;

export function installPixiBlendFix(): void {
	if (installed) return;
	installed = true;

	// (1) Every BlendModeFilter instance reports 'inherit' and ignores the
	// constructor's default `resolution = 1` assignment.
	Object.defineProperty(BlendModeFilter.prototype, 'resolution', {
		configurable: true,
		get: () => 'inherit',
		set: () => {}
	});

	// (2) Same logic as Pixi's getBackTexture, with exact rounding.
	const proto = FilterSystem.prototype as unknown as {
		renderer: { renderTarget: { copyToTexture: (...a: unknown[]) => void } };
		getBackTexture(last: RenderTarget, bounds: Bounds, previous?: Bounds): Texture;
	};
	proto.getBackTexture = function (last: RenderTarget, bounds: Bounds, previous?: Bounds): Texture {
		const res = last.colorTexture.source._resolution;
		const backTexture = TexturePool.getOptimalTexture(bounds.width, bounds.height, res, false);
		let x = bounds.minX;
		let y = bounds.minY;
		if (previous) {
			x -= previous.minX;
			y -= previous.minY;
		}
		this.renderer.renderTarget.copyToTexture(
			last,
			backTexture,
			{ x: Math.round(x * res), y: Math.round(y * res) },
			{ width: Math.round(bounds.width * res), height: Math.round(bounds.height * res) },
			{ x: 0, y: 0 }
		);
		return backTexture;
	};
}
