/* paint-plugin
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
