/* paint-plugin
{
	"id": "gradient",
	"name": "Gradient",
	"icon": "🎨",
	"version": "1.0",
	"author": "Paint.svelte",
	"license": "MIT",
	"description": "Linear, radial, square and conical gradients, mixed in RGB or around the colour wheel.",
	"controls": [
		{ "key": "type", "label": "Type", "type": "select", "options": ["Linear", "Radial", "Square", "Conical"], "default": 0 },
		{ "key": "from", "label": "From", "type": "color", "default": "#ff5a36" },
		{ "key": "fromAlpha", "label": "From opacity (%)", "type": "range", "min": 0, "max": 100, "default": 100, "step": 1 },
		{ "key": "to", "label": "To", "type": "color", "default": "#3657ff" },
		{ "key": "toAlpha", "label": "To opacity (%)", "type": "range", "min": 0, "max": 100, "default": 100, "step": 1 },
		{ "key": "mode", "label": "Mixing", "type": "select", "options": ["RGB", "RGB (linear light)", "Color wheel, short way", "Color wheel, long way"], "default": 0 },
		{ "key": "angle", "label": "Angle", "type": "angle", "default": 90 },
		{ "key": "scale", "label": "Length (%)", "type": "range", "min": 5, "max": 200, "default": 100, "step": 1 },
		{ "key": "x", "label": "Center X (%)", "type": "range", "min": 0, "max": 100, "default": 50, "step": 1 },
		{ "key": "y", "label": "Center Y (%)", "type": "range", "min": 0, "max": 100, "default": 50, "step": 1 },
		{ "key": "repeat", "label": "Beyond the end", "type": "select", "options": ["Stop", "Repeat", "Mirror"], "default": 0 }
	],
	"translations": {
		"de": {
			"Gradient": "Farbverlauf",
			"Linear, radial, square and conical gradients, mixed in RGB or around the colour wheel.": "Lineare, radiale, quadratische und kegelförmige Verläufe, in RGB oder um den Farbkreis gemischt.",
			"Type": "Art",
			"Square": "Quadratisch",
			"Conical": "Kegelförmig",
			"From": "Von",
			"From opacity (%)": "Deckkraft am Anfang (%)",
			"To": "Bis",
			"To opacity (%)": "Deckkraft am Ende (%)",
			"Mixing": "Mischung",
			"RGB (linear light)": "RGB (lineares Licht)",
			"Color wheel, short way": "Farbkreis, kurzer Weg",
			"Color wheel, long way": "Farbkreis, langer Weg",
			"Angle": "Winkel",
			"Length (%)": "Länge (%)",
			"Center X (%)": "Mitte X (%)",
			"Center Y (%)": "Mitte Y (%)",
			"Beyond the end": "Hinter dem Ende",
			"Stop": "Anhalten",
			"Repeat": "Wiederholen",
			"Mirror": "Spiegeln"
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
	vec2 q = p - uSelection.xy - uSelection.zw * vec2(u_x, u_y) / 100.0;
	vec2 dir = direction(u_angle);
	// x along the needle of the dial, y clockwise from it.
	q = vec2(dot(q, dir), dot(q, vec2(-dir.y, dir.x)));
	float scale = u_scale / 100.0;
	float t;
	if (u_type == 0.0) {
		float reach = dot(abs(dir), uSelection.zw);
		t = q.x / (reach * scale) + 0.5;
	} else if (u_type == 1.0) t = length(q) / (0.5 * length(uSelection.zw) * scale);
	else if (u_type == 2.0) t = max(abs(q.x), abs(q.y)) / (0.5 * max(uSelection.z, uSelection.w) * scale);
	else t = fract(atan(q.y, q.x) / 6.2831853) / scale;
	if (u_repeat == 1.0) t = fract(t);
	else if (u_repeat == 2.0) t = 1.0 - abs(mod(t, 2.0) - 1.0);
	t = clamp(t, 0.0, 1.0);
	vec4 c = vec4(blend(u_from, u_to, t, u_mode), mix(u_fromAlpha, u_toAlpha, t) / 100.0);
	// Half a colour step of noise against visible bands.
	c.rgb += (random(p) - 0.5) / 255.0;
	return over(c, pixel(p));
}
