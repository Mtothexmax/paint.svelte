import { m } from '../../i18n';
import type { EffectDefinition } from '../types';
import { ADJUST_GLSL, makeGlFilter } from '../shaders';

// Paint.NET's Sepia: grey first, then warmed by a gamma per channel (red
// lifted, blue lowered), so black stays black and white stays white.
const FRAGMENT = `
	in vec2 vTextureCoord;
	out vec4 finalColor;
	uniform sampler2D uTexture;

${ADJUST_GLSL}

	void main()
	{
		vec4 c = adjustSample(uTexture, vTextureCoord);
		float y = luma(c.rgb);
		finalColor = adjustOutput(pow(vec3(y), vec3(0.8, 1.0, 1.2)), c.a);
	}
`;
const definition: EffectDefinition = {
	label: m.sepia(),
	icon: '📜',
	params: [],
	filter: () => makeGlFilter(FRAGMENT, {}),
	isNoop: () => false
};

export default definition;
