/* paint-plugin
{
	"id": "vignette",
	"name": "Vignette",
	"icon": "📷",
	"version": "1.0",
	"author": "Paint.svelte",
	"license": "MIT",
	"description": "Darkens or colours the edges of a photo.",
	"controls": [
		{ "key": "size", "label": "Size (%)", "type": "range", "min": 0, "max": 100, "default": 50, "step": 1 },
		{ "key": "soft", "label": "Softness (%)", "type": "range", "min": 0, "max": 100, "default": 60, "step": 1 },
		{ "key": "strength", "label": "Strength (%)", "type": "range", "min": 0, "max": 100, "default": 60, "step": 1 },
		{ "key": "round", "label": "Round (%)", "type": "range", "min": 0, "max": 100, "default": 0, "step": 1 },
		{ "key": "color", "label": "Color", "type": "color", "default": "#000000" }
	],
	"translations": {
		"de": {
			"Darkens or colours the edges of a photo.": "Dunkelt die Ränder eines Fotos ab oder färbt sie.",
			"Size (%)": "Größe (%)",
			"Softness (%)": "Weichheit (%)",
			"Strength (%)": "Stärke (%)",
			"Round (%)": "Rundung (%)",
			"Color": "Farbe"
		}
	}
}
*/

vec4 effect(vec2 p) {
	vec4 c = pixel(p);
	vec2 d = p - uSelection.xy - uSelection.zw / 2.0;
	// From an ellipse that fits the picture to a true circle.
	vec2 radii = mix(uSelection.zw, vec2(max(uSelection.z, uSelection.w)), u_round / 100.0) / 2.0;
	float r = length(d / radii) / 1.41421356;
	float from = u_size / 100.0;
	float k = smoothstep(from, from + 0.01 + u_soft / 100.0, r);
	return vec4(mix(c.rgb, u_color, k * u_strength / 100.0), c.a);
}
