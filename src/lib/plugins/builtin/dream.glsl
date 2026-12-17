/* paint-plugin
{
	"id": "dream",
	"name": "Dream",
	"icon": "🌙",
	"version": "1.0",
	"author": "Paint.svelte",
	"license": "MIT",
	"description": "A soft, glowing look for photos.",
	"controls": [
		{ "key": "radius", "label": "Softness", "type": "range", "min": 1, "max": 100, "default": 20, "step": 1 },
		{ "key": "strength", "label": "Strength (%)", "type": "range", "min": 0, "max": 100, "default": 60, "step": 1 },
		{ "key": "saturation", "label": "Color boost (%)", "type": "range", "min": 0, "max": 100, "default": 20, "step": 1 },
		{ "key": "vignette", "label": "Vignette", "type": "checkbox", "default": true }
	],
	"translations": {
		"de": {
			"Dream": "Traum",
			"A soft, glowing look for photos.": "Ein weicher, leuchtender Look für Fotos.",
			"Softness": "Weichheit",
			"Strength (%)": "Stärke (%)",
			"Color boost (%)": "Farbverstärkung (%)"
		}
	}
}
*/

const int SAMPLES = 128;

vec4 effect(vec2 p) {
	vec4 c = pixel(p);
	// Soft copy: points on a spiral, weighted like a Gaussian blur.
	vec4 sum = vec4(c.rgb * c.a, c.a);
	for (int i = 1; i < SAMPLES; i++) {
		float r = sqrt(float(i) / float(SAMPLES));
		float a = float(i) * 2.39996323;
		vec4 s = pixel(p + vec2(cos(a), sin(a)) * r * u_radius);
		sum += vec4(s.rgb * s.a, s.a) * exp(-3.0 * r * r);
	}
	vec3 soft = sum.a > 0.0 ? sum.rgb / sum.a : c.rgb;

	// The light of both pictures together, then a little deeper.
	vec3 glow = 1.0 - (1.0 - c.rgb) * (1.0 - soft);
	vec3 v = mix(c.rgb, glow * mix(vec3(1.0), soft, 0.35), u_strength / 100.0);
	v = mix(vec3(luma(v)), v, 1.0 + u_saturation / 100.0);
	if (u_vignette > 0.5) {
		vec2 d = (p - uSelection.xy) / uSelection.zw * 2.0 - 1.0;
		v *= 1.0 - 0.6 * smoothstep(0.5, 2.0, dot(d, d));
	}
	return vec4(v, c.a);
}
