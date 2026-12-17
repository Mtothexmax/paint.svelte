/* paint-plugin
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
