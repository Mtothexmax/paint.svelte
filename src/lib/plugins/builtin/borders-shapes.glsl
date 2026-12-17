/* paint-plugin
{
	"id": "borders-shapes",
	"name": "Borders and Shapes",
	"icon": "🖼️",
	"version": "1.0",
	"author": "Paint.svelte",
	"license": "MIT",
	"description": "Frames, ellipses, arcs and pie slices with dashed or dotted lines.",
	"controls": [
		{ "key": "shape", "label": "Shape", "type": "select", "options": ["Rectangle", "Ellipse", "Arc", "Pie slice"], "default": 0 },
		{ "key": "width", "label": "Line width", "type": "range", "min": 1, "max": 100, "default": 8, "step": 1 },
		{ "key": "color", "label": "Color", "type": "color", "default": "#000000" },
		{ "key": "inset", "label": "Distance from the edge", "type": "range", "min": 0, "max": 300, "default": 0, "step": 1 },
		{ "key": "start", "label": "Start", "type": "angle", "default": 0, "showWhen": {"key": "shape", "values": [2, 3]} },
		{ "key": "sweep", "label": "Sweep", "type": "range", "min": 1, "max": 360, "default": 90, "step": 1, "showWhen": {"key": "shape", "values": [2, 3]} },
		{ "key": "pattern", "label": "Pattern", "type": "select", "options": ["Solid", "Dotted", "Dashed", "Dash Dot", "Dash Dot Dot", "Dash Dash Dot"], "default": 0 },
		{ "key": "spacing", "label": "Gap", "type": "range", "min": 0.5, "max": 10, "default": 1.5, "step": 0.1, "showWhen": {"key": "pattern", "values": [1, 2, 3, 4, 5]} },
		{ "key": "rounded", "label": "Round ends", "type": "checkbox", "default": false }
	],
	"translations": {
		"de": {
			"Borders and Shapes": "Rahmen und Formen",
			"Frames, ellipses, arcs and pie slices with dashed or dotted lines.": "Rahmen, Ellipsen, Bögen und Tortenstücke mit gestrichelten oder gepunkteten Linien.",
			"Shape": "Form",
			"Rectangle": "Rechteck",
			"Arc": "Bogen",
			"Pie slice": "Tortenstück",
			"Line width": "Linienbreite",
			"Color": "Farbe",
			"Distance from the edge": "Abstand vom Rand",
			"Start": "Anfang",
			"Sweep": "Bogenlänge",
			"Pattern": "Muster",
			"Solid": "Durchgezogen",
			"Dotted": "Gepunktet",
			"Dashed": "Gestrichelt",
			"Dash Dot": "Strich-Punkt",
			"Dash Dot Dot": "Strich-Punkt-Punkt",
			"Dash Dash Dot": "Strich-Strich-Punkt",
			"Gap": "Lücke",
			"Round ends": "Runde Enden"
		}
	}
}
*/

const float PI = 3.14159265;

// Parts of the pattern, in line widths: dashes are 3 long, dots 1.
int parts() { return u_pattern <= 2.0 ? 1 : u_pattern == 3.0 ? 2 : 3; }
float part(int i) {
	if (u_pattern == 1.0) return 1.0;
	if (u_pattern == 2.0) return 3.0;
	if (u_pattern == 5.0) return i < 2 ? 3.0 : 1.0;
	return i == 0 ? 3.0 : 1.0;
}

// One dash of length `len`: `s` along the line, `d` away from it.
float dash(float s, float d, float len) {
	float w = u_width / 2.0;
	if (u_rounded > 0.5) {
		float h = max(len / 2.0 - w, 0.0);
		return clamp(w - length(vec2(max(abs(s - len / 2.0) - h, 0.0), d)) + 0.5, 0.0, 1.0);
	}
	return clamp(min(s, len - s) + 0.5, 0.0, 1.0) * clamp(w - d + 0.5, 0.0, 1.0);
}

