/* paint-plugin
{
	"id": "gradient-map",
	"name": "Gradient Map",
	"icon": "🌅",
	"version": "1.0",
	"author": "Paint.svelte",
	"license": "MIT",
	"description": "Replaces the brightness (or another channel) with a gradient of three colours.",
	"controls": [
		{ "key": "source", "label": "Take from", "type": "select", "options": ["Brightness", "Red", "Green", "Blue", "Saturation", "Hue", "Alpha"], "default": 0 },
		{ "key": "dark", "label": "Dark", "type": "color", "default": "#1d0b3f" },
		{ "key": "middle", "label": "Middle", "type": "color", "default": "#e0457b" },
		{ "key": "light", "label": "Light", "type": "color", "default": "#ffe9a8" },
		{ "key": "position", "label": "Middle at (%)", "type": "range", "min": 1, "max": 99, "default": 50, "step": 1 },
		{ "key": "amount", "label": "Strength (%)", "type": "range", "min": 0, "max": 100, "default": 100, "step": 1 }
	],
	"translations": {
		"de": {
			"Gradient Map": "Verlaufsumsetzung",
			"Replaces the brightness (or another channel) with a gradient of three colours.": "Ersetzt die Helligkeit (oder einen anderen Kanal) durch einen Verlauf aus drei Farben.",
			"Take from": "Ausgehen von",
			"Brightness": "Helligkeit",
			"Red": "Rot",
			"Green": "Grün",
			"Blue": "Blau",
			"Saturation": "Sättigung",
			"Hue": "Farbton",
			"Dark": "Dunkel",
			"Middle": "Mitte",
			"Light": "Hell",
			"Middle at (%)": "Mitte bei (%)",
			"Strength (%)": "Stärke (%)"
		}
	}
}
*/

vec4 effect(vec2 p) {
	vec4 c = pixel(p);
	vec3 hsv = rgb2hsv(c.rgb);
	float v = luma(c.rgb);
	if (u_source == 1.0) v = c.r;
	else if (u_source == 2.0) v = c.g;
	else if (u_source == 3.0) v = c.b;
	else if (u_source == 4.0) v = hsv.y;
	else if (u_source == 5.0) v = hsv.x;
	else if (u_source == 6.0) v = c.a;
	float m = u_position / 100.0;
	vec3 mapped = v < m ? mix(u_dark, u_middle, v / m) : mix(u_middle, u_light, (v - m) / (1.0 - m));
	return vec4(mix(c.rgb, mapped, u_amount / 100.0), c.a);
}
