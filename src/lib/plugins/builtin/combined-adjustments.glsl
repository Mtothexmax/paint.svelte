/* paint-plugin
{
	"id": "combined-adjustments",
	"name": "Combined Adjustments",
	"icon": "🎛️",
	"version": "1.0",
	"author": "Paint.svelte",
	"license": "MIT",
	"description": "Brightness, contrast, hue, saturation, temperature, tint and inversion in one window.",
	"controls": [
		{ "key": "brightness", "label": "Brightness", "type": "range", "min": -100, "max": 100, "default": 0, "step": 1 },
		{ "key": "contrast", "label": "Contrast", "type": "range", "min": -100, "max": 100, "default": 0, "step": 1 },
		{ "key": "hue", "label": "Hue", "type": "range", "min": -180, "max": 180, "default": 0, "step": 1 },
		{ "key": "saturation", "label": "Saturation", "type": "range", "min": -100, "max": 100, "default": 0, "step": 1 },
		{ "key": "lightness", "label": "Lightness", "type": "range", "min": -100, "max": 100, "default": 0, "step": 1 },
		{ "key": "temperature", "label": "Temperature", "type": "range", "min": -100, "max": 100, "default": 0, "step": 1 },
		{ "key": "tint", "label": "Tint (green – magenta)", "type": "range", "min": -100, "max": 100, "default": 0, "step": 1 },
		{ "key": "invert", "label": "Invert colors", "type": "checkbox", "default": false }
	],
	"translations": {
		"de": {
			"Combined Adjustments": "Kombinierte Korrekturen",
			"Brightness, contrast, hue, saturation, temperature, tint and inversion in one window.": "Helligkeit, Kontrast, Farbton, Sättigung, Temperatur, Tönung und Umkehrung in einem Fenster.",
			"Brightness": "Helligkeit",
			"Contrast": "Kontrast",
			"Hue": "Farbton",
			"Saturation": "Sättigung",
			"Lightness": "Helligkeit",
			"Temperature": "Temperatur",
			"Tint (green – magenta)": "Tönung (Grün – Magenta)",
			"Invert colors": "Farben umkehren"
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
	vec3 v = contrast(c.rgb + u_brightness / 100.0, u_contrast / 100.0);
	v += vec3(0.2, 0.0, -0.2) * u_temperature / 100.0 + vec3(0.1, -0.1, 0.1) * u_tint / 100.0;
	v = clamp(v, 0.0, 1.0);

	// Turn the hue, then bring the brightness back to what it was.
	if (u_hue != 0.0) {
		vec3 hsv = rgb2hsv(v);
		vec3 turned = hsv2rgb(vec3(fract(hsv.x + u_hue / 360.0), hsv.yz));
		v = turned + luma(v) - luma(turned);
	}
	float s = u_saturation / 100.0;
	v = mix(vec3(luma(v)), v, s > 0.0 ? 1.0 + 2.0 * s : 1.0 + s);
	float l = u_lightness / 100.0;
	v = l > 0.0 ? mix(v, vec3(1.0), l) : v * (1.0 + l);
	v = clamp(v, 0.0, 1.0);
	return vec4(u_invert > 0.5 ? 1.0 - v : v, c.a);
}
