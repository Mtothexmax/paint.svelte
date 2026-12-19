import{i as e}from"./Dz4-zdJY.js";import{n as t}from"./D5U5D9Dv.js";var n=`/* paint-plugin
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
`,r=`/* paint-plugin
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

// One dash of length \`len\`: \`s\` along the line, \`d\` away from it.
float dash(float s, float d, float len) {
	float w = u_width / 2.0;
	if (u_rounded > 0.5) {
		float h = max(len / 2.0 - w, 0.0);
		return clamp(w - length(vec2(max(abs(s - len / 2.0) - h, 0.0), d)) + 0.5, 0.0, 1.0);
	}
	return clamp(min(s, len - s) + 0.5, 0.0, 1.0) * clamp(w - d + 0.5, 0.0, 1.0);
}

// How much of the pixel a line of length \`total\` covers.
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

// Length of the ellipse's line from angle \`a\` to \`b\`.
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
`,i=`/* paint-plugin
{
	"id": "channel-blur",
	"name": "Channel Blur",
	"icon": "🌈",
	"version": "1.0",
	"author": "Paint.svelte",
	"license": "MIT",
	"description": "Gaussian blur for single colour channels or the transparency.",
	"controls": [
		{ "key": "radius", "label": "Radius", "type": "range", "min": 0, "max": 100, "default": 12, "step": 1 },
		{ "key": "red", "label": "Red", "type": "checkbox", "default": true },
		{ "key": "green", "label": "Green", "type": "checkbox", "default": true },
		{ "key": "blue", "label": "Blue", "type": "checkbox", "default": true },
		{ "key": "alpha", "label": "Alpha", "type": "checkbox", "default": true }
	],
	"translations": {
		"de": {
			"Channel Blur": "Kanäle weichzeichnen",
			"Gaussian blur for single colour channels or the transparency.": "Gaußscher Weichzeichner für einzelne Farbkanäle oder die Transparenz.",
			"Red": "Rot",
			"Green": "Grün",
			"Blue": "Blau"
		}
	}
}
*/

// First across, then down: far faster than a square of samples.
vec4 effect(vec2 p) {
	vec4 here = pixel(p);
	float sigma = max(u_radius / 2.5, 0.01);
	vec4 color = vec4(0.0); // weighted with alpha
	vec2 alpha = vec2(0.0);
	int reach = int(u_radius);
	for (int i = -reach; i <= reach; i++) {
		float w = exp(-0.5 * float(i * i) / (sigma * sigma));
		vec4 c = pixel(p + vec2(float(i), 0.0));
		color += vec4(c.rgb, 1.0) * c.a * w;
		alpha += vec2(c.a, 1.0) * w;
	}
	vec3 soft = color.a > 0.0 ? color.rgb / color.a : here.rgb;
	// Where nothing was, the soft colour is the only one there is.
	vec3 keep = here.a > 0.0 ? here.rgb : soft;
	return vec4(mix(keep, soft, vec3(u_red, u_green, u_blue)), mix(here.a, alpha.x / alpha.y, u_alpha));
}

#pass
vec4 effect(vec2 p) {
	vec4 here = pixel(p);
	float sigma = max(u_radius / 2.5, 0.01);
	vec4 color = vec4(0.0); // weighted with alpha
	vec2 alpha = vec2(0.0);
	int reach = int(u_radius);
	for (int i = -reach; i <= reach; i++) {
		float w = exp(-0.5 * float(i * i) / (sigma * sigma));
		vec4 c = pixel(p + vec2(0.0, float(i)));
		color += vec4(c.rgb, 1.0) * c.a * w;
		alpha += vec2(c.a, 1.0) * w;
	}
	vec3 soft = color.a > 0.0 ? color.rgb / color.a : here.rgb;
	// Where nothing was, the soft colour is the only one there is.
	vec3 keep = here.a > 0.0 ? here.rgb : soft;
	return vec4(mix(keep, soft, vec3(u_red, u_green, u_blue)), mix(here.a, alpha.x / alpha.y, u_alpha));
}
`,a=`/* paint-plugin
{
	"id": "color-balance",
	"name": "Color Balance",
	"icon": "⚖️",
	"version": "1.0",
	"author": "Paint.svelte",
	"license": "MIT",
	"description": "Shifts the colours of the shadows, midtones or highlights.",
	"controls": [
		{ "key": "range", "label": "Range", "type": "select", "options": ["Everything", "Shadows", "Midtones", "Highlights"], "default": 0 },
		{ "key": "red", "label": "Cyan – Red", "type": "range", "min": -100, "max": 100, "default": 0, "step": 1 },
		{ "key": "green", "label": "Magenta – Green", "type": "range", "min": -100, "max": 100, "default": 0, "step": 1 },
		{ "key": "blue", "label": "Yellow – Blue", "type": "range", "min": -100, "max": 100, "default": 0, "step": 1 },
		{ "key": "keep", "label": "Keep brightness", "type": "checkbox", "default": true }
	],
	"translations": {
		"de": {
			"Color Balance": "Farbbalance",
			"Shifts the colours of the shadows, midtones or highlights.": "Verschiebt die Farben der Tiefen, Mitteltöne oder Lichter.",
			"Range": "Bereich",
			"Everything": "Alles",
			"Shadows": "Tiefen",
			"Midtones": "Mitteltöne",
			"Highlights": "Lichter",
			"Cyan – Red": "Cyan – Rot",
			"Magenta – Green": "Magenta – Grün",
			"Yellow – Blue": "Gelb – Blau",
			"Keep brightness": "Helligkeit beibehalten"
		}
	}
}
*/

vec4 effect(vec2 p) {
	vec4 c = pixel(p);
	float v = luma(c.rgb);
	float weight = 1.0;
	if (u_range == 1.0) weight = (1.0 - v) * (1.0 - v);
	else if (u_range == 2.0) weight = 4.0 * v * (1.0 - v);
	else if (u_range == 3.0) weight = v * v;
	vec3 shifted = clamp(c.rgb + vec3(u_red, u_green, u_blue) / 200.0 * weight, 0.0, 1.0);
	if (u_keep > 0.5) shifted += v - luma(shifted);
	return vec4(shifted, c.a);
}
`,o=`/* paint-plugin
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
	// Every pixel is seen as some colour laid over the chosen one. \`need\` is the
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
`,s=`/* paint-plugin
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
`,c=`/* paint-plugin
{
	"id": "dream",
	"name": "Dream",
	"icon": "🌙",
	"version": "1.0",
	"author": "Paint.svelte",
	"license": "MIT",
	"description": "A soft, glowing look for photos.",
	"controls": [
		{ "key": "radius", "label": "Softness", "type": "range", "min": 1, "max": 100, "default": 20, "step": 1 },
		{ "key": "strength", "label": "Strength (%)", "type": "range", "min": 0, "max": 100, "default": 60, "step": 1 },
		{ "key": "saturation", "label": "Color boost (%)", "type": "range", "min": 0, "max": 100, "default": 20, "step": 1 },
		{ "key": "vignette", "label": "Vignette", "type": "checkbox", "default": true }
	],
	"translations": {
		"de": {
			"Dream": "Traum",
			"A soft, glowing look for photos.": "Ein weicher, leuchtender Look für Fotos.",
			"Softness": "Weichheit",
			"Strength (%)": "Stärke (%)",
			"Color boost (%)": "Farbverstärkung (%)"
		}
	}
}
*/

const int SAMPLES = 128;

vec4 effect(vec2 p) {
	vec4 c = pixel(p);
	// Soft copy: points on a spiral, weighted like a Gaussian blur.
	vec4 sum = vec4(c.rgb * c.a, c.a);
	for (int i = 1; i < SAMPLES; i++) {
		float r = sqrt(float(i) / float(SAMPLES));
		float a = float(i) * 2.39996323;
		vec4 s = pixel(p + vec2(cos(a), sin(a)) * r * u_radius);
		sum += vec4(s.rgb * s.a, s.a) * exp(-3.0 * r * r);
	}
	vec3 soft = sum.a > 0.0 ? sum.rgb / sum.a : c.rgb;

	// The light of both pictures together, then a little deeper.
	vec3 glow = 1.0 - (1.0 - c.rgb) * (1.0 - soft);
	vec3 v = mix(c.rgb, glow * mix(vec3(1.0), soft, 0.35), u_strength / 100.0);
	v = mix(vec3(luma(v)), v, 1.0 + u_saturation / 100.0);
	if (u_vignette > 0.5) {
		vec2 d = (p - uSelection.xy) / uSelection.zw * 2.0 - 1.0;
		v *= 1.0 - 0.6 * smoothstep(0.5, 2.0, dot(d, d));
	}
	return vec4(v, c.a);
}
`,l=`/* paint-plugin
{
	"id": "effect-chain",
	"name": "Effect Chain",
	"icon": "🔗",
	"version": "1.0",
	"author": "Paint.svelte",
	"license": "MIT",
	"description": "Runs several effects one after another and keeps the list to use again.",
	"type": "script",
	"width": 440,
	"translations": {
		"de": {
			"Effect Chain": "Effektkette",
			"Runs several effects one after another and keeps the list to use again.": "Führt mehrere Effekte nacheinander aus und merkt sich die Liste zum Wiederverwenden.",
			"Remove": "Entfernen",
			"Saved chains": "Gespeicherte Ketten",
			"Delete": "Löschen",
			"Delete this saved chain": "Diese gespeicherte Kette löschen",
			"Effect to add": "Effekt zum Hinzufügen",
			"Add": "Hinzufügen",
			"Name of this chain": "Name dieser Kette",
			"Save": "Speichern",
			"Choose an effect…": "Effekt wählen…",
			"Use this step": "Diesen Schritt benutzen",
			"Settings": "Einstellungen",
			"Earlier": "Früher",
			"Later": "Später",
			"Pick the effects that should run one after another.": "Wähle die Effekte, die nacheinander laufen sollen.",
			"Saved chains…": "Gespeicherte Ketten…",
			"No saved chains yet": "Noch keine gespeicherten Ketten",
			"Chain {0}": "Kette {0}",
			"{0} (not available)": "{0} (nicht verfügbar)"
		}
	}
}
*/
// @ts-nocheck: runs in its own page, see PLUGINS.md

const byId = new Map(paint.effects.map((e) => [e.id, e]));

/** Steps: { effect, on, open, values }. */
let steps = [];
/** Saved chains by name, and the one from last time. */
const saved = { chains: {}, last: [], ...paint.saved };

function make(tag, properties = {}, ...children) {
	const element = Object.assign(document.createElement(tag), properties);
	element.append(...children);
	return element;
}

// --- Window -----------------------------------------------------------------

const chains = make('select', { className: 'grow', ariaLabel: paint.text('Saved chains') });
const remove = make('button', { textContent: paint.text('Delete'), title: paint.text('Delete this saved chain') });
const list = make('div');
const choice = make('select', { className: 'grow', ariaLabel: paint.text('Effect to add') });
const add = make('button', { textContent: paint.text('Add'), disabled: true });
const name = make('input', { type: 'text', className: 'grow', placeholder: paint.text('Name of this chain'), maxLength: 60, ariaLabel: paint.text('Name of this chain') });
const save = make('button', { textContent: paint.text('Save') });
const gap = () => make('div', { style: 'height: 8px' });
document.body.append(make('div', { className: 'row' }, chains, remove), gap(), list, make('div', { className: 'row' }, choice, add), gap(), make('div', { className: 'row' }, name, save));

choice.append(new Option(paint.text('Choose an effect…'), ''));
for (const menu of new Set(paint.effects.map((e) => e.menu))) {
	const group = make('optgroup', { label: menu });
	for (const e of paint.effects) if (e.menu === menu) group.append(new Option(\`\${e.icon} \${e.name}\`.trim(), e.id));
	choice.append(group);
}
choice.onchange = () => (add.disabled = !choice.value);
add.onclick = () => {
	const effect = byId.get(choice.value);
	choice.value = '';
	add.disabled = true;
	for (const s of steps) s.open = false;
	steps.push({ effect: effect.id, on: true, open: true, values: defaults(effect) });
	draw();
	update();
};

function defaults(effect) {
	return Object.fromEntries(effect.controls.map((c) => [c.key, c.default]));
}

const button = (text, title, onclick, disabled = false) => make('button', { textContent: text, title, ariaLabel: title, onclick, disabled });

function draw() {
	list.replaceChildren(
		...steps.map((step, i) => {
			const effect = byId.get(step.effect);
			const on = make('input', { type: 'checkbox', checked: step.on, disabled: !effect, title: paint.text('Use this step'), ariaLabel: paint.text('Use this step') });
			on.onchange = () => {
				step.on = on.checked;
				update();
			};
			const move = (by) => () => {
				steps.splice(i + by, 0, ...steps.splice(i, 1));
				draw();
				update();
			};
			const card = make(
				'div',
				{ className: 'card' },
				make(
					'div',
					{ className: 'row', style: 'flex-wrap: nowrap' },
					on,
					make('span', { className: 'grow', textContent: effect ? \`\${effect.icon} \${effect.name}\` : paint.text('{0} (not available)', step.effect) }),
					button('⚙', paint.text('Settings'), () => {
						step.open = !step.open;
						draw();
					}, !effect?.controls.length),
					button('↑', paint.text('Earlier'), move(-1), i === 0),
					button('↓', paint.text('Later'), move(1), i === steps.length - 1),
					button('✕', paint.text('Remove'), () => {
						steps.splice(i, 1);
						draw();
						update();
					})
				)
			);
			if (step.open && effect?.controls.length) card.append(gap(), paint.controls(effect.controls, step.values, update));
			return card;
		})
	);
	if (!steps.length) list.append(make('p', { textContent: paint.text('Pick the effects that should run one after another.') }));
	save.disabled = !steps.length;
}

function drawChains(selected = '') {
	const names = Object.keys(saved.chains).sort((a, b) => a.localeCompare(b));
	chains.replaceChildren(new Option(names.length ? paint.text('Saved chains…') : paint.text('No saved chains yet'), ''), ...names.map((n) => new Option(n, n)));
	chains.value = selected;
	chains.disabled = !names.length;
	remove.disabled = !selected;
}

chains.onchange = () => {
	remove.disabled = !chains.value;
	if (!chains.value) return;
	name.value = chains.value;
	load(saved.chains[chains.value]);
};
remove.onclick = () => {
	delete saved.chains[chains.value];
	paint.save(saved);
	drawChains();
};
save.onclick = () => {
	const title = name.value.trim() || paint.text('Chain {0}', Object.keys(saved.chains).length + 1);
	name.value = title;
	saved.chains[title] = keep();
	paint.save(saved);
	drawChains(title);
};
name.onkeydown = (e) => {
	if (e.key === 'Enter' && steps.length) save.click();
};

// --- The chain --------------------------------------------------------------

const keep = () => steps.map(({ effect, on, values }) => ({ effect, on, values: { ...values } }));

function load(kept) {
	steps = kept.map((s) => {
		const effect = byId.get(s.effect);
		return { effect: s.effect, on: s.on, open: false, values: effect ? { ...defaults(effect), ...s.values } : s.values };
	});
	draw();
	update();
}

let timer;
function update() {
	paint.run(steps.filter((s) => s.on && byId.has(s.effect)));
	clearTimeout(timer);
	timer = setTimeout(() => {
		saved.last = keep();
		paint.save(saved);
	}, 300);
}

paint.on('reset', () => {
	chains.value = '';
	name.value = '';
	drawChains();
	load([]);
});

drawChains();
load(saved.last);
`,u=`/* paint-plugin
{
	"id": "flip",
	"name": "Flip",
	"icon": "🪞",
	"version": "1.0",
	"author": "Paint.svelte",
	"license": "MIT",
	"description": "Mirrors the layer, or only what is selected.",
	"controls": [
		{ "key": "direction", "label": "Direction", "type": "select", "options": ["Horizontal", "Vertical", "Both"], "default": 0 }
	],
	"translations": {
		"de": {
			"Flip": "Spiegeln",
			"Mirrors the layer, or only what is selected.": "Spiegelt die Ebene oder nur das Ausgewählte.",
			"Direction": "Richtung",
			"Horizontal": "Waagerecht",
			"Vertical": "Senkrecht",
			"Both": "Beides"
		}
	}
}
*/

vec4 effect(vec2 p) {
	vec2 mirrored = 2.0 * uSelection.xy + uSelection.zw - p;
	return pixel(vec2(u_direction == 1.0 ? p.x : mirrored.x, u_direction == 0.0 ? p.y : mirrored.y));
}
`,d=`/* paint-plugin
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
`,f=`/* paint-plugin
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
`,p=`/* paint-plugin
{
	"id": "gradient-map",
	"name": "Gradient Map",
	"icon": "🌅",
	"version": "1.0",
	"author": "Paint.svelte",
	"license": "MIT",
	"description": "Replaces the brightness (or another channel) with a gradient of three colours.",
	"controls": [
		{ "key": "source", "label": "Take from", "type": "select", "options": ["Brightness", "Red", "Green", "Blue", "Saturation", "Hue", "Alpha"], "default": 0 },
		{ "key": "dark", "label": "Dark", "type": "color", "default": "#1d0b3f" },
		{ "key": "middle", "label": "Middle", "type": "color", "default": "#e0457b" },
		{ "key": "light", "label": "Light", "type": "color", "default": "#ffe9a8" },
		{ "key": "position", "label": "Middle at (%)", "type": "range", "min": 1, "max": 99, "default": 50, "step": 1 },
		{ "key": "amount", "label": "Strength (%)", "type": "range", "min": 0, "max": 100, "default": 100, "step": 1 }
	],
	"translations": {
		"de": {
			"Gradient Map": "Verlaufsumsetzung",
			"Replaces the brightness (or another channel) with a gradient of three colours.": "Ersetzt die Helligkeit (oder einen anderen Kanal) durch einen Verlauf aus drei Farben.",
			"Take from": "Ausgehen von",
			"Brightness": "Helligkeit",
			"Red": "Rot",
			"Green": "Grün",
			"Blue": "Blau",
			"Saturation": "Sättigung",
			"Hue": "Farbton",
			"Dark": "Dunkel",
			"Middle": "Mitte",
			"Light": "Hell",
			"Middle at (%)": "Mitte bei (%)",
			"Strength (%)": "Stärke (%)"
		}
	}
}
*/

vec4 effect(vec2 p) {
	vec4 c = pixel(p);
	vec3 hsv = rgb2hsv(c.rgb);
	float v = luma(c.rgb);
	if (u_source == 1.0) v = c.r;
	else if (u_source == 2.0) v = c.g;
	else if (u_source == 3.0) v = c.b;
	else if (u_source == 4.0) v = hsv.y;
	else if (u_source == 5.0) v = hsv.x;
	else if (u_source == 6.0) v = c.a;
	float m = u_position / 100.0;
	vec3 mapped = v < m ? mix(u_dark, u_middle, v / m) : mix(u_middle, u_light, (v - m) / (1.0 - m));
	return vec4(mix(c.rgb, mapped, u_amount / 100.0), c.a);
}
`,m=`/* paint-plugin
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
`,h=`/* paint-plugin
{
	"id": "grid-checkerboard",
	"name": "Grid / Checkerboard",
	"icon": "🔳",
	"version": "1.0",
	"author": "Paint.svelte",
	"license": "MIT",
	"description": "Draws a grid or a checkerboard.",
	"controls": [
		{ "key": "type", "label": "Type", "type": "select", "options": ["Grid", "Checkerboard"], "default": 0 },
		{ "key": "size", "label": "Size", "type": "range", "min": 2, "max": 500, "default": 32, "step": 1 },
		{ "key": "width", "label": "Line width", "type": "range", "min": 1, "max": 100, "default": 1, "step": 1, "showWhen": {"key": "type", "values": [0]} },
		{ "key": "color", "label": "Color", "type": "color", "default": "#000000" },
		{ "key": "fill", "label": "Fill the rest", "type": "checkbox", "default": false },
		{ "key": "second", "label": "Second color", "type": "color", "default": "#ffffff", "showWhen": {"key": "fill", "values": [1]} }
	],
	"translations": {
		"de": {
			"Grid / Checkerboard": "Gitter / Schachbrett",
			"Draws a grid or a checkerboard.": "Zeichnet ein Gitter oder ein Schachbrett.",
			"Type": "Art",
			"Grid": "Gitter",
			"Checkerboard": "Schachbrett",
			"Size": "Größe",
			"Line width": "Linienbreite",
			"Color": "Farbe",
			"Fill the rest": "Rest füllen",
			"Second color": "Zweite Farbe"
		}
	}
}
*/

vec4 effect(vec2 p) {
	vec2 q = p - uSelection.xy;
	bool on;
	if (u_type == 0.0) on = min(mod(q.x, u_size), mod(q.y, u_size)) < u_width;
	else on = mod(floor(q.x / u_size) + floor(q.y / u_size), 2.0) < 0.5;
	if (on) return vec4(u_color, 1.0);
	return u_fill > 0.5 ? vec4(u_second, 1.0) : pixel(p);
}
`,g=`/* paint-plugin
{
	"id": "grid-warp",
	"name": "Grid Warp",
	"icon": "🕸️",
	"version": "1.0",
	"author": "Paint.svelte",
	"license": "MIT",
	"description": "Bends the picture with a grid of points you drag.",
	"type": "script",
	"controls": [
		{ "key": "columns", "label": "Columns", "type": "range", "min": 1, "max": 12, "default": 3, "step": 1 },
		{ "key": "rows", "label": "Rows", "type": "range", "min": 1, "max": 12, "default": 3, "step": 1 },
		{ "key": "grid", "label": "Show the grid lines", "type": "checkbox", "default": true }
	],
	"translations": {
		"de": {
			"Grid Warp": "Gitterverzerrung",
			"Bends the picture with a grid of points you drag.": "Verbiegt das Bild mit einem Gitter aus Punkten, die du ziehst.",
			"Columns": "Spalten",
			"Rows": "Zeilen",
			"Show the grid lines": "Gitterlinien zeigen",
			"Drag the points on the picture. Arrow keys move the selected point.": "Zieh die Punkte auf dem Bild. Die Pfeiltasten bewegen den ausgewählten Punkt.",
			"Undo last move": "Letzte Bewegung zurücknehmen"
		}
	}
}
*/
// @ts-nocheck: runs in its own page, see PLUGINS.md

/* shader
// The table: first the grid, how far each point was moved (x, y; z and w hold
// the number of points). Between the points the movement follows a smooth
// curve (Catmull-Rom). Below it, MAP x MAP cells with the spot of the original
// that is seen there, roughly; the search starts from it.
const float MAP = 256.0;

// Movement of a point; one step outside the grid the curve goes straight on.
vec2 moved(vec2 cell) {
	vec2 edge = clamp(cell, vec2(0.0), data(vec2(0.0)).zw - 1.0);
	vec2 out_ = cell - edge;
	vec2 d = data(edge).xy;
	if (out_.x != 0.0) d += data(edge).xy - data(edge - vec2(out_.x, 0.0)).xy;
	if (out_.y != 0.0) d += data(edge).xy - data(edge - vec2(0.0, out_.y)).xy;
	return d;
}
vec4 weights(float t) {
	return 0.5 * vec4(
		((-t + 2.0) * t - 1.0) * t,
		(3.0 * t - 5.0) * t * t + 2.0,
		((-3.0 * t + 4.0) * t + 1.0) * t,
		(t - 1.0) * t * t);
}
vec4 slopes(float t) {
	return 0.5 * vec4(
		(-3.0 * t + 4.0) * t - 1.0,
		(9.0 * t - 10.0) * t,
		(-9.0 * t + 8.0) * t + 1.0,
		(3.0 * t - 2.0) * t);
}
// Movement at q, with its change along x and y.
vec2 movement(vec2 q, out vec2 dx, out vec2 dy) {
	vec2 cells = data(vec2(0.0)).zw - 1.0;
	vec2 toCells = cells / uSelection.zw;
	vec2 at = (q - uSelection.xy) * toCells;
	vec2 g = clamp(at, vec2(0.0), cells);
	vec2 cell = min(floor(g), cells - 1.0);
	vec2 t = g - cell;
	vec4 wx = weights(t.x), wy = weights(t.y), sx = slopes(t.x), sy = slopes(t.y);
	vec2 d = vec2(0.0);
	dx = dy = vec2(0.0);
	for (int j = 0; j < 4; j++)
		for (int i = 0; i < 4; i++) {
			vec2 m = moved(cell + vec2(float(i - 1), float(j - 1)));
			d += m * wx[i] * wy[j];
			dx += m * sx[i] * wy[j];
			dy += m * wx[i] * sy[j];
		}
	// Outside the grid everything moves along with its edge.
	dx *= g.x == at.x ? toCells.x : 0.0;
	dy *= g.y == at.y ? toCells.y : 0.0;
	return d;
}
vec4 effect(vec2 p) {
	vec2 size = uSelection.zw / MAP;
	vec2 cell = floor(clamp((p - uSelection.xy) / size, vec2(0.0), vec2(MAP - 1.0)));
	vec4 start = data(vec2(cell.x, cell.y + data(vec2(0.0)).w));
	vec2 dx, dy;
	vec2 q = start.z > 0.0 ? start.xy : p - movement(p, dx, dy);
	// Look for the point q that was moved to p.
	vec2 best = q;
	float off = 1e9;
	float limit = 2.0 * max(size.x, size.y);
	for (int i = 0; i < 8; i++) {
		vec2 miss = q + movement(q, dx, dy) - p;
		float far = length(miss);
		if (far < off) {
			off = far;
			best = q;
		}
		if (far < 0.01) break;
		float a = 1.0 + dx.x, b = dy.x, c = dx.y, d = 1.0 + dy.y;
		float det = a * d - b * c;
		vec2 go = abs(det) > 0.02 ? vec2(d * miss.x - b * miss.y, a * miss.y - c * miss.x) / det : miss;
		q -= go * min(1.0, limit / max(length(go), 1e-6));
	}
	return pixelOrClear(best);
}
*/

const area = paint.selection ?? { x: 0, y: 0, width: paint.width, height: paint.height };

let columns = paint.values.columns;
let rows = paint.values.rows;
/** Movement of every grid point, row by row. */
let moves = empty();
const undo = [];

function empty() {
	return Array.from({ length: (columns + 1) * (rows + 1) }, () => ({ x: 0, y: 0 }));
}

// --- The same curve as in the shader, to carry a warp over to another grid --

function curve(t) {
	return [((-t + 2) * t - 1) * t, (3 * t - 5) * t * t + 2, ((-3 * t + 4) * t + 1) * t, (t - 1) * t * t].map((w) => w / 2);
}

function movementAt(u, v) {
	const at = (c, r) => moves[r * (columns + 1) + c];
	const point = (c, r) => {
		const ec = Math.max(0, Math.min(columns, c));
		const er = Math.max(0, Math.min(rows, r));
		const edge = at(ec, er);
		const sum = { ...edge };
		for (const inner of [c !== ec && at(2 * ec - c, er), r !== er && at(ec, 2 * er - r)])
			if (inner) {
				sum.x += edge.x - inner.x;
				sum.y += edge.y - inner.y;
			}
		return sum;
	};
	const c = Math.min(Math.floor(u * columns), columns - 1);
	const r = Math.min(Math.floor(v * rows), rows - 1);
	const wx = curve(u * columns - c);
	const wy = curve(v * rows - r);
	const sum = { x: 0, y: 0 };
	for (let j = 0; j < 4; j++)
		for (let i = 0; i < 4; i++) {
			const m = point(c + i - 1, r + j - 1);
			sum.x += m.x * wx[i] * wy[j];
			sum.y += m.y * wx[i] * wy[j];
		}
	return sum;
}

// Where each of MAP x MAP cells of the picture comes from: the original is cut
// into small pieces, and each is drawn where it was moved to. Where the
// picture folds over, the piece drawn last is seen.
const MAP = 256;
const CUTS = 96;
const OUTSIDE = 24;

function roughMap() {
	const map = new Float32Array(MAP * MAP * 4);
	const side = CUTS + 2 * OUTSIDE + 1;
	// Inside in small steps, around it in large ones (as far as the picture is wide).
	const places = Array.from({ length: side }, (_, i) => {
		const k = i - OUTSIDE;
		return k < 0 ? k / OUTSIDE : k > CUTS ? 1 + (k - CUTS) / OUTSIDE : k / CUTS;
	});
	const clamp = (t) => Math.max(0, Math.min(1, t));
	const corners = places.flatMap((v) =>
		places.map((u) => {
			const m = movementAt(clamp(u), clamp(v));
			return { u, v, x: (u + m.x / area.width) * MAP - 0.5, y: (v + m.y / area.height) * MAP - 0.5 };
		})
	);
	const triangle = (a, b, c) => {
		const det = (b.x - a.x) * (c.y - a.y) - (c.x - a.x) * (b.y - a.y);
		if (!det) return;
		const x1 = Math.min(MAP - 1, Math.floor(Math.max(a.x, b.x, c.x)));
		const y1 = Math.min(MAP - 1, Math.floor(Math.max(a.y, b.y, c.y)));
		for (let y = Math.max(0, Math.ceil(Math.min(a.y, b.y, c.y))); y <= y1; y++)
			for (let x = Math.max(0, Math.ceil(Math.min(a.x, b.x, c.x))); x <= x1; x++) {
				const s = ((x - a.x) * (c.y - a.y) - (c.x - a.x) * (y - a.y)) / det;
				const t = ((b.x - a.x) * (y - a.y) - (x - a.x) * (b.y - a.y)) / det;
				if (s < -1e-6 || t < -1e-6 || s + t > 1 + 1e-6) continue;
				map.set([area.x + (a.u + s * (b.u - a.u) + t * (c.u - a.u)) * area.width, area.y + (a.v + s * (b.v - a.v) + t * (c.v - a.v)) * area.height, 1], (y * MAP + x) * 4);
			}
	};
	const within = (i) => i >= OUTSIDE && i < OUTSIDE + CUTS;
	for (const inside of [false, true])
		for (let r = 0; r < side - 1; r++)
			for (let c = 0; c < side - 1; c++) {
				if ((within(r) && within(c)) !== inside) continue;
				const i = r * side + c;
				triangle(corners[i], corners[i + 1], corners[i + side + 1]);
				triangle(corners[i], corners[i + side + 1], corners[i + side]);
			}
	return map;
}

function table() {
	const points = { x: columns + 1, y: rows + 1 };
	const values = new Float32Array(MAP * (points.y + MAP) * 4);
	moves.forEach((m, i) => values.set([m.x, m.y, points.x, points.y], (Math.floor(i / points.x) * MAP + (i % points.x)) * 4));
	values.set(roughMap(), MAP * points.y * 4);
	return { width: MAP, height: points.y + MAP, values };
}

function changeGrid(newColumns, newRows) {
	const next = [];
	for (let r = 0; r <= newRows; r++)
		for (let c = 0; c <= newColumns; c++) next.push(movementAt(c / newColumns, r / newRows));
	moves = next;
	columns = newColumns;
	rows = newRows;
}

// --- Window -----------------------------------------------------------------

const hint = document.createElement('p');
hint.textContent = paint.text('Drag the points on the picture. Arrow keys move the selected point.');
const back = document.createElement('button');
back.textContent = paint.text('Undo last move');
back.onclick = () => {
	const last = undo.pop();
	({ columns, rows, moves } = last);
	paint.set('columns', columns);
	paint.set('rows', rows);
	show();
};
document.body.append(hint, back);

function remember() {
	undo.push({ columns, rows, moves: moves.map((m) => ({ ...m })) });
	if (undo.length > 100) undo.shift();
}

function show() {
	back.disabled = !undo.length;
	const points = moves.map((m, i) => ({
		x: area.x + ((i % (columns + 1)) / columns) * area.width + m.x,
		y: area.y + (Math.floor(i / (columns + 1)) / rows) * area.height + m.y
	}));
	const lines = [];
	if (paint.values.grid)
		moves.forEach((_, i) => {
			if (i % (columns + 1) < columns) lines.push([i, i + 1]);
			if (i + columns + 1 < moves.length) lines.push([i, i + columns + 1]);
		});
	paint.handles(points, { lines, onMove: drag });
	if (moves.some((m) => m.x || m.y)) paint.shader(table());
	else paint.none();
}

let dragging = false;
function drag(index, to, done) {
	if (!dragging) remember();
	dragging = !done;
	const c = index % (columns + 1);
	const r = Math.floor(index / (columns + 1));
	moves[index] = {
		x: to.x - area.x - (c / columns) * area.width,
		y: to.y - area.y - (r / rows) * area.height
	};
	show();
}

paint.on('change', ({ columns: c, rows: r }) => {
	if (c !== columns || r !== rows) changeGrid(c, r);
	show();
});
paint.on('reset', (values) => {
	remember();
	({ columns, rows } = values);
	moves = empty();
	show();
});
show();
`,_=`/* paint-plugin
{
	"id": "halftone",
	"name": "Halftone Screen",
	"icon": "📰",
	"version": "1.0",
	"author": "Paint.svelte",
	"license": "MIT",
	"description": "Turns a picture into printed dots.",
	"controls": [
		{ "key": "size", "label": "Dot size", "type": "range", "min": 3, "max": 60, "default": 10, "step": 1 },
		{ "key": "angle", "label": "Screen angle", "type": "range", "min": 0, "max": 90, "default": 45, "step": 1 },
		{ "key": "ink", "label": "Ink", "type": "color", "default": "#102040" },
		{ "key": "paper", "label": "White paper", "type": "checkbox", "default": true }
	],
	"translations": {
		"de": {
			"Halftone Screen": "Halbtonraster",
			"Turns a picture into printed dots.": "Macht aus einem Bild gedruckte Rasterpunkte.",
			"Dot size": "Punktgröße",
			"Screen angle": "Rasterwinkel",
			"Ink": "Druckfarbe",
			"White paper": "Weißes Papier"
		}
	}
}
*/

vec4 effect(vec2 p) {
	float a = radians(u_angle);
	mat2 turn = mat2(cos(a), sin(a), -sin(a), cos(a));
	vec2 cell = (floor(turn * p / u_size) + 0.5) * u_size;
	vec2 center = transpose(turn) * cell;
	vec4 c = pixel(center);
	float radius = sqrt((1.0 - luma(c.rgb)) * c.a) * u_size * 0.71;
	float ink = clamp(radius - distance(p, center) + 0.5, 0.0, 1.0);
	return u_paper > 0.5 ? vec4(mix(vec3(1.0), u_ink, ink), 1.0) : vec4(u_ink, ink);
}
`,v=`/* paint-plugin
{
	"id": "hue-range",
	"name": "Hue / Saturation (Range)",
	"icon": "🌸",
	"version": "1.0",
	"author": "Paint.svelte",
	"license": "MIT",
	"description": "Changes only the colours in a chosen part of the colour wheel.",
	"controls": [
		{ "key": "hueFrom", "label": "Hue from", "type": "range", "min": 0, "max": 360, "default": 330, "step": 1 },
		{ "key": "hueTo", "label": "Hue to", "type": "range", "min": 0, "max": 360, "default": 60, "step": 1 },
		{ "key": "satFrom", "label": "Saturation from (%)", "type": "range", "min": 0, "max": 100, "default": 10, "step": 1 },
		{ "key": "satTo", "label": "Saturation to (%)", "type": "range", "min": 0, "max": 100, "default": 100, "step": 1 },
		{ "key": "soft", "label": "Soft edge", "type": "range", "min": 0, "max": 90, "default": 15, "step": 1 },
		{ "key": "hue", "label": "Change hue", "type": "range", "min": -180, "max": 180, "default": 0, "step": 1 },
		{ "key": "saturation", "label": "Change saturation", "type": "range", "min": -100, "max": 100, "default": 0, "step": 1 },
		{ "key": "lightness", "label": "Change lightness", "type": "range", "min": -100, "max": 100, "default": 0, "step": 1 },
		{ "key": "opacity", "label": "Change opacity", "type": "range", "min": -100, "max": 0, "default": 0, "step": 1 },
		{ "key": "show", "label": "Show the chosen range", "type": "checkbox", "default": false }
	],
	"translations": {
		"de": {
			"Hue / Saturation (Range)": "Farbton / Sättigung (Bereich)",
			"Changes only the colours in a chosen part of the colour wheel.": "Ändert nur die Farben in einem gewählten Teil des Farbkreises.",
			"Hue from": "Farbton von",
			"Hue to": "Farbton bis",
			"Saturation from (%)": "Sättigung von (%)",
			"Saturation to (%)": "Sättigung bis (%)",
			"Soft edge": "Weicher Rand",
			"Change hue": "Farbton ändern",
			"Change saturation": "Sättigung ändern",
			"Change lightness": "Helligkeit ändern",
			"Change opacity": "Deckkraft ändern",
			"Show the chosen range": "Gewählten Bereich zeigen"
		}
	}
}
*/

vec4 effect(vec2 p) {
	vec4 c = pixel(p);
	vec3 hsv = rgb2hsv(c.rgb);
	// The range may run through red (from 330 to 60).
	float size = mod(u_hueTo - u_hueFrom, 360.0);
	if (size == 0.0 && u_hueTo != u_hueFrom) size = 360.0;
	float off = abs(mod(hsv.x * 360.0 - u_hueFrom - size / 2.0 + 180.0, 360.0) - 180.0) - size / 2.0;
	float chosen = u_soft > 0.0 ? 1.0 - smoothstep(0.0, u_soft, off) : step(off, 0.0);
	float s = hsv.y * 100.0;
	chosen *= step(u_satFrom, s + 0.01) * step(s, u_satTo + 0.01);
	if (u_show > 0.5) return vec4(mix(vec3(luma(c.rgb) * 0.4), c.rgb, chosen), c.a);

	vec3 v = hsv2rgb(vec3(fract(hsv.x + u_hue / 360.0), hsv.yz));
	float k = u_saturation / 100.0;
	v = clamp(mix(vec3(luma(v)), v, k > 0.0 ? 1.0 + 2.0 * k : 1.0 + k), 0.0, 1.0);
	float l = u_lightness / 100.0;
	v = l > 0.0 ? mix(v, vec3(1.0), l) : v * (1.0 + l);
	return vec4(mix(c.rgb, v, chosen), c.a * (1.0 + u_opacity / 100.0 * chosen));
}
`,y=`/* paint-plugin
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
`,b=`/* paint-plugin
{
	"id": "line-art",
	"name": "Line Art to Transparent",
	"icon": "✏️",
	"version": "1.0",
	"author": "Paint.svelte",
	"license": "MIT",
	"description": "Removes the paper of a drawing: white (or black) becomes transparent.",
	"controls": [
		{ "key": "paper", "label": "Remove", "type": "select", "options": ["White", "Black"], "default": 0 },
		{ "key": "clean", "label": "Clean up (%)", "type": "range", "min": 0, "max": 45, "default": 0, "step": 1 },
		{ "key": "recolor", "label": "Recolor the lines", "type": "checkbox", "default": false },
		{ "key": "color", "label": "Line color", "type": "color", "default": "#000000", "showWhen": {"key": "recolor", "values": [1]} }
	],
	"translations": {
		"de": {
			"Line Art to Transparent": "Strichzeichnung freistellen",
			"Removes the paper of a drawing: white (or black) becomes transparent.": "Entfernt das Papier einer Zeichnung: Weiß (oder Schwarz) wird durchsichtig.",
			"Remove": "Entfernen",
			"White": "Weiß",
			"Black": "Schwarz",
			"Clean up (%)": "Säubern (%)",
			"Recolor the lines": "Linien umfärben",
			"Line color": "Linienfarbe"
		}
	}
}
*/

vec4 effect(vec2 p) {
	vec4 c = pixel(p);
	// As much paper as possible is taken out of the colour; putting the result
	// back on that paper gives the original.
	vec3 ink = u_paper == 0.0 ? 1.0 - c.rgb : c.rgb;
	float a = max(ink.r, max(ink.g, ink.b));
	vec3 line = a > 0.0 ? ink / a : vec3(0.0);
	if (u_paper == 0.0) line = 1.0 - line;
	float cut = u_clean / 100.0;
	a = clamp((a - cut) / (1.0 - 2.0 * cut), 0.0, 1.0);
	return vec4(u_recolor > 0.5 ? u_color : line, a * c.a);
}
`,x=`/* paint-plugin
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
`,S=`/* paint-plugin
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
`,C=`/* paint-plugin
{
	"id": "transparency",
	"name": "Transparency",
	"icon": "👻",
	"version": "1.0",
	"author": "Paint.svelte",
	"license": "MIT",
	"description": "Makes a layer more or less transparent, or fills its transparent parts.",
	"controls": [
		{ "key": "amount", "label": "Transparent – Opaque", "type": "range", "min": -100, "max": 100, "default": -50, "step": 1 },
		{ "key": "fill", "label": "Put a color behind", "type": "checkbox", "default": false },
		{ "key": "color", "label": "Color", "type": "color", "default": "#ffffff", "showWhen": {"key": "fill", "values": [1]} }
	],
	"translations": {
		"de": {
			"Transparency": "Transparenz",
			"Makes a layer more or less transparent, or fills its transparent parts.": "Macht eine Ebene mehr oder weniger durchsichtig oder füllt ihre durchsichtigen Teile.",
			"Transparent – Opaque": "Durchsichtig – Deckend",
			"Put a color behind": "Farbe dahinterlegen",
			"Color": "Farbe"
		}
	}
}
*/

vec4 effect(vec2 p) {
	vec4 c = pixel(p);
	float k = u_amount / 100.0;
	if (c.a > 0.0) c.a = k < 0.0 ? c.a * (1.0 + k) : mix(c.a, 1.0, k);
	return u_fill > 0.5 ? over(c, vec4(u_color, 1.0)) : c;
}
`,w=`/* paint-plugin
{
	"id": "vignette",
	"name": "Vignette",
	"icon": "📷",
	"version": "1.0",
	"author": "Paint.svelte",
	"license": "MIT",
	"description": "Darkens or colours the edges of a photo.",
	"controls": [
		{ "key": "size", "label": "Size (%)", "type": "range", "min": 0, "max": 100, "default": 50, "step": 1 },
		{ "key": "soft", "label": "Softness (%)", "type": "range", "min": 0, "max": 100, "default": 60, "step": 1 },
		{ "key": "strength", "label": "Strength (%)", "type": "range", "min": 0, "max": 100, "default": 60, "step": 1 },
		{ "key": "round", "label": "Round (%)", "type": "range", "min": 0, "max": 100, "default": 0, "step": 1 },
		{ "key": "color", "label": "Color", "type": "color", "default": "#000000" }
	],
	"translations": {
		"de": {
			"Darkens or colours the edges of a photo.": "Dunkelt die Ränder eines Fotos ab oder färbt sie.",
			"Size (%)": "Größe (%)",
			"Softness (%)": "Weichheit (%)",
			"Strength (%)": "Stärke (%)",
			"Round (%)": "Rundung (%)",
			"Color": "Farbe"
		}
	}
}
*/

vec4 effect(vec2 p) {
	vec4 c = pixel(p);
	vec2 d = p - uSelection.xy - uSelection.zw / 2.0;
	// From an ellipse that fits the picture to a true circle.
	vec2 radii = mix(uSelection.zw, vec2(max(uSelection.z, uSelection.w)), u_round / 100.0) / 2.0;
	float r = length(d / radii) / 1.41421356;
	float from = u_size / 100.0;
	float k = smoothstep(from, from + 0.01 + u_soft / 100.0, r);
	return vec4(mix(c.rgb, u_color, k * u_strength / 100.0), c.a);
}
`,T=`Plugins`,E=`plugin.`,D=2e5,O=8,k=32,A=e=>!!e&&typeof e==`object`&&!Array.isArray(e);function j(e,t,n,r){let i=e[t]??r;if(typeof i!=`string`||!i.trim()&&r===void 0)throw Error(`"${t}" is missing in the header.`);return i.trim().slice(0,n)}function M(e,t,n,r){let i=e[t]??r;if(typeof i!=`number`||!Number.isFinite(i))throw Error(`${n}: "${t}" must be a number.`);return i}function N(e){if(!A(e))throw Error(`"controls" must be a list of { … } entries.`);let t=e.key;if(typeof t!=`string`||!/^[A-Za-z][A-Za-z0-9]{0,31}$/.test(t))throw Error(`A control needs a "key" of letters and digits (found ${JSON.stringify(t)}).`);let n=`Control "${t}"`,r={key:t,label:j(e,`label`,60,t),default:0},i=e.type??`range`;if(i===`range`||i===`angle`){if(r.min=M(e,`min`,n,0),r.max=M(e,`max`,n,i===`angle`?360:100),r.step=M(e,`step`,n,1),r.max<=r.min||r.step<=0)throw Error(`${n}: "max" must be above "min" and "step" above 0.`);r.default=Math.max(r.min,Math.min(r.max,M(e,`default`,n,r.min))),r.centerTick=r.min===-r.max,i===`angle`&&(r.kind=`angle`)}else if(i===`checkbox`)r.kind=`checkbox`,r.default=+!!e.default;else if(i===`color`){let t=e.default??`#000000`;if(typeof t!=`string`||!/^#[0-9a-f]{6}$/i.test(t))throw Error(`${n}: "default" must look like "#ff8800".`);r.kind=`color`,r.default=parseInt(t.slice(1),16)}else if(i===`select`){let t=e.options;if(!Array.isArray(t)||!t.length||t.length>64||t.some(e=>typeof e!=`string`))throw Error(`${n}: "options" must be a list of texts.`);if(r.kind=`select`,r.options=t.map((e,t)=>({value:t,label:e.slice(0,60)})),r.default=M(e,`default`,n,0),!r.options[r.default])throw Error(`${n}: "default" is the position in the list, starting at 0.`)}else throw Error(`${n}: unknown type ${JSON.stringify(i)}.`);if(e.showWhen!==void 0){let t=e.showWhen;if(!A(t)||typeof t.key!=`string`||!Array.isArray(t.values))throw Error(`${n}: "showWhen" needs "key" and "values".`);r.showWhen={key:t.key,values:t.values.map(Number)}}return r}function P(e,t){let n=[{code:``,line:t}];if(e.split(`
`).forEach((e,r)=>{/^\s*#pass\b/.test(e)?n.push({code:``,line:t+r+1}):n[n.length-1].code+=`${e}\n`}),n.length>O)throw Error(`At most ${O} passes are possible.`);for(let e of n)if(!/\bvec4\s+effect\s*\(/.test(e.code))throw Error(`vec4 effect(vec2 p) is missing (pass starting at line ${e.line}).`);return n}function F(e,t){let n=A(e.translations)?e.translations[t]:null;return A(n)?Object.fromEntries(Object.entries(n).filter(e=>typeof e[1]==`string`)):{}}function I(t,n=e()){if(t.length>D)throw Error(`The file is too large for a plugin.`);let r=/^\uFEFF?\s*\/\*\s*paint-plugin\b([\s\S]*?)\*\//.exec(t);if(!r)throw Error(`This is not a plugin: it must start with /* paint-plugin { … } */.`);let i;try{i=JSON.parse(r[1])}catch(e){throw Error(`The header is not valid JSON: ${e instanceof Error?e.message:e}`)}if(!A(i))throw Error(`The header must be one { … } block.`);let a=j(i,`id`,100);if(!/^[a-z0-9]+([.-][a-z0-9]+)*$/.test(a))throw Error(`"id" may only have small letters, digits, "." and "-".`);let o=i.controls??[];if(!Array.isArray(o)||o.length>k)throw Error(`"controls" must be a list (at most ${k}).`);let s=F(i,n),c=e=>Object.hasOwn(s,e)?s[e]:e,l=o.map(N).map(e=>({...e,label:c(e.label),...e.options&&{options:e.options.map(e=>({...e,label:c(e.label)}))}})),u=new Set(l.map(e=>e.key));if(u.size!==l.length)throw Error(`Two controls have the same "key".`);for(let e of l)if(e.showWhen&&!u.has(e.showWhen.key))throw Error(`Control "${e.key}": "showWhen" names an unknown control.`);let d=j(i,`website`,300,``),f=i.type??`shader`;if(f!==`shader`&&f!==`script`)throw Error(`"type" must be "shader" or "script".`);let p=t.slice(r[0].length),m=r[0].split(`
`).length,h=[];if(f===`shader`)h=P(p,m);else{let e=/\/\*\s*shader\b([\s\S]*?)\*\//.exec(p);e&&(h=P(e[1],m+p.slice(0,e.index+e[0].indexOf(e[1])).split(`
`).length-1))}return{id:a,name:c(j(i,`name`,60)),icon:j(i,`icon`,8,`🧩`)||`🧩`,version:j(i,`version`,20,`1.0`),author:j(i,`author`,100,``),license:j(i,`license`,100,``),website:/^https?:\/\//i.test(d)?d:``,description:c(j(i,`description`,500,``)),params:l,passes:h,script:f===`script`?t:null,width:typeof i.width==`number`?Math.max(280,Math.min(900,i.width)):null,texts:s}}function L(e){let n=Object.fromEntries(e.params.map(e=>[e.key,e.default]));return{id:E+e.id,label:e.name,menu:T,icon:e.icon,params:e.params,defaults:n,filter:(r,i)=>t(e,{...n,...r},i),...e.script!==null&&{script:e}}}var R=Object.assign({"./builtin/black-white-mixer.glsl":n,"./builtin/borders-shapes.glsl":r,"./builtin/channel-blur.glsl":i,"./builtin/color-balance.glsl":a,"./builtin/color-to-alpha.glsl":o,"./builtin/combined-adjustments.glsl":s,"./builtin/dream.glsl":c,"./builtin/effect-chain.js":l,"./builtin/flip.glsl":u,"./builtin/gradient-bars.glsl":d,"./builtin/gradient-grid.glsl":f,"./builtin/gradient-map.glsl":p,"./builtin/gradient.glsl":m,"./builtin/grid-checkerboard.glsl":h,"./builtin/grid-warp.js":g,"./builtin/halftone.glsl":_,"./builtin/hue-range.glsl":v,"./builtin/inner-shadow.glsl":y,"./builtin/line-art.glsl":b,"./builtin/ordered-dithering.glsl":x,"./builtin/trail.glsl":S,"./builtin/transparency.glsl":C,"./builtin/vignette.glsl":w}),z=e=>`./builtin/${e}.glsl`in R||`./builtin/${e}.js`in R;function B(){return Object.entries(R).flatMap(([e,t])=>{try{return[L(I(t))]}catch(t){return console.error(`[plugins] ${e}:`,t),[]}})}export{L as a,I as i,z as n,E as r,B as t};