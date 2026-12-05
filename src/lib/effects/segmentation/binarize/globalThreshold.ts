import type { Filter } from 'pixi.js';
import { ADJUST_GLSL, makeGlFilter } from '../../shaders';

// Global threshold (Paint.NET's Threshold), the "Global" method of
// ../binarization.ts: each pixel becomes pure black or white depending on
// whether its Rec. 601 luminance is above or below the threshold. Threshold
// is supplied in the 0..255 byte domain and compared against luma*255.
const THRESHOLD_FRAGMENT = `
	in vec2 vTextureCoord;
	out vec4 finalColor;

	uniform sampler2D uTexture;
	uniform float uThreshold;

${ADJUST_GLSL}

	void main()
	{
		vec4 c = adjustSample(uTexture, vTextureCoord);
		if (c.a <= 0.0)
		{
			finalColor = vec4(0.0);
			return;
		}

		float i = luma(c.rgb) * 255.0;
		float v = i >= uThreshold ? 1.0 : 0.0;
		finalColor = adjustOutput(vec3(v), c.a);
	}
`;

/** The Threshold shader for a 0..255 cut-off. */
export function globalThresholdFilter(threshold: number): Filter {
	return makeGlFilter(THRESHOLD_FRAGMENT, {
		uThreshold: { value: threshold, type: 'f32' }
	});
}
