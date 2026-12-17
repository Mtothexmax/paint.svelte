# Plugins

A plugin adds an effect to **Effects ▸ Plugins**. It is **one text file**. There are two kinds:

- **Shader** (`.glsl`): a few lines that describe the sliders, then a shader that runs on the graphics card. The app does the rest: the window with the sliders, live preview, undo, selections, and using it as a live layer effect. Enough for most effects, and the easiest to write.
- **Script** (`.js`): JavaScript with a part of the window for itself. It can show its own buttons, fields and drawings, put points on the picture to drag, calculate pixels or run other effects. See [Plugins with JavaScript](#plugins-with-javascript).

**Install:** drop the file on the app, or use **File ▸ Settings ▸ Plugins ▸ Install plugin…**. There you can also switch plugins off and remove them.

## Your first plugin: a shader

Save this as `warm.glsl` and drop it on the app:

```glsl
/* paint-plugin
{
	"id": "my-warm",
	"name": "Warm",
	"icon": "☀️",
	"author": "Your Name",
	"description": "Makes a picture warmer.",
	"controls": [
		{ "key": "amount", "label": "Amount", "type": "range", "min": 0, "max": 100, "default": 40 }
	]
}
*/

vec4 effect(vec2 p) {
	vec4 c = pixel(p);
	float k = u_amount / 400.0;
	return vec4(c.r + k, c.g, c.b - k, c.a);
}
```

The function `effect` is called for every pixel. It gets the position `p` and returns the new colour. To try a change, edit the file and drop it again: the same `id` replaces the old version.

The plugins that come with the app are made exactly like this. They are good examples to start from: [src/lib/plugins/builtin](src/lib/plugins/builtin). Give your copy its own `id`.

## The header

The file starts with `/* paint-plugin`, followed by JSON.

| Key | |
| --- | --- |
| `id` | Required. Small letters, digits, `.` and `-`. Must be different from every other plugin. |
| `name` | Required. The name in the menu. |
| `icon` | An emoji. |
| `version`, `author`, `license`, `website`, `description` | Shown in the settings. |
| `controls` | The sliders and fields, in order (at most 32). |
| `translations` | Texts in other languages, see [Translations](#translations) |
| `type` | `"script"` for a plugin with JavaScript |
| `width` | Only for scripts: width of the window, 280 to 900 (normally 380) |

### Controls

Every control has a `key` (letters and digits), a `label` and a `type`. In the shader its value is called `u_` + key.

| `type` | Settings | In the shader |
| --- | --- | --- |
| `range` | `min`, `max`, `step`, `default` | `float` |
| `angle` | `default` (a dial: 0 is up, 90 is right) | `float` in degrees; `direction(u_key)` gives the arrow |
| `checkbox` | `default`: `true` or `false` | `float`, `0.0` or `1.0` |
| `color` | `default`: `"#ff8800"` | `vec3`, red, green, blue from 0 to 1 |
| `select` | `options`: list of texts, `default`: position, starting at 0 | `float`, the position: `0.0`, `1.0`, … |

A control can be hidden until it is needed. This one shows only while the checkbox `fill` is on:

```json
{ "key": "second", "label": "Second color", "type": "color", "default": "#ffffff", "showWhen": { "key": "fill", "values": [1] } }
```

### Translations

The app is available in English and German. Write the plugin in English and add the other languages to the header, by the English text:

```json
"translations": {
	"de": { "Warm": "Warm machen", "Strength": "Stärke" }
}
```

This works for `name`, `description`, the labels and the options. A text without an entry stays as it is. In a script, `paint.text('Strength')` gives the same translation; with `paint.text('{0} points', 5)` the values are put in for `{0}`, `{1}`, …

## The shader

The language is GLSL ES 3.00 (WebGL 2). Leave out `#version`, `precision` and `main()`; the app adds them.

- Positions are in pixels. The centre of the top left pixel is `(0.5, 0.5)`, and y grows **downwards**.
- Colours are red, green, blue, alpha from 0 to 1, **not** multiplied with alpha.
- Write numbers with a point: `2.0`, not `2`.

| Provided | |
| --- | --- |
| `uSize` | `vec2`, size of the picture |
| `uSelection` | `vec4`, box around the selection: x, y, width, height. Without a selection, and in live layer effects, it is the whole picture. |
| `pixel(p)` | The colour at a position. Between pixels it is interpolated, outside you get the nearest edge pixel. |
| `pixelOrClear(p)` | The same, but transparent outside the picture. |
| `over(top, bottom)` | Lays one colour over another, with transparency. |
| `direction(degrees)` | The arrow (`vec2`, length 1) the needle of an `angle` control points along |
| `luma(rgb)` | Brightness from 0 to 1 |
| `rgb2hsv(rgb)`, `hsv2rgb(hsv)` | Hue, saturation, value, all from 0 to 1 |
| `random(p)` | A random number from 0 to 1 that is always the same for the same pixel |

Nothing outside the selection changes; you do not have to take care of that.

### Several passes

Some effects need more than one step, such as a fast blur: first across, then down. Separate the steps with a line `#pass`. Each step reads the result of the one before, and each needs its own `effect` function (at most 8 steps):

```glsl
vec4 effect(vec2 p) { /* first step */ return pixel(p); }
#pass
vec4 effect(vec2 p) { /* second step */ return pixel(p); }
```

[channel-blur.glsl](src/lib/plugins/builtin/channel-blur.glsl) works this way.

### When something is wrong

Installing checks the file. A mistake in the shader is shown with its line number in your file, for example `ERROR: 0:17: 'colour' : undeclared identifier`: look at line 17.

## Plugins with JavaScript

The file ends in `.js` and has up to three parts: the header with `"type": "script"`, a shader in a comment that starts with `/* shader` (only if you need one), and the script.

This plugin darkens everything around a point you drag on the picture. Save it as `spotlight.js` and drop it on the app:

```js
/* paint-plugin
{
	"id": "my-spotlight",
	"name": "Spotlight",
	"icon": "🔦",
	"author": "Your Name",
	"description": "Darkens everything around a point.",
	"type": "script",
	"controls": [
		{ "key": "radius", "label": "Radius", "type": "range", "min": 10, "max": 1000, "default": 200 }
	]
}
*/

/* shader
vec4 effect(vec2 p) {
	vec4 c = pixel(p);
	vec2 center = data(vec2(0.0)).xy;
	float light = 1.0 - smoothstep(0.5, 1.0, distance(p, center) / u_radius);
	return vec4(c.rgb * mix(0.2, 1.0, light), c.a);
}
*/

let x = paint.width / 2;
let y = paint.height / 2;

const button = document.createElement('button');
button.textContent = 'Back to the middle';
button.onclick = () => {
	x = paint.width / 2;
	y = paint.height / 2;
	update();
};
document.body.append(button);

function update() {
	paint.handles([{ x, y }], {
		onMove(index, to) {
			x = to.x;
			y = to.y;
			update();
		}
	});
	paint.shader({ width: 1, height: 1, values: [x, y, 0, 0] });
}
update();
```

### Your part of the window

The script runs in a small page of its own, below the controls from the header. Everything you put into `document.body` shows up in the window; its height follows the content. If you put nothing there, nothing is shown. Write it like any web page: elements, styles, a `<canvas>`, workers.

Buttons, fields and lists already look like those of the app. These classes help with the layout: `row` (side by side), `grow` (takes the remaining width), `card` (a box). Escape closes the window and Enter applies, also from your part.

The script starts when the window opens and is gone when it closes.

### Showing a result

Each of these replaces the result before. The app previews it at once and uses the newest one for **Apply**. As long as you have not called any of them, nothing happens to the picture.

| | |
| --- | --- |
| `paint.shader(table)` | Runs your shader. `table` is optional: `{ width, height, values }` with 4 numbers per cell, row by row, at most 1024 × 1024 cells. The shader reads a cell with `data(vec2(column, row))`, and `uDataSize` is the size. |
| `paint.run([{ effect, values }, …])` | Runs effects of the app one after another (at most 50). `effect` is an `id` from `paint.effects`; values you leave out are the normal ones. |
| `paint.pixels(imageData)` | Shows pixels you calculated yourself. The `ImageData` must be as large as the picture. |
| `paint.none()` | Shows the picture unchanged. |

When a control from the header changes, the shader runs again by itself. Results from `run` and `pixels` you have to update in `paint.on('change', …)`.

### Everything else

| | |
| --- | --- |
| `paint.width`, `paint.height` | Size of the picture |
| `paint.selection` | Box around the selection: `{ x, y, width, height }`, or `null` |
| `paint.values` | The values of the header's controls by `key`: numbers, `true`/`false` for a checkbox, `"#ff8800"` for a color |
| `paint.on('change', fn)` | `fn(values)` is called when someone changes one of them |
| `paint.on('reset', fn)` | `fn(values)` is called for the button "Reset all settings". Reset your own things there. |
| `paint.set(key, value)` | Changes one of them from the script |
| `await paint.image({ maxSize })` | The layer as `ImageData`. With `maxSize` you get a small version, for example for a preview of your own. |
| `paint.handles(points, { lines, onMove })` | Shows points on the picture to drag: `points` is a list of `{ x, y }`, `lines` a list of `[from, to]` positions in it. `onMove(index, { x, y }, done)` is called while dragging; call `paint.handles` again with the new points. |
| `paint.text(english, …values)` | The text in the app's language, from `translations` in the header |
| `paint.language` | `"en"` or `"de"` |
| `paint.effects` | The app's effects: `{ id, name, icon, menu, controls }` |
| `paint.controls(controls, values, onChange)` | Returns an element with sliders and fields for a list of controls (as in the header, or of an effect). It writes into `values` and then calls `onChange(key, value)`. |
| `paint.save(value)`, `paint.saved` | Keeps something for the next time, such as presets: anything that fits into JSON, at most 200,000 characters |

Mistakes are shown in the window, with the line in your file.

### What a script cannot do

It runs shut off from the app: no files, no other pictures, no stored data of the app, no internet. This also blocks images, fonts and libraries from the web: put what you need into the file (at most 200,000 characters). `eval` and frames inside your page are not available. Script plugins work only in their window, not as live layer effects.

## Limits

- A plugin only sees the layer it is used on. It has no access to files, other images or the internet.
- Loops in a shader cost time for every pixel. Keep them below a few hundred rounds, or the app may stutter on weak graphics cards.
- The app is built to keep plugins shut off, but no such protection is perfect. Install scripts only from people you trust.

## Included plugins

| Plugin | What it does |
| --- | --- |
| Black and White Mixer | Eight ways to black and white, with a tint |
| Borders and Shapes | Frames, ellipses, arcs, pie slices; solid, dashed, dotted |
| Channel Blur | Blurs red, green, blue or alpha on their own |
| Color Balance | Shifts shadows, midtones or highlights |
| Color to Alpha | Makes one colour transparent, with clean soft edges |
| Combined Adjustments | The most common adjustments in one window |
| Dithering (Ordered) | Few colours in a regular pattern |
| Dithering (Floyd-Steinberg) ¹ | Few colours with error diffusion |
| Dream | Soft glow |
| Effect Chain ² | Runs several effects one after another; chains can be saved |
| Flip | Mirrors the layer or the selection |
| Gradient | Linear, radial, square, conical; RGB or colour wheel |
| Gradient Bars, Gradient Grid | Patterns made of gradients |
| Gradient Map | Brightness becomes a three-colour gradient |
| Grid / Checkerboard | Lines or squares over the picture |
| Grid Warp ² | Bends the picture with a grid of points you drag |
| Halftone Screen | Printed dots |
| Hue / Saturation (Range) | Changes only some colours |
| Inner Shadow | Shadow inside an object's edges |
| Line Art to Transparent | Removes the paper of a drawing |
| Object Align ¹ | Moves the layer's content to the centre or an edge |
| Trail | Fading copies behind an object |
| Transparency | Fades a layer or puts a colour behind it |
| Vignette | Dark or coloured edges |

¹ These two do not fit into a shader. They run on the processor and are written in TypeScript in [src/lib/effects/plugins](src/lib/effects/plugins). Files there are part of the app; they cannot be installed.

² Plugins with JavaScript: [effect-chain.js](src/lib/plugins/builtin/effect-chain.js) builds its own window, [grid-warp.js](src/lib/plugins/builtin/grid-warp.js) uses points on the picture and a shader.

The ideas for many of them come from well-known Paint.NET plugins by BoltBait, pyrochild and 0penMax. The code here was written from scratch.
