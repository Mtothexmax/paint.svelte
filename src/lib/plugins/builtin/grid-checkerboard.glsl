/* paint-plugin
{
	"id": "grid-checkerboard",
	"name": "Grid / Checkerboard",
	"icon": "🔳",
	"version": "1.0",
	"author": "Paint.svelte",
	"license": "MIT",
	"description": "Draws a grid or a checkerboard.",
	"controls": [
		{ "key": "type", "label": "Type", "type": "select", "options": ["Grid", "Checkerboard"], "default": 0 },
		{ "key": "size", "label": "Size", "type": "range", "min": 2, "max": 500, "default": 32, "step": 1 },
		{ "key": "width", "label": "Line width", "type": "range", "min": 1, "max": 100, "default": 1, "step": 1, "showWhen": {"key": "type", "values": [0]} },
		{ "key": "color", "label": "Color", "type": "color", "default": "#000000" },
		{ "key": "fill", "label": "Fill the rest", "type": "checkbox", "default": false },
		{ "key": "second", "label": "Second color", "type": "color", "default": "#ffffff", "showWhen": {"key": "fill", "values": [1]} }
	],
	"translations": {
		"de": {
			"Grid / Checkerboard": "Gitter / Schachbrett",
			"Draws a grid or a checkerboard.": "Zeichnet ein Gitter oder ein Schachbrett.",
			"Type": "Art",
			"Grid": "Gitter",
			"Checkerboard": "Schachbrett",
			"Size": "Größe",
			"Line width": "Linienbreite",
			"Color": "Farbe",
			"Fill the rest": "Rest füllen",
			"Second color": "Zweite Farbe"
		}
	}
}
*/

vec4 effect(vec2 p) {
	vec2 q = p - uSelection.xy;
	bool on;
	if (u_type == 0.0) on = min(mod(q.x, u_size), mod(q.y, u_size)) < u_width;
	else on = mod(floor(q.x / u_size) + floor(q.y / u_size), 2.0) < 0.5;
	if (on) return vec4(u_color, 1.0);
	return u_fill > 0.5 ? vec4(u_second, 1.0) : pixel(p);
}