// How much of the pixel a line of length `total` covers.
float line(float s, float d, float total, bool closed) {
	if (d > u_width / 2.0 + 1.0) return 0.0;
	if (u_pattern == 0.0) return closed ? clamp(u_width / 2.0 - d + 0.5, 0.0, 1.0) : dash(s, d, total);
	float gap = u_spacing * u_width;
	float period = 0.0;
	for (int i = 0; i < parts(); i++) period += part(i) * u_width + gap;
	// Stretched a little, so the pattern comes out even at the end.
	float room = closed ? total : total + gap;
	float count = max(1.0, round(room / period));
	float stretch = room / (count * period);
	float first = floor(s / (period * stretch));
	float best = 0.0;
	for (int k = -1; k <= 1; k++) {
		float n = first + float(k);
		if (!closed && (n < 0.0 || n >= count)) continue;
		float from = n * period;
		for (int i = 0; i < parts(); i++) {
			best = max(best, dash(s - from * stretch, d, part(i) * u_width));
			from += part(i) * u_width + gap;
		}
	}
	return best;
}

// Length of the ellipse's line from angle `a` to `b`.
float arcLength(vec2 r, float a, float b) {
	float sum = 0.0;
	float h = (b - a) / 48.0;
	for (int i = 0; i < 48; i++) {
		float t = a + (float(i) + 0.5) * h;
		sum += length(vec2(r.x * sin(t), r.y * cos(t)));
	}
	return sum * h;
}

// Nearest point of the ellipse, as its angle (a few Newton steps).
float nearest(vec2 q, vec2 r) {
	float t = atan(q.y / r.y, q.x / r.x);
	for (int i = 0; i < 4; i++) {
		vec2 e = vec2(cos(t), sin(t)) * r;
		vec2 along = vec2(-sin(t), cos(t)) * r;
		float slope = dot(along, along) - dot(e - q, e);
		t -= clamp(dot(e - q, along) / max(abs(slope), 1e-3), -0.5, 0.5);
	}
	return t;
}

float spoke(vec2 q, vec2 end) {
	float len = length(end);
	vec2 dir = end / max(len, 1e-3);
	return line(dot(q, dir), abs(dot(q, vec2(-dir.y, dir.x))), len, false);
}

vec4 effect(vec2 p) {
	vec2 r = max(uSelection.zw / 2.0 - u_inset - u_width / 2.0, vec2(0.5));
	vec2 q = p - uSelection.xy - uSelection.zw / 2.0;
	float cover = 0.0;
	if (u_shape == 0.0) {
		vec2 e = abs(q) - r;
		// Along the frame: clockwise from the top left corner.
		vec2 m = clamp(q, -r, r) + r;
		float s;
		if (e.x < e.y) s = q.y < 0.0 ? m.x : 4.0 * r.x + 2.0 * r.y - m.x;
		else s = q.x > 0.0 ? 2.0 * r.x + m.y : 4.0 * (r.x + r.y) - m.y;
		cover = line(s, abs(max(e.x, e.y)), 4.0 * (r.x + r.y), true);
	} else {
		q.y = -q.y; // angles run counterclockwise
		float t = nearest(q, r);
		float d = distance(q, vec2(cos(t), sin(t)) * r);
		bool near = d <= u_width / 2.0 + 1.0;
		if (u_shape == 1.0 || u_sweep >= 360.0) {
			if (near) cover = line(arcLength(r, 0.0, mod(t, 2.0 * PI)), d, arcLength(r, 0.0, 2.0 * PI), true);
		} else {
			// The dial starts at the top and runs clockwise.
			float sweep = radians(u_sweep);
			float a = radians(90.0 - u_start) - sweep;
			float turned = mod(t - a, 2.0 * PI);
			// Closer to the start than to the end: count backwards from it.
			if (turned > PI + sweep / 2.0) turned -= 2.0 * PI;
			if (near) cover = line(arcLength(r, a, a + turned), d, arcLength(r, a, a + sweep), false);
			if (u_shape == 3.0) {
				cover = max(cover, spoke(q, vec2(cos(a), sin(a)) * r));
				cover = max(cover, spoke(q, vec2(cos(a + sweep), sin(a + sweep)) * r));
			}
		}
	}
	return over(vec4(u_color, cover), pixel(p));
}
