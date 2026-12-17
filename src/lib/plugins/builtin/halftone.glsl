/* paint-plugin
{
	"id": "halftone",
	"name": "Halftone Screen",
	"icon": "📰",
	"version": "1.0",
	"author": "Paint.svelte",
	"license": "MIT",
	"description": "Turns a picture into printed dots.",
	"controls": [
		{ "key": "size", "label": "Dot size", "type": "range", "min": 3, "max": 60, "default": 10, "step": 1 },
		{ "key": "angle", "label": "Screen angle", "type": "range", "min": 0, "max": 90, "default": 45, "step": 1 },
		{ "key": "ink", "label": "Ink", "type": "color", "default": "#102040" },
		{ "key": "paper", "label": "White paper", "type": "checkbox", "default": true }
	],
	"translations": {
		"de": {
			"Halftone Screen": "Halbtonraster",
			"Turns a picture into printed dots.": "Macht aus einem Bild gedruckte Rasterpunkte.",
			"Dot size": "Punktgröße",
			"Screen angle": "Rasterwinkel",
			"Ink": "Druckfarbe",
			"White paper": "Weißes Papier"
		}
	}
}
*/

vec4 effect(vec2 p) {
	float a = radians(u_angle);
	mat2 turn = mat2(cos(a), sin(a), -sin(a), cos(a));
	vec2 cell = (floor(turn * p / u_size) + 0.5) * u_size;
	vec2 center = transpose(turn) * cell;
	vec4 c = pixel(center);
	float radius = sqrt((1.0 - luma(c.rgb)) * c.a) * u_size * 0.71;
	float ink = clamp(radius - distance(p, center) + 0.5, 0.0, 1.0);
	return u_paper > 0.5 ? vec4(mix(vec3(1.0), u_ink, ink), 1.0) : vec4(u_ink, ink);
}
