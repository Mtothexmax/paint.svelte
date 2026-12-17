/* paint-plugin
{
	"id": "trail",
	"name": "Trail",
	"icon": "☄️",
	"version": "1.0",
	"author": "Paint.svelte",
	"license": "MIT",
	"description": "An object leaves a trail of fading copies behind it.",
	"controls": [
		{ "key": "distance", "label": "Length", "type": "range", "min": 1, "max": 300, "default": 60, "step": 1 },
		{ "key": "direction", "label": "Direction", "type": "angle", "default": 270 },
		{ "key": "spacing", "label": "Spacing", "type": "range", "min": 1, "max": 100, "default": 1, "step": 1 },
		{ "key": "strength", "label": "Opacity (%)", "type": "range", "min": 1, "max": 100, "default": 50, "step": 1 },
		{ "key": "fade", "label": "Fade out", "type": "checkbox", "default": true }
	],
	"translations": {
		"de": {
			"Trail": "Schweif",
			"An object leaves a trail of fading copies behind it.": "Ein Objekt zieht einen Schweif aus verblassenden Kopien hinter sich her.",
			"Length": "Länge",
			"Direction": "Richtung",
			"Spacing": "Abstand",
			"Opacity (%)": "Deckkraft (%)",
			"Fade out": "Ausblenden"
		}
	}
}
*/

vec4 effect(vec2 p) {
	vec2 dir = direction(u_direction);
	// From the object backwards: each copy goes below the ones before it.
	vec4 sum = pixel(p);
	for (float s = u_spacing; s <= u_distance && sum.a < 0.998; s += u_spacing) {
		vec4 copy = pixelOrClear(p - dir * s);
		copy.a *= u_strength / 100.0 * (u_fade > 0.5 ? 1.0 - s / u_distance : 1.0);
		sum = over(sum, copy);
	}
	return sum;
}
