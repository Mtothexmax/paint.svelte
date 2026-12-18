import { m } from '../../i18n';
import type { EffectDefinition, EffectSettings } from '../types';
import { ADJUST_GLSL, makeGlFilter } from '../shaders';

const HUE = 0;
const SAT = 100;
const LIGHT = 100;

/** Slider tracks matching the three controls (kept from the old dialog). */
const HUE_GRADIENT =
	'linear-gradient(90deg, hsl(0,100%,50%) 0%, hsl(60,100%,50%) 16.6%, hsl(120,100%,50%) 33.3%, hsl(180,100%,50%) 50%, hsl(240,100%,50%) 66.6%, hsl(300,100%,50%) 83.3%, hsl(360,100%,50%) 100%)';
const SAT_GRADIENT =
	'linear-gradient(90deg, hsl(0,0%,50%) 0%, hsl(60,17%,50%) 16.6%, hsl(120,33%,50%) 33.3%, hsl(180,50%,50%) 50%, hsl(240,67%,50%) 66.6%, hsl(300,83%,50%) 83.3%, hsl(360,100%,50%) 100%)';
const LIGHT_GRADIENT = 'linear-gradient(90deg, #000 0%, #fff 100%)';

// Paint.NET ranges: Hue -180..180°, Saturation/Lightness 0..200 with 100 =
// unchanged. In HSV, as Paint.NET does: the hue turns, the saturation is
// scaled (0 = grey), and lightness blends toward white above 100 and toward
// black below it.
const FRAGMENT = `
	in vec2 vTextureCoord;
	out vec4 finalColor;
	uniform sampler2D uTexture;
	uniform float uHue;
	uniform float uSat;
	uniform float uLight;

${ADJUST_GLSL}

	vec3 rgbToHsv(vec3 c)
	{
		vec4 K = vec4(0.0, -1.0 / 3.0, 2.0 / 3.0, -1.0);
		vec4 p = mix(vec4(c.bg, K.wz), vec4(c.gb, K.xy), step(c.b, c.g));
		vec4 q = mix(vec4(p.xyw, c.r), vec4(c.r, p.yzx), step(p.x, c.r));
		float d = q.x - min(q.w, q.y);
		float e = 1.0e-10;
		return vec3(abs(q.z + (q.w - q.y) / (6.0 * d + e)), d / (q.x + e), q.x);
	}

	vec3 hsvToRgb(vec3 c)
	{
		vec3 p = abs(fract(c.xxx + vec3(1.0, 2.0 / 3.0, 1.0 / 3.0)) * 6.0 - 3.0);
		return c.z * mix(vec3(1.0), clamp(p - 1.0, 0.0, 1.0), c.y);
	}

	void main()
	{
		vec4 c = adjustSample(uTexture, vTextureCoord);
		vec3 hsv = rgbToHsv(c.rgb);
		hsv.x = fract(hsv.x + uHue);
		hsv.y = clamp(hsv.y * uSat, 0.0, 1.0);
		vec3 rgb = hsvToRgb(hsv);
		rgb = uLight >= 0.0 ? mix(rgb, vec3(1.0), uLight) : mix(rgb, vec3(0.0), -uLight);
		finalColor = adjustOutput(rgb, c.a);
	}
`;
const definition: EffectDefinition = {
	label: m.hue_saturation(),
	icon: '🎨',
	params: [
		{
			key: 'hue',
			label: m.hue(),
			min: -180,
			max: 180,
			step: 1,
			default: HUE,
			centerTick: true,
			gradient: HUE_GRADIENT
		},
		{
			key: 'sat',
			label: m.saturation(),
			min: 0,
			max: 200,
			step: 1,
			default: SAT,
			centerTick: true,
			gradient: SAT_GRADIENT
		},
		{
			key: 'light',
			label: m.lightness(),
			min: 0,
			max: 200,
			step: 1,
			default: LIGHT,
			centerTick: true,
			gradient: LIGHT_GRADIENT
		}
	],
	filter: (settings: EffectSettings) =>
		makeGlFilter(FRAGMENT, {
			uHue: { value: settings.hue / 360, type: 'f32' },
			uSat: { value: Math.max(0, settings.sat / 100), type: 'f32' },
			uLight: { value: (settings.light - 100) / 100, type: 'f32' }
		}),
	isNoop: (settings: EffectSettings) =>
		settings.hue === 0 && settings.sat === 100 && settings.light === 100
};

export default definition;
