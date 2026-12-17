/* paint-plugin
{
	"id": "gradient-grid",
	"name": "Gradient Grid",
	"icon": "🔷",
	"version": "1.0",
	"author": "Paint.svelte",
	"license": "MIT",
	"description": "A repeating grid of small gradients.",
	"controls": [
		{ "key": "type", "label": "Type", "type": "select", "options": ["Radial", "Square", "Conical", "Horizontal", "Vertical", "Diagonal down", "Diagonal up"], "default": 0 },
		{ "key": "size", "label": "Size", "type": "range", "min": 2, "max": 1000, "default": 80, "step": 1 },
		{ "key": "from", "label": "First color", "type": "color", "default": "#102a6b" },
		{ "key": "fromAlpha", "label": "First opacity (%)", "type": "range", "min": 0, "max": 100, "default": 100, "step": 1 },
		{ "key": "to", "label": "Second color", "type": "color", "default": "#7fe3ff" },
		{ "key": "toAlpha", "label": "Second opacity (%)", "type": "range", "min": 0, "max": 100, "default": 100, "step": 1 },
		{ "key": "mode", "label": "Mixing", "type": "select", "options": ["RGB", "RGB (linear light)", "Color wheel, short way", "Color wheel, long way"], "default": 0 },
		{ "key": "start", "label": "Range start (%)", "type": "range", "min": 0, "max": 100, "default": 0, "step": 1 },
		{ "key": "end", "label": "Range end (%)", "type": "range", "min": 0, "max": 100, "default": 100, "step": 1 },
		{ "key": "mirror", "label": "Mirrored", "type": "checkbox", "default": false },
		{ "key": "lines", "label": "Lines", "type": "checkbox", "default": false },
		{ "key": "lineColor", "label": "Line color", "type": "color", "default": "#000000", "showWhen": {"key": "lines", "values": [1]} }
	],
	"translations": {
		"de": {
			"Gradient Grid": "Verlaufsraster",
			"A repeating grid of small gradients.": "Ein Raster aus kleinen Verläufen.",
			"Type": "Art",
			"Square": "Quadratisch",
			"Conical": "Kegelförmig",
			"Horizontal": "Waagerecht",
			"Vertical": "Senkrecht",
			"Diagonal down": "Diagonal abwärts",
			"Diagonal up": "Diagonal aufwärts",
			"Size": "Größe",
			"First color": "Erste Farbe",
			"First opacity (%)": "Erste Deckkraft (%)",
			"Second color": "Zweite Farbe",
			"Second opacity (%)": "Zweite Deckkraft (%)",
			"Mixing": "Mischung",
			"RGB (linear light)": "RGB (lineares Licht)",
			"Color wheel, short way": "Farbkreis, kurzer Weg",
			"Color wheel, long way": "Farbkreis, langer Weg",
			"Range start (%)": "Bereichsanfang (%)",
			"Range end (%)": "Bereichsende (%)",
			"Mirrored": "Gespiegelt",
			"Lines": "Linien",
			"Line color": "Linienfarbe"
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

vec4 effect(vec2 p) {
	vec2 cell = mod(p - uSelection.xy, u_size);
	if (u_lines > 0.5 && min(cell.x, cell.y) < 1.0) return vec4(u_lineColor, 1.0);
	vec2 q = cell / u_size; // 0..1 inside the cell
	vec2 d = q - 0.5;
	float t;
	if (u_type == 0.0) t = length(d) * 1.41421356;
	else if (u_type == 1.0) t = 2.0 * max(abs(d.x), abs(d.y));
	else if (u_type == 2.0) t = atan(abs(d.y), d.x) / 3.14159265;
	else if (u_type == 3.0) t = q.x;
	else if (u_type == 4.0) t = q.y;
	else if (u_type == 5.0) t = (q.x + q.y) / 2.0;
	else t = (q.x + 1.0 - q.y) / 2.0;
	float a = u_start / 100.0;
	float b = u_end / 100.0;
	t = a == b ? step(a, t) : clamp((t - a) / (b - a), 0.0, 1.0);
	if (u_mirror > 0.5) t = abs(1.0 - 2.0 * t);
	return over(vec4(blend(u_from, u_to, t, u_mode), mix(u_fromAlpha, u_toAlpha, t) / 100.0), pixel(p));
}
