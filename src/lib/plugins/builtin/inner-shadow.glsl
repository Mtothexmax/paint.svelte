/* paint-plugin
{
	"id": "inner-shadow",
	"name": "Inner Shadow",
	"icon": "🕳️",
	"version": "1.0",
	"author": "Paint.svelte",
	"license": "MIT",
	"description": "A shadow inside the edges of an object, as if it were cut out.",
	"controls": [
		{ "key": "angle", "label": "Light from", "type": "angle", "default": 315 },
		{ "key": "distance", "label": "Distance", "type": "range", "min": 0, "max": 100, "default": 8, "step": 1 },
		{ "key": "blur", "label": "Softness", "type": "range", "min": 0, "max": 100, "default": 8, "step": 1 },
		{ "key": "strength", "label": "Strength (%)", "type": "range", "min": 0, "max": 100, "default": 70, "step": 1 },
		{ "key": "color", "label": "Color", "type": "color", "default": "#000000" }
	],
	"translations": {
		"de": {
			"Inner Shadow": "Innerer Schatten",
			"A shadow inside the edges of an object, as if it were cut out.": "Ein Schatten innen an den Kanten eines Objekts, als wäre es ausgeschnitten.",
			"Light from": "Licht von",
			"Distance": "Abstand",
			"Softness": "Weichheit",
			"Strength (%)": "Stärke (%)",
			"Color": "Farbe"
		}
	}
}
*/

const int SAMPLES = 96;

vec4 effect(vec2 p) {
	vec4 c = pixel(p);
	vec2 q = p + direction(u_angle) * u_distance;
	// How much of the surroundings is empty towards the light.
	float empty = 0.0;
	float weights = 0.0;
	for (int i = 0; i < SAMPLES; i++) {
		float r = sqrt((float(i) + 0.5) / float(SAMPLES));
		float t = float(i) * 2.39996323;
		float w = exp(-2.0 * r * r);
		empty += (1.0 - pixelOrClear(q + vec2(cos(t), sin(t)) * r * u_blur).a) * w;
		weights += w;
	}
	return vec4(mix(c.rgb, u_color, empty / weights * u_strength / 100.0), c.a);
}
