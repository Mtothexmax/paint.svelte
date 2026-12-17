# Plugins

A plugin adds an effect to **Effects ▸ Plugins**. It is **one text file** ending in `.glsl`: a few lines that describe the sliders, then a shader that runs on the graphics card. The app does the rest: the window with the sliders, live preview, undo, selections, and using it as a live layer effect.

**Install:** drop the file on the app, or use **File ▸ Settings ▸ Plugins ▸ Install plugin…**. There you can also switch plugins off and remove them.

## Your first plugin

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

## Limits

- A plugin only sees the layer it is used on. It has no access to files, other images or the internet.
- It works pixel by pixel. Things where each pixel depends on the one before it, or that need a window of their own, are not possible.
- Loops cost time for every pixel. Keep them below a few hundred rounds, or the app may stutter on weak graphics cards.

## Included plugins

| Plugin | What it does |
| --- | --- |
| Black and White Mixer | Eight ways to black and white, with a tint |
| Borders and Shapes | Frames, ellipses, arcs, pie slices; solid, dashed, dotted |
| Channel Blur | Blurs red, green, blue or alpha on their own |
| Color Balance | Shifts shadows, midtones or highlights |
| Combined Adjustments | The most common adjustments in one window |
| Dithering (Ordered) | Few colours in a regular pattern |
| Dithering (Floyd-Steinberg) ¹ | Few colours with error diffusion |
| Dream | Soft glow |
| Flip | Mirrors the layer or the selection |
| Gradient | Linear, radial, square, conical; RGB or colour wheel |
| Gradient Bars, Gradient Grid | Patterns made of gradients |
| Gradient Map | Brightness becomes a three-colour gradient |
| Grid / Checkerboard | Lines or squares over the picture |
| Halftone Screen | Printed dots |
| Hue / Saturation (Range) | Changes only some colours |
| Inner Shadow | Shadow inside an object's edges |
| Line Art to Transparent | Removes the paper of a drawing |
| Object Align ¹ | Moves the layer's content to the centre or an edge |
| Trail | Fading copies behind an object |
| Transparency | Fades a layer or puts a colour behind it |
| Vignette | Dark or coloured edges |

¹ These two do not fit into a shader. They run on the processor and are written in TypeScript in [src/lib/effects/plugins](src/lib/effects/plugins). Files there are part of the app; they cannot be installed.

The ideas for many of them come from well-known Paint.NET plugins by BoltBait, pyrochild and 0penMax. The code here was written from scratch.
