/* paint-plugin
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
