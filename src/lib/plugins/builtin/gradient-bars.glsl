/* paint-plugin
{
	"id": "gradient-bars",
	"name": "Gradient Bars",
	"icon": "📶",
	"version": "1.0",
	"author": "Paint.svelte",
	"license": "MIT",
	"description": "Bars of random length, each with a gradient.",
	"controls": [
		{ "key": "from", "label": "First color", "type": "color", "default": "#0b1e4b" },
		{ "key": "to", "label": "Second color", "type": "color", "default": "#ffd27d" },
		{ "key": "mode", "label": "Mixing", "type": "select", "options": ["RGB", "RGB (linear light)", "Color wheel, short way", "Color wheel, long way"], "default": 0 },
		{ "key": "width", "label": "Bar width", "type": "range", "min": 1, "max": 200, "default": 12, "step": 1 },
		{ "key": "spacing", "label": "Spacing", "type": "range", "min": 0, "max": 100, "default": 0, "step": 1 },
		{ "key": "angle", "label": "Angle", "type": "angle", "default": 0 },
		{ "key": "scale", "label": "Length (%)", "type": "range", "min": 1, "max": 400, "default": 100, "step": 1 },
		{ "key": "align", "label": "Alignment (%)", "type": "range", "min": 0, "max": 100, "default": 0, "step": 1 },
		{ "key": "repeat", "label": "Repetition", "type": "select", "options": ["None", "Repeat", "Mirror"], "default": 0 },
		{ "key": "seed", "label": "Seed", "type": "range", "min": 0, "max": 255, "default": 0, "step": 1 }
	],
	"translations": {
		"de": {
			"Gradient Bars": "Verlaufsbalken",
			"Bars of random length, each with a gradient.": "Balken in zufälliger Länge, jeder mit einem Verlauf.",
			"First color": "Erste Farbe",
			"Second color": "Zweite Farbe",
			"Mixing": "Mischung",
			"RGB (linear light)": "RGB (lineares Licht)",
			"Color wheel, short way": "Farbkreis, kurzer Weg",
			"Color wheel, long way": "Farbkreis, langer Weg",
			"Bar width": "Balkenbreite",
			"Spacing": "Abstand",
			"Angle": "Winkel",
			"Length (%)": "Länge (%)",
			"Alignment (%)": "Ausrichtung (%)",
			"Repetition": "Wiederholung",
			"None": "Keine",
			"Repeat": "Wiederholen",
			"Mirror": "Spiegeln",
			"Seed": "Startwert"
		}
	}
}
*/

vec3 blend(vec3 a, vec3 b, float t, float mode) {
	if (mode == 0.0) return mix(a, b, t);
	if (mode == 1.0) return pow(mix(pow(a, vec3(2.2)), pow(b, vec3(2.2)), t), vec3(1.0 / 2.2));
	vec3 x = rgb2hsv(a);
	vec3 y = rgb2hsv(b);
	// Grey has no hue of its own: take the other colour's.
	if (x.y == 0.0) x.x = y.x;
	if (y.y == 0.0) y.x = x.x;
	float way = fract(y.x - x.x + 0.5) - 0.5;
	if (mode == 3.0) way -= way > 0.0 ? 1.0 : -1.0;
	return hsv2rgb(vec3(fract(x.x + way * t), mix(x.yz, y.yz, t)));
}

float bar(float x, float y, float extent) {
	float pitch = u_width + u_spacing;
	float index = floor(x / pitch);
	if (x - index * pitch >= u_width) return 1.0;
	float len = max(random(vec2(index, u_seed)) * extent * u_scale / 100.0, 0.5);
	float t = (y - u_align / 100.0 * (extent - len)) / len;
	if (u_repeat == 1.0) return fract(t);
	if (u_repeat == 2.0) return 1.0 - abs(mod(t, 2.0) - 1.0);
	return clamp(t, 0.0, 1.0);
}

vec4 effect(vec2 p) {
	vec2 dir = direction(u_angle);
	vec2 q = p - uSelection.xy - uSelection.zw / 2.0;
	float extent = abs(uSelection.z * dir.x) + abs(uSelection.w * dir.y);
	float across = abs(uSelection.z * dir.y) + abs(uSelection.w * dir.x);
	float x = dot(q, vec2(-dir.y, dir.x)) + across / 2.0 - 0.499;
	float y = dot(q, dir) + extent / 2.0;
	// Between two neighbouring pixel columns, so slanted bars stay smooth.
	float t = mix(bar(floor(x), y, extent), bar(floor(x) + 1.0, y, extent), fract(x));
	return vec4(blend(u_from, u_to, t, u_mode), 1.0);
}
