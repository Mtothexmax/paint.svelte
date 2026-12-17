/* paint-plugin
{
	"id": "channel-blur",
	"name": "Channel Blur",
	"icon": "🌈",
	"version": "1.0",
	"author": "Paint.svelte",
	"license": "MIT",
	"description": "Gaussian blur for single colour channels or the transparency.",
	"controls": [
		{ "key": "radius", "label": "Radius", "type": "range", "min": 0, "max": 100, "default": 12, "step": 1 },
		{ "key": "red", "label": "Red", "type": "checkbox", "default": true },
		{ "key": "green", "label": "Green", "type": "checkbox", "default": true },
		{ "key": "blue", "label": "Blue", "type": "checkbox", "default": true },
		{ "key": "alpha", "label": "Alpha", "type": "checkbox", "default": true }
	],
	"translations": {
		"de": {
			"Channel Blur": "Kanäle weichzeichnen",
			"Gaussian blur for single colour channels or the transparency.": "Gaußscher Weichzeichner für einzelne Farbkanäle oder die Transparenz.",
			"Red": "Rot",
			"Green": "Grün",
			"Blue": "Blau"
		}
	}
}
*/

// First across, then down: far faster than a square of samples.
vec4 effect(vec2 p) {
	vec4 here = pixel(p);
	float sigma = max(u_radius / 2.5, 0.01);
	vec4 color = vec4(0.0); // weighted with alpha
	vec2 alpha = vec2(0.0);
	int reach = int(u_radius);
	for (int i = -reach; i <= reach; i++) {
		float w = exp(-0.5 * float(i * i) / (sigma * sigma));
		vec4 c = pixel(p + vec2(float(i), 0.0));
		color += vec4(c.rgb, 1.0) * c.a * w;
		alpha += vec2(c.a, 1.0) * w;
	}
	vec3 soft = color.a > 0.0 ? color.rgb / color.a : here.rgb;
	// Where nothing was, the soft colour is the only one there is.
	vec3 keep = here.a > 0.0 ? here.rgb : soft;
	return vec4(mix(keep, soft, vec3(u_red, u_green, u_blue)), mix(here.a, alpha.x / alpha.y, u_alpha));
}

#pass
vec4 effect(vec2 p) {
	vec4 here = pixel(p);
	float sigma = max(u_radius / 2.5, 0.01);
	vec4 color = vec4(0.0); // weighted with alpha
	vec2 alpha = vec2(0.0);
	int reach = int(u_radius);
	for (int i = -reach; i <= reach; i++) {
		float w = exp(-0.5 * float(i * i) / (sigma * sigma));
		vec4 c = pixel(p + vec2(0.0, float(i)));
		color += vec4(c.rgb, 1.0) * c.a * w;
		alpha += vec2(c.a, 1.0) * w;
	}
	vec3 soft = color.a > 0.0 ? color.rgb / color.a : here.rgb;
	// Where nothing was, the soft colour is the only one there is.
	vec3 keep = here.a > 0.0 ? here.rgb : soft;
	return vec4(mix(keep, soft, vec3(u_red, u_green, u_blue)), mix(here.a, alpha.x / alpha.y, u_alpha));
}
