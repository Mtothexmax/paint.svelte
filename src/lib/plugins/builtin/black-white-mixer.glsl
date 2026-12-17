/* paint-plugin
{
	"id": "black-white-mixer",
	"name": "Black and White Mixer",
	"icon": "🌗",
	"version": "1.0",
	"author": "Paint.svelte",
	"license": "MIT",
	"description": "Converts a photo to black and white in one of eight ways, with an optional tint.",
	"controls": [
		{ "key": "method", "label": "Method", "type": "select", "options": ["Luminance", "Average", "Lightness", "Red channel", "Green channel", "Blue channel", "Brightest channel", "Darkest channel"], "default": 0 },
		{ "key": "brightness", "label": "Brightness", "type": "range", "min": -100, "max": 100, "default": 0, "step": 1 },
		{ "key": "contrast", "label": "Contrast", "type": "range", "min": -100, "max": 100, "default": 0, "step": 1 },
		{ "key": "tint", "label": "Tint", "type": "color", "default": "#d8a868" },
		{ "key": "amount", "label": "Tint strength (%)", "type": "range", "min": 0, "max": 100, "default": 0, "step": 1 }
	],
	"translations": {
		"de": {
			"Black and White Mixer": "Schwarzweiß-Mischer",
			"Converts a photo to black and white in one of eight ways, with an optional tint.": "Wandelt ein Foto auf eine von acht Arten in Schwarzweiß um, auf Wunsch mit Tönung.",
			"Method": "Verfahren",
			"Luminance": "Leuchtdichte",
			"Average": "Durchschnitt",
			"Lightness": "Helligkeit",
			"Red channel": "Rotkanal",
			"Green channel": "Grünkanal",
			"Blue channel": "Blaukanal",
			"Brightest channel": "Hellster Kanal",
			"Darkest channel": "Dunkelster Kanal",
			"Brightness": "Helligkeit",
			"Contrast": "Kontrast",
			"Tint": "Tönung",
			"Tint strength (%)": "Stärke der Tönung (%)"
		}
	}
}
*/

// -1 (flat grey) … 1 (hard black and white)
vec3 contrast(vec3 c, float k) {
	float gain = k < 0.0 ? 1.0 + k : 1.0 / max(1.0 - k, 0.004);
	return (c - 0.5) * gain + 0.5;
}

vec4 effect(vec2 p) {
	vec4 c = pixel(p);
	float hi = max(c.r, max(c.g, c.b));
	float lo = min(c.r, min(c.g, c.b));
	float v = luma(c.rgb);
	if (u_method == 1.0) v = (c.r + c.g + c.b) / 3.0;
	else if (u_method == 2.0) v = (hi + lo) / 2.0;
	else if (u_method == 3.0) v = c.r;
	else if (u_method == 4.0) v = c.g;
	else if (u_method == 5.0) v = c.b;
	else if (u_method == 6.0) v = hi;
	else if (u_method == 7.0) v = lo;
	vec3 grey = clamp(contrast(vec3(v + u_brightness / 100.0), u_contrast / 100.0), 0.0, 1.0);
	// The tint colours the midtones; black and white stay clean.
	vec3 toned = grey + (u_tint - luma(u_tint)) * 4.0 * grey * (1.0 - grey);
	return vec4(mix(grey, toned, u_amount / 100.0), c.a);
}
