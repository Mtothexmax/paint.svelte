// Example plugin: a halftone screen, written twice.
//
// `shader` runs on the graphics card in Paint.svelte (live while you drag, and
// usable as a layer effect). `renderPixel` does the same on the processor: it
// is the fallback, and what paint.js uses, which ignores `shader`.
const { range, checkbox, color } = paintDotJs.controls;

paintDotJs.registerPlugin({
	workerSafe: true,
	effects: [
		{
			id: 'halftone',
			name: 'Halftone Screen',
			category: 'Stylize',
			controls: [
				range('size', 'Dot size', 3, 60, 10, 1),
				range('angle', 'Angle', 0, 90, 45, 1),
				color('ink', 'Ink', '#102040'),
				checkbox('paper', 'White paper', true)
			],

			shader: `
				vec4 effect(vec2 p) {
					float a = radians(u_angle);
					mat2 turn = mat2(cos(a), sin(a), -sin(a), cos(a));
					vec2 cell = (floor(turn * p / u_size) + 0.5) * u_size;
					vec2 center = transpose(turn) * cell;
					vec4 c = pixel(center);
					float dark = 1.0 - dot(c.rgb, vec3(0.299, 0.587, 0.114));
					float radius = sqrt(dark * c.a) * u_size * 0.71;
					float ink = clamp(radius - distance(p, center) + 0.5, 0.0, 1.0);
					return u_paper > 0.5
						? vec4(mix(vec3(1.0), u_ink, ink), 1.0)
						: vec4(u_ink, ink);
				}`,

			render({ source, destination, width, height, values, selectionBounds: s }) {
				const a = (values.angle * Math.PI) / 180;
				const cos = Math.cos(a);
				const sin = Math.sin(a);
				const ink = [1, 3, 5].map((i) => parseInt(values.ink.slice(i, i + 2), 16));
				const size = values.size;
				for (let y = s.y; y < s.y + s.height; y++)
					for (let x = s.x; x < s.x + s.width; x++) {
						const px = x + 0.5;
						const py = y + 0.5;
						const u = (Math.floor((cos * px - sin * py) / size) + 0.5) * size;
						const v = (Math.floor((sin * px + cos * py) / size) + 0.5) * size;
						const cx = cos * u + sin * v;
						const cy = -sin * u + cos * v;
						const [r, g, b, alpha] = paintDotJs.pixels.sample(source, width, height, cx - 0.5, cy - 0.5);
						const dark = 1 - (0.299 * r + 0.587 * g + 0.114 * b) / 255;
						const radius = Math.sqrt((dark * alpha) / 255) * size * 0.71;
						const k = paintDotJs.utils.clamp(radius - Math.hypot(px - cx, py - cy) + 0.5, 0, 1);
						const i = (y * width + x) * 4;
						for (let c = 0; c < 3; c++) destination[i + c] = values.paper ? 255 + (ink[c] - 255) * k : ink[c];
						destination[i + 3] = values.paper ? 255 : k * 255;
					}
			}
		}
	]
});
