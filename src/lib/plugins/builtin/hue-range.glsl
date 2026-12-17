/* paint-plugin
{
	"id": "hue-range",
	"name": "Hue / Saturation (Range)",
	"icon": "🌸",
	"version": "1.0",
	"author": "Paint.svelte",
	"license": "MIT",
	"description": "Changes only the colours in a chosen part of the colour wheel.",
	"controls": [
		{ "key": "hueFrom", "label": "Hue from", "type": "range", "min": 0, "max": 360, "default": 330, "step": 1 },
		{ "key": "hueTo", "label": "Hue to", "type": "range", "min": 0, "max": 360, "default": 60, "step": 1 },
		{ "key": "satFrom", "label": "Saturation from (%)", "type": "range", "min": 0, "max": 100, "default": 10, "step": 1 },
		{ "key": "satTo", "label": "Saturation to (%)", "type": "range", "min": 0, "max": 100, "default": 100, "step": 1 },
		{ "key": "soft", "label": "Soft edge", "type": "range", "min": 0, "max": 90, "default": 15, "step": 1 },
		{ "key": "hue", "label": "Change hue", "type": "range", "min": -180, "max": 180, "default": 0, "step": 1 },
		{ "key": "saturation", "label": "Change saturation", "type": "range", "min": -100, "max": 100, "default": 0, "step": 1 },
		{ "key": "lightness", "label": "Change lightness", "type": "range", "min": -100, "max": 100, "default": 0, "step": 1 },
		{ "key": "opacity", "label": "Change opacity", "type": "range", "min": -100, "max": 0, "default": 0, "step": 1 },
		{ "key": "show", "label": "Show the chosen range", "type": "checkbox", "default": false }
	],
	"translations": {
		"de": {
			"Hue / Saturation (Range)": "Farbton / Sättigung (Bereich)",
			"Changes only the colours in a chosen part of the colour wheel.": "Ändert nur die Farben in einem gewählten Teil des Farbkreises.",
			"Hue from": "Farbton von",
			"Hue to": "Farbton bis",
			"Saturation from (%)": "Sättigung von (%)",
			"Saturation to (%)": "Sättigung bis (%)",
			"Soft edge": "Weicher Rand",
			"Change hue": "Farbton ändern",
			"Change saturation": "Sättigung ändern",
			"Change lightness": "Helligkeit ändern",
			"Change opacity": "Deckkraft ändern",
			"Show the chosen range": "Gewählten Bereich zeigen"
		}
	}
}
*/

vec4 effect(vec2 p) {
	vec4 c = pixel(p);
	vec3 hsv = rgb2hsv(c.rgb);
	// The range may run through red (from 330 to 60).
	float size = mod(u_hueTo - u_hueFrom, 360.0);
	if (size == 0.0 && u_hueTo != u_hueFrom) size = 360.0;
	float off = abs(mod(hsv.x * 360.0 - u_hueFrom - size / 2.0 + 180.0, 360.0) - 180.0) - size / 2.0;
	float chosen = u_soft > 0.0 ? 1.0 - smoothstep(0.0, u_soft, off) : step(off, 0.0);
	float s = hsv.y * 100.0;
	chosen *= step(u_satFrom, s + 0.01) * step(s, u_satTo + 0.01);
	if (u_show > 0.5) return vec4(mix(vec3(luma(c.rgb) * 0.4), c.rgb, chosen), c.a);

	vec3 v = hsv2rgb(vec3(fract(hsv.x + u_hue / 360.0), hsv.yz));
	float k = u_saturation / 100.0;
	v = clamp(mix(vec3(luma(v)), v, k > 0.0 ? 1.0 + 2.0 * k : 1.0 + k), 0.0, 1.0);
	float l = u_lightness / 100.0;
	v = l > 0.0 ? mix(v, vec3(1.0), l) : v * (1.0 + l);
	return vec4(mix(c.rgb, v, chosen), c.a * (1.0 + u_opacity / 100.0 * chosen));
}
