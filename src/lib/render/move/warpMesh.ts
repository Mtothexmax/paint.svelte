// Layer: render (pure maths). Photoshop-style "Warp" (Free Transform ▸
// Warp): the floating selection is mapped onto ONE bicubic Bézier patch
// whose 4×4 control net the user drags. The four corners lie on the patch;
// the twelve other points pull the surface like Bézier handles.
//
// Net layout: row-major, net[r * 4 + c], r = top → bottom, c = left → right.

import type { Point } from '../../core/geometry';

export type WarpNet = Point[]; // 16 points

/** Cubic Bernstein weights for t. */
function bern(t: number): [number, number, number, number] {
	const s = 1 - t;
	return [s * s * s, 3 * s * s * t, 3 * s * t * t, t * t * t];
}

/** Point of the patch at (u, v) ∈ [0,1]² (u → right, v → down). */
export function evalNet(net: WarpNet, u: number, v: number): Point {
	const bu = bern(u);
	const bv = bern(v);
	let x = 0;
	let y = 0;
	for (let r = 0; r < 4; r++) {
		for (let c = 0; c < 4; c++) {
			const w = bv[r] * bu[c];
			const p = net[r * 4 + c];
			x += w * p.x;
			y += w * p.y;
		}
	}
	return { x, y };
}

/** A flat net over the quad (tl, tr, br, bl): bilinear thirds. A Bézier
 * patch with these points is exactly the bilinear quad. */
export function netFromQuad(q: [Point, Point, Point, Point]): WarpNet {
	const [tl, tr, br, bl] = q;
	const net: WarpNet = [];
	for (let r = 0; r < 4; r++) {
		const v = r / 3;
		for (let c = 0; c < 4; c++) {
			const u = c / 3;
			const top = { x: tl.x + (tr.x - tl.x) * u, y: tl.y + (tr.y - tl.y) * u };
			const bot = { x: bl.x + (br.x - bl.x) * u, y: bl.y + (br.y - bl.y) * u };
			net.push({ x: top.x + (bot.x - top.x) * v, y: top.y + (bot.y - top.y) * v });
		}
	}
	return net;
}

export function translateNet(net: WarpNet, dx: number, dy: number): WarpNet {
	return net.map((p) => ({ x: p.x + dx, y: p.y + dy }));
}

/** Mesh vertex positions (n × n grid, row-major) of the patch, plus the
 * matching uvs and triangle indices. */
export function netMesh(net: WarpNet, n = 32): { positions: Float32Array; uvs: Float32Array; indices: Uint32Array } {
	const positions = new Float32Array(n * n * 2);
	const uvs = new Float32Array(n * n * 2);
	for (let j = 0; j < n; j++) {
		const v = j / (n - 1);
		for (let i = 0; i < n; i++) {
			const u = i / (n - 1);
			const p = evalNet(net, u, v);
			const k = (j * n + i) * 2;
			positions[k] = p.x;
			positions[k + 1] = p.y;
			uvs[k] = u;
			uvs[k + 1] = v;
		}
	}
	const indices = new Uint32Array((n - 1) * (n - 1) * 6);
	let t = 0;
	for (let j = 0; j < n - 1; j++) {
		for (let i = 0; i < n - 1; i++) {
			const a = j * n + i;
			const b = a + 1;
			const c = a + n;
			const d = c + 1;
			indices[t++] = a;
			indices[t++] = b;
			indices[t++] = d;
			indices[t++] = a;
			indices[t++] = d;
			indices[t++] = c;
		}
	}
	return { positions, uvs, indices };
}
