# Plugins

Plugins add effects and adjustments. A plugin is a `.paintjs` file: install it under **File ▸ Settings ▸ Plugins**, or drop it on the app.

The format is the one of [paint.js](https://github.com/LabyStudio/paintdotjs/tree/main/docs/plugin-api) (plugin API version 1), so one file can work in both apps. Paint.svelte adds one thing: a plugin may bring a **GPU shader**.

| | `renderPixel()` / `render()` | `shader` |
| --- | --- | --- |
| Runs on | the processor, in a sandboxed worker | the graphics card, in the app's own Pixi pipeline (WebGL 2) |
| Language | JavaScript | GLSL ES 3.00 |
| Works in paint.js | yes | no, it is ignored there |
| Live layer effect | no | yes |
| Good for | error diffusion, anything that needs the whole picture | everything that can be worked out per pixel |

An effect may offer both. Paint.svelte then uses the shader, and the JavaScript version where the shader does not compile. [examples/plugins/halftone](examples/plugins/halftone) does that.

## A plugin

```text
plugin.json
plugin.js
assets/icon.png   (optional)
```

```json
{
	"id": "example.warm",
	"name": "Warm",
	"version": "1.0.0",
	"apiVersion": 1,
	"author": "Your Name",
	"website": "https://example.com/",
	"description": "Makes a picture warmer.",
	"category": "Effects",
	"license": "MIT"
}
```

```js
const { range } = paintDotJs.controls;

paintDotJs.registerPlugin({
	effects: [
		{
			id: 'warm',
			name: 'Warm',
			menu: 'Adjustments',
			controls: [range('amount', 'Amount', 0, 100, 30)],

			// Graphics card (Paint.svelte)
			shader: `
				vec4 effect(vec2 p) {
					vec4 c = pixel(p);
					float k = u_amount / 255.0;
					return vec4(c.r + k, c.g, c.b - k, c.a);
				}`,

			// Processor (fallback here, and the version paint.js runs)
			renderPixel({ r, g, b, a, values }) {
				return [r + values.amount, g, b - values.amount, a];
			}
		}
	]
});
```

Pack the files (not the folder around them) into a ZIP and name it `warm.paintjs`.

## Shaders

Write a function `vec4 effect(vec2 p)`. Provided for you:

- `p` – position in pixels. The centre of the top left pixel is `(0.5, 0.5)`, y grows downwards.
- `pixel(p)` – the picture at a position, as red, green, blue, alpha from 0 to 1. Colours are not multiplied with alpha. Outside the picture you get the nearest edge pixel; between pixels it is interpolated.
- `uSize` – size of the picture in pixels.
- `u_<key>` – every control: `range` as `float`, `checkbox` as `0.0` or `1.0`, `select` as the position in the list (`0.0`, `1.0`, …), `color` as `vec3` from 0 to 1. Characters other than letters and digits become `_` (`dot-size` → `u_dot_size`). `text` controls are not available in shaders.

Return the new colour the same way. For several passes, give a list: `shader: [first, second]`; each pass reads the result of the one before (at most 8). The app limits the result to the selection.

If a shader does not compile and there is no JavaScript version, installing shows the compiler's message with the line number.

## What is available

- Controls: `range`, `checkbox`, `select`, `color`, `text`
- Menus: `menu: 'Effects'` or `'Adjustments'`, and `category` for the submenu
- Helpers: `paintDotJs.pixels` and `paintDotJs.utils`
- `render()` may also be `async`
- `document.createElement('canvas')` gives an off-screen canvas
- `paintDotJs.host` is `'paint.svelte'` here

Not available: effects with their own window (`configure`), file formats, and calling other effects. An effect that has both `configure` and `controls` is offered with its controls.

## Safety

JavaScript from a plugin runs in a worker inside a sandboxed frame with an origin of its own. It receives the pixels of the layer it changes and the current selection. It has no access to the page, to saved images, to files or to the network, and it is stopped when you cancel or when it takes longer than two minutes.

Shaders run in the app's own graphics context. They can only read the picture they are applied to, but a very heavy one can make the whole app stutter, so install shaders only from people you trust.
