/* paint-plugin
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
