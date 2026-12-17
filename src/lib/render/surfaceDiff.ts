// Layer: render (pixi). Finds where two surfaces differ, on the graphics
// card: one output pixel per 32×32 tile says whether anything in the tile
// differs, so only a tiny texture has to be read back.

import { Container, Geometry, GlProgram, Mesh, Shader, Sprite, type Application, type Texture } from 'pixi.js';
import type { Rect } from '../core/geometry';
import { createU8Texture } from './surfaceTexture';

const TILE = 32;

const VERT = `#version 300 es
in vec2 aPosition;
in vec2 aTile;
out vec2 vTile;
void main() {
	vTile = aTile;
	gl_Position = vec4(aPosition, 0.0, 1.0);
}`;

const FRAG = `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;
in vec2 vTile;
uniform sampler2D uA;
uniform sampler2D uB;
uniform float uHasB;
uniform vec2 uSize;
out vec4 finalColor;
void main() {
	ivec2 size = ivec2(uSize);
	ivec2 from = ivec2(floor(vTile)) * ${TILE};
	ivec2 to = min(from + ${TILE}, size);
	for (int y = from.y; y < to.y; y++) {
		for (int x = from.x; x < to.x; x++) {
			vec4 a = texelFetch(uA, ivec2(x, y), 0);
			vec4 b = uHasB > 0.5 ? texelFetch(uB, ivec2(x, y), 0) : vec4(0.0);
			if (a != b) { finalColor = vec4(1.0); return; }
		}
	}
	finalColor = vec4(0.0);
}`;

let program: GlProgram | null = null;

/** Bounding box (on tile borders, clipped to the surface) of every pixel in
 * which `a` differs from `b` — or from transparent when `b` is null. Null
 * when they are equal. Both must have the same size. */
export function diffRect(app: Application, a: Texture, b: Texture | null): Rect | null {
	const { width, height } = a;
	const cols = Math.ceil(width / TILE);
	const rows = Math.ceil(height / TILE);
	const target = createU8Texture(cols, rows);
	program ??= GlProgram.from({ vertex: VERT, fragment: FRAG, name: 'surface-diff' });
	const shader = new Shader({
		glProgram: program,
		resources: {
			uA: a.source,
			uB: (b ?? a).source,
			diffUniforms: {
				uHasB: { type: 'f32', value: b ? 1 : 0 },
				uSize: { type: 'vec2<f32>', value: new Float32Array([width, height]) }
			}
		}
	});
	const geometry = new Geometry({
		attributes: {
			aPosition: new Float32Array([-1, -1, 3, -1, -1, 3]),
			aTile: new Float32Array([0, 0, cols * 2, 0, 0, rows * 2])
		}
	});
	const mesh = new Mesh({ geometry, shader });
	const holder = new Container();
	holder.addChild(mesh);
	app.renderer.render({ container: holder, target, clear: true });
	holder.destroy({ children: true });
	geometry.destroy();
	shader.destroy();

	const probe = new Sprite(target);
	const { pixels } = app.renderer.extract.pixels({ target: probe, resolution: 1 });
	probe.destroy();
	target.destroy(true);

	let x0 = cols;
	let y0 = rows;
	let x1 = -1;
	let y1 = -1;
	for (let y = 0; y < rows; y++) {
		for (let x = 0; x < cols; x++) {
			if (!pixels[(y * cols + x) * 4 + 3]) continue;
			if (x < x0) x0 = x;
			if (x > x1) x1 = x;
			if (y < y0) y0 = y;
			y1 = y;
		}
	}
	if (x1 < 0) return null;
	const x = x0 * TILE;
	const y = y0 * TILE;
	return { x, y, width: Math.min(width, (x1 + 1) * TILE) - x, height: Math.min(height, (y1 + 1) * TILE) - y };
}
