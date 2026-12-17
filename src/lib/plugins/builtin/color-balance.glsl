/* paint-plugin
{
	"id": "color-balance",
	"name": "Color Balance",
	"icon": "⚖️",
	"version": "1.0",
	"author": "Paint.svelte",
	"license": "MIT",
	"description": "Shifts the colours of the shadows, midtones or highlights.",
	"controls": [
		{ "key": "range", "label": "Range", "type": "select", "options": ["Everything", "Shadows", "Midtones", "Highlights"], "default": 0 },
		{ "key": "red", "label": "Cyan – Red", "type": "range", "min": -100, "max": 100, "default": 0, "step": 1 },
		{ "key": "green", "label": "Magenta – Green", "type": "range", "min": -100, "max": 100, "default": 0, "step": 1 },
		{ "key": "blue", "label": "Yellow – Blue", "type": "range", "min": -100, "max": 100, "default": 0, "step": 1 },
		{ "key": "keep", "label": "Keep brightness", "type": "checkbox", "default": true }
	],
	"translations": {
		"de": {
			"Color Balance": "Farbbalance",
			"Shifts the colours of the shadows, midtones or highlights.": "Verschiebt die Farben der Tiefen, Mitteltöne oder Lichter.",
			"Range": "Bereich",
			"Everything": "Alles",
			"Shadows": "Tiefen",
			"Midtones": "Mitteltöne",
			"Highlights": "Lichter",
			"Cyan – Red": "Cyan – Rot",
			"Magenta – Green": "Magenta – Grün",
			"Yellow – Blue": "Gelb – Blau",
			"Keep brightness": "Helligkeit beibehalten"
		}
	}
}
*/

vec4 effect(vec2 p) {
	vec4 c = pixel(p);
	float v = luma(c.rgb);
	float weight = 1.0;
	if (u_range == 1.0) weight = (1.0 - v) * (1.0 - v);
	else if (u_range == 2.0) weight = 4.0 * v * (1.0 - v);
	else if (u_range == 3.0) weight = v * v;
	vec3 shifted = clamp(c.rgb + vec3(u_red, u_green, u_blue) / 200.0 * weight, 0.0, 1.0);
	if (u_keep > 0.5) shifted += v - luma(shifted);
	return vec4(shifted, c.a);
}
