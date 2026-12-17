/* paint-plugin
{
	"id": "ordered-dithering",
	"name": "Dithering (Ordered)",
	"icon": "🏁",
	"version": "1.0",
	"author": "Paint.svelte",
	"license": "MIT",
	"description": "Few colours with a regular dot pattern, like old computers and consoles.",
	"controls": [
		{ "key": "mode", "label": "Colors", "type": "select", "options": ["Black and white", "Grey levels", "Color levels", "Two own colors"], "default": 2 },
		{ "key": "levels", "label": "Levels per channel", "type": "range", "min": 2, "max": 16, "default": 3, "step": 1, "showWhen": {"key": "mode", "values": [1, 2]} },
		{ "key": "dark", "label": "Dark color", "type": "color", "default": "#1b2a4a", "showWhen": {"key": "mode", "values": [3]} },
		{ "key": "light", "label": "Light color", "type": "color", "default": "#f4e8c8", "showWhen": {"key": "mode", "values": [3]} },
		{ "key": "pattern", "label": "Pattern", "type": "select", "options": ["Coarse (4 × 4)", "Fine (8 × 8)", "Random"], "default": 1 },
		{ "key": "size", "label": "Pixel size", "type": "range", "min": 1, "max": 16, "default": 1, "step": 1 }
	],
	"translations": {
		"de": {
			"Dithering (Ordered)": "Dithering (geordnet)",
			"Few colours with a regular dot pattern, like old computers and consoles.": "Wenige Farben mit regelmäßigem Punktmuster, wie bei alten Computern und Konsolen.",
			"Colors": "Farben",
			"Black and white": "Schwarz und Weiß",
			"Grey levels": "Graustufen",
			"Color levels": "Farbstufen",
			"Two own colors": "Zwei eigene Farben",
			"Levels per channel": "Stufen pro Kanal",
			"Dark color": "Dunkle Farbe",
			"Light color": "Helle Farbe",
			"Pattern": "Muster",
			"Coarse (4 × 4)": "Grob (4 × 4)",
			"Fine (8 × 8)": "Fein (8 × 8)",
			"Random": "Zufällig",
			"Pixel size": "Pixelgröße"
		}
	}
}
*/

// Bayer's threshold matrix, worked out bit by bit.
float bayer(ivec2 q, int steps) {
	int v = 0;
	for (int i = 0; i < steps; i++) {
		int x = (q.x >> i) & 1;
		int y = (q.y >> i) & 1;
		v = v * 4 + (x ^ y) * 2 + y;
	}
	return (float(v) + 0.5) / float(1 << (2 * steps));
}

vec4 effect(vec2 p) {
	vec2 cell = floor(p / u_size);
	vec4 c = u_size > 1.0 ? pixel((cell + 0.5) * u_size) : pixel(p);
	float t = u_pattern == 2.0 ? random(cell) : bayer(ivec2(cell), u_pattern == 0.0 ? 2 : 3);
	float top = u_mode == 1.0 || u_mode == 2.0 ? u_levels - 1.0 : 1.0;
	vec3 v = u_mode == 2.0 ? c.rgb : vec3(luma(c.rgb));
	v = clamp(floor(v * top + t) / top, 0.0, 1.0);
	if (u_mode == 3.0) v = mix(u_dark, u_light, v.r);
	return vec4(v, c.a);
}
