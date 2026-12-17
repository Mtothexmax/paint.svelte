/* paint-plugin
{
	"id": "color-to-alpha",
	"name": "Color to Alpha",
	"icon": "🫥",
	"version": "1.0",
	"author": "Paint.svelte",
	"license": "MIT",
	"description": "Makes one color transparent and takes it out of mixed colors too, so soft edges and shadows stay clean.",
	"controls": [
		{ "key": "color", "label": "Color", "type": "color", "default": "#ffffff" },
		{ "key": "clear", "label": "Transparent up to (%)", "type": "range", "min": 0, "max": 100, "default": 0, "step": 1 },
		{ "key": "solid", "label": "Opaque from (%)", "type": "range", "min": 0, "max": 100, "default": 100, "step": 1 }
	],
	"translations": {
		"de": {
			"Color to Alpha": "Farbe zu Alpha",
			"Makes one color transparent and takes it out of mixed colors too, so soft edges and shadows stay clean.": "Macht eine Farbe durchsichtig und nimmt sie auch aus Mischfarben heraus, sodass weiche Kanten und Schatten sauber bleiben.",
			"Color": "Farbe",
			"Transparent up to (%)": "Durchsichtig bis (%)",
			"Opaque from (%)": "Deckend ab (%)"
		}
	}
}
*/

vec4 effect(vec2 p) {
	vec4 c = pixel(p);
	// Every pixel is seen as some colour laid over the chosen one. `need` is the
	// least opacity with which a colour between 0 and 1 can give this pixel.
	vec3 off = c.rgb - u_color;
	vec3 room = mix(u_color, 1.0 - u_color, step(0.0, off));
	vec3 part = abs(off) / max(room, 1e-4);
	float need = min(max(part.r, max(part.g, part.b)), 1.0);

	float from = u_clear / 100.0;
	float to = max(u_solid / 100.0, from + 0.001);
	float a = clamp((need - from) / (to - from), 0.0, 1.0);
	// Below half a step of 8 bits there is nothing left to see.
	if (a < 0.002) return vec4(0.0);
	return vec4(clamp(u_color + off / a, 0.0, 1.0), c.a * a);
}
