// Layer: render (pixi). The brush tips beside the plain round one: what a
// single dab looks like, how dabs follow each other and how pen pressure acts
// on them. The ideas (paper grain that stays on the paper, marks that build up
// only to what the pressure allows, an airbrush that keeps adding, a broad nib
// held at a fixed angle) follow how natural-media painting programs work; the
// code and the numbers are our own.

import { CanvasSource, Texture } from 'pixi.js';

import type { BrushTip } from '../core/brushTip';
export type { BrushTip };

export interface TipStyle {
	/** Distance between dabs as a part of the size (at least 1 px). */
	spacing: number;
	/** 'max': a stroke builds up only to its strongest dab (going over it
	 * again does not darken it). 'add': dabs pile up like an airbrush. */
	build: 'max' | 'add';
	/** Each dab's strength (0..1) before pressure; below 1 for 'add'. */
	flow: number;
	/** How pressure p (0..1) scales the dab's size and its strength. */
	sizeByPressure: (p: number) => number;
	alphaByPressure: (p: number) => number;
	/** Paper grain through which the stroke shows (0 = none). */
	grain: number;
	/** Dabs turn with the stroke direction (bristles), or a random way. */
	turn: 'none' | 'direction' | 'random';
	/** How many different dabs to draw from (random ones). */
	variants: number;
	/** Hardness used for the dab instead of the slider (null: slider). */
	hardness: number | null;
}

const one = () => 1;

export const TIP_STYLES: Record<BrushTip, TipStyle> = {
	round: { spacing: 0, build: 'max', flow: 1, sizeByPressure: (p) => 0.06 + 0.94 * Math.pow(p, 1.5), alphaByPressure: one, grain: 0, turn: 'none', variants: 1, hardness: null },
	pencil: {
		spacing: 0.08,
		build: 'max',
		flow: 1,
		sizeByPressure: (p) => 0.5 + 0.5 * p,
		alphaByPressure: (p) => 0.12 + 0.88 * p,
		grain: 0.75,
		turn: 'random',
		variants: 4,
		hardness: 0.85
	},
	ink: {
		spacing: 0.05,
		build: 'max',
		flow: 1,
		sizeByPressure: (p) => 0.05 + 0.95 * Math.pow(p, 1.6),
		alphaByPressure: one,
		grain: 0,
		turn: 'none',
		variants: 1,
		hardness: 0.92
	},
	calligraphy: {
		spacing: 0.03,
		build: 'max',
		flow: 1,
		sizeByPressure: (p) => 0.25 + 0.75 * p,
		alphaByPressure: one,
		grain: 0,
		turn: 'none',
		variants: 1,
		hardness: 0.9
	},
	airbrush: {
		spacing: 0.06,
		build: 'add',
		flow: 0.1,
		sizeByPressure: one,
		alphaByPressure: (p) => 0.08 + 0.92 * p,
		grain: 0,
		turn: 'none',
		variants: 1,
		hardness: 0
	},
	charcoal: {
		spacing: 0.06,
		build: 'max',
		flow: 1,
		sizeByPressure: (p) => 0.5 + 0.5 * p,
		alphaByPressure: (p) => 0.15 + 0.85 * p,
		grain: 0.8,
		turn: 'random',
		variants: 6,
		hardness: 0.35
	},
	spray: {
		spacing: 0.3,
		build: 'add',
		flow: 1,
		sizeByPressure: one,
		alphaByPressure: (p) => 0.3 + 0.7 * p,
		grain: 0,
		turn: 'random',
		variants: 8,
		hardness: 1
	},
	bristle: {
		spacing: 0.04,
		build: 'max',
		flow: 1,
		sizeByPressure: (p) => 0.35 + 0.65 * p,
		alphaByPressure: (p) => 0.3 + 0.7 * p,
		grain: 0,
		turn: 'direction',
		variants: 1,
		hardness: 1
	}
};

/** A small, stable random number 0..1 for integers a, b. */
export function hash2(a: number, b: number): number {
	let h = Math.imul(a | 0, 0x27d4eb2d) ^ Math.imul(b | 0, 0x165667b1);
	h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
	h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
	return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function smooth(t: number): number {
	const c = Math.max(0, Math.min(1, t));
	return 1 - c * c * (3 - 2 * c);
}

/** Alpha 0..1 of a round dab of radius r at distance d (hardness 0..1). */
function disc(d: number, r: number, hardness: number): number {
	const core = r * hardness;
	const edge = Math.max(core + 0.75, r);
	if (d <= core) return 1;
	return smooth((d - core) / (edge - core));
}

/** Smooth 1-D value noise over a circle (period n). */
function ringNoise(angle: number, n: number, seed: number): number {
	const x = ((angle / (2 * Math.PI)) * n + n) % n;
	const i = Math.floor(x);
	const f = x - i;
	const a = hash2(i, seed);
	const b = hash2((i + 1) % n, seed);
	const u = f * f * (3 - 2 * f);
	return a + (b - a) * u;
}

/** The dab's alpha at (x, y) from its centre, radius r. */
function tipAlpha(tip: BrushTip, x: number, y: number, r: number, hardness: number, variant: number): number {
	const d = Math.hypot(x, y);
	switch (tip) {
		case 'calligraphy': {
			// A broad nib at 45°: an ellipse 1 : 0.18.
			const c = Math.SQRT1_2;
			const u = (x * c + y * c) / r;
			const v = (-x * c + y * c) / (r * 0.18);
			const e = Math.hypot(u, v);
			return disc(e * r, r, hardness);
		}
		case 'pencil': {
			const wobble = 1 + 0.12 * (ringNoise(Math.atan2(y, x), 9, variant) - 0.5);
			return disc(d, r * wobble, hardness);
		}
		case 'charcoal': {
			// Crumbling edge, and specks missing inside.
			const a = Math.atan2(y, x);
			const edge = r * (0.82 + 0.3 * (ringNoise(a, 7, variant) - 0.5) + 0.12 * (ringNoise(a, 23, variant + 50) - 0.5));
			const speck = hash2(Math.round(x * 1.3) + 1000 * variant, Math.round(y * 1.3)) < 0.07 ? 0.5 : 1;
			return disc(d, edge, hardness) * speck;
		}
		case 'spray':
			return 0; // drawn as dots, see sprayDots
		case 'bristle':
			return 0; // drawn as a row of hairs, see bristleRow
		default:
			return disc(d, r, hardness);
	}
}

const cache = new Map<string, Texture>();
/** The canvases behind the textures (for the menu previews, drawn on the CPU). */
const canvases = new Map<string, HTMLCanvasElement>();

function canvasFor(key: string, make: () => HTMLCanvasElement): HTMLCanvasElement {
	let c = canvases.get(key);
	if (!c) {
		c = make();
		canvases.set(key, c);
		if (canvases.size > 200) canvases.delete(canvases.keys().next().value!);
	}
	return c;
}

function remember(key: string, make: () => HTMLCanvasElement): Texture {
	let t = cache.get(key);
	if (t) return t;
	t = new Texture({ source: new CanvasSource({ resource: canvasFor(key, make) }) });
	cache.set(key, t);
	if (cache.size > 160) {
		const first = cache.keys().next().value;
		if (first) {
			cache.get(first)?.destroy(true);
			cache.delete(first);
		}
	}
	return t;
}

function canvasOf(dim: number, paint: (data: Uint8ClampedArray, dim: number) => void): HTMLCanvasElement {
	const c = document.createElement('canvas');
	c.width = dim;
	c.height = dim;
	const ctx = c.getContext('2d')!;
	const img = ctx.createImageData(dim, dim);
	paint(img.data, dim);
	ctx.putImageData(img, 0, 0);
	return c;
}

/** White dab texture (alpha = coverage) for a tip, centred, `size` px wide. */
export function tipTexture(tip: BrushTip, size: number, hardness: number, variant: number): Texture {
	const [key, make] = tipMaker(tip, size, hardness, variant);
	return remember(key, make);
}

function tipCanvas(tip: BrushTip, size: number, hardness: number, variant: number): HTMLCanvasElement {
	const [key, make] = tipMaker(tip, size, hardness, variant);
	return canvasFor(key, make);
}

function tipMaker(tip: BrushTip, size: number, hardness: number, variant: number): [string, () => HTMLCanvasElement] {
	const s = Math.max(1, Math.round(size));
	const h = TIP_STYLES[tip].hardness ?? hardness;
	const key = `${tip}_${s}_${h.toFixed(2)}_${variant}`;
	return [key, () => {
		const dim = s + 4;
		const r = s / 2;
		return canvasOf(dim, (data) => {
			const set = (x: number, y: number, a: number) => {
				if (x < 0 || y < 0 || x >= dim || y >= dim) return;
				const i = (y * dim + x) * 4;
				data[i] = data[i + 1] = data[i + 2] = 255;
				data[i + 3] = Math.max(data[i + 3], Math.round(255 * Math.max(0, Math.min(1, a))));
			};
			const c = dim / 2;
			if (tip === 'spray') {
				// Fine droplets, thicker towards the middle.
				const n = Math.max(6, Math.round(s * 1.2));
				for (let k = 0; k < n; k++) {
					const rr = r * Math.sqrt(hash2(k, variant * 7 + 1)) * (0.4 + 0.6 * hash2(k, variant * 7 + 2));
					const a = 2 * Math.PI * hash2(k, variant * 7 + 3);
					const x = Math.floor(c + rr * Math.cos(a));
					const y = Math.floor(c + rr * Math.sin(a));
					const strength = 0.35 + 0.65 * hash2(k, variant * 7 + 4);
					set(x, y, strength);
					if (s > 30 && hash2(k, variant * 7 + 5) < 0.25) set(x + 1, y, strength * 0.6);
				}
				return;
			}
			if (tip === 'bristle') {
				// A row of hairs across the stroke (along x); each keeps its place
				// and strength, so the stroke shows streaks.
				const hairs = Math.max(4, Math.round(s / 3));
				for (let k = 0; k < hairs; k++) {
					const pos = (k + 0.5) / hairs - 0.5 + (hash2(k, 31) - 0.5) / hairs;
					const hr = Math.max(1.5, (s / hairs) * (0.45 + 0.4 * hash2(k, 32)));
					const strength = 0.45 + 0.55 * hash2(k, 33);
					const hx = c + pos * s;
					const hy = c + (hash2(k, 34) - 0.5) * s * 0.25;
					for (let y = Math.floor(hy - hr - 1); y <= hy + hr + 1; y++)
						for (let x = Math.floor(hx - hr - 1); x <= hx + hr + 1; x++)
							set(x, y, strength * disc(Math.hypot(x + 0.5 - hx, y + 0.5 - hy), hr, 0.3));
				}
				return;
			}
			for (let y = 0; y < dim; y++)
				for (let x = 0; x < dim; x++) set(x, y, tipAlpha(tip, x + 0.5 - c, y + 0.5 - c, r, h, variant));
		});
	}];
}

/**
 * Paper: a tile whose alpha says how much of a stroke the paper REFUSES at
 * each spot (0 = takes all). Rendered with the 'erase' blend over the stroke,
 * in document space, so the grain stays on the paper wherever one paints.
 */
export function paperTexture(strength: number): Texture {
	return remember(`paper_${strength.toFixed(2)}`, () => paperCanvas(strength));
}

function paperCanvas(strength: number): HTMLCanvasElement {
	return canvasFor(`paper_${strength.toFixed(2)}`, () => {
		const dim = 256;
		// A few octaves of value noise that wrap around the tile.
		const noise = (x: number, y: number, period: number, seed: number) => {
			const fx = (x / dim) * period;
			const fy = (y / dim) * period;
			const ix = Math.floor(fx);
			const iy = Math.floor(fy);
			const tx = fx - ix;
			const ty = fy - iy;
			const ux = tx * tx * (3 - 2 * tx);
			const uy = ty * ty * (3 - 2 * ty);
			const v = (i: number, j: number) => hash2(((i % period) + period) % period + seed * 977, ((j % period) + period) % period);
			const a = v(ix, iy) + (v(ix + 1, iy) - v(ix, iy)) * ux;
			const b = v(ix, iy + 1) + (v(ix + 1, iy + 1) - v(ix, iy + 1)) * ux;
			return a + (b - a) * uy;
		};
		return canvasOf(dim, (data) => {
			for (let y = 0; y < dim; y++)
				for (let x = 0; x < dim; x++) {
					const g = 0.5 * noise(x, y, 128, 1) + 0.3 * noise(x, y, 64, 2) + 0.2 * noise(x, y, 32, 3);
					// The tooth: only the valleys of the paper refuse colour.
					const refuse = Math.max(0, Math.min(1, (0.62 - g) / 0.3)) * strength;
					const i = (y * dim + x) * 4;
					data[i] = data[i + 1] = data[i + 2] = 255;
					data[i + 3] = Math.round(255 * refuse);
				}
		});
	});
}

const pixelsOf = new WeakMap<HTMLCanvasElement, Uint8ClampedArray>();
function alphaOf(c: HTMLCanvasElement): Uint8ClampedArray {
	let d = pixelsOf.get(c);
	if (!d) {
		d = c.getContext('2d', { willReadFrequently: true })!.getImageData(0, 0, c.width, c.height).data;
		pixelsOf.set(c, d);
	}
	return d;
}

/**
 * A sample stroke of `tip` for the brush menu: a gentle S from left to right,
 * pressed lightly at the ends and fully in the middle, stamped the same way as
 * on the canvas (same dabs, spacing, build-up and paper), on the CPU. White on
 * transparent, as a PNG data URL, so CSS can colour it (mask-image).
 */
const previews = new Map<string, string>();

export function tipPreview(tip: BrushTip, width = 132, height = 30, size = 14): string {
	const key = `${tip}_${width}_${height}_${size}`;
	let url = previews.get(key);
	if (!url) {
		url = drawPreview(tip, width, height, size);
		previews.set(key, url);
	}
	return url;
}

function drawPreview(tip: BrushTip, width: number, height: number, size: number): string {
	const style = TIP_STYLES[tip];
	const out = new Float32Array(width * height);
	const step = Math.max(1, size * (style.spacing || 0.1));
	const seed = 4242;
	const pathAt = (t: number) => ({ x: 8 + t * (width - 16), y: height / 2 + Math.sin(t * Math.PI * 2) * (height / 2 - size / 2 - 1) * 0.8 });
	// Arc length, roughly, for even spacing.
	const pts = Array.from({ length: 201 }, (_, i) => pathAt(i / 200));
	let dab = 0;
	let carry = 0;
	for (let k = 0; k < pts.length - 1; k++) {
		const a = pts[k];
		const b = pts[k + 1];
		const len = Math.hypot(b.x - a.x, b.y - a.y);
		const angle = Math.atan2(b.y - a.y, b.x - a.x);
		let t = carry;
		for (; t <= len; t += step) {
			const f = t / len;
			const u = (k + f) / (pts.length - 1);
			const pressure = 0.15 + 0.85 * Math.sin(u * Math.PI);
			const i = dab++;
			const variant = style.variants > 1 ? Math.floor(hash2(seed, i) * style.variants) : 0;
			const src = tipCanvas(tip, size, 0.6, variant);
			const px = alphaOf(src);
			const dim = src.width;
			const scale = style.sizeByPressure(pressure);
			const strength = style.flow * style.alphaByPressure(pressure);
			const rot = style.turn === 'random' ? hash2(seed + 1, i) * Math.PI * 2 : style.turn === 'direction' ? angle + Math.PI / 2 : 0;
			const cos = Math.cos(-rot);
			const sin = Math.sin(-rot);
			const cx = a.x + (b.x - a.x) * f;
			const cy = a.y + (b.y - a.y) * f;
			const reach = (dim / 2) * scale * 1.42;
			for (let y = Math.max(0, Math.floor(cy - reach)); y <= Math.min(height - 1, Math.ceil(cy + reach)); y++)
				for (let x = Math.max(0, Math.floor(cx - reach)); x <= Math.min(width - 1, Math.ceil(cx + reach)); x++) {
					// Back into the dab's own pixels (turned and scaled).
					const dx = (x + 0.5 - cx) / scale;
					const dy = (y + 0.5 - cy) / scale;
					const sx = Math.floor(dx * cos - dy * sin + dim / 2);
					const sy = Math.floor(dx * sin + dy * cos + dim / 2);
					if (sx < 0 || sy < 0 || sx >= dim || sy >= dim) continue;
					const v = (px[(sy * dim + sx) * 4 + 3] / 255) * strength;
					const o = y * width + x;
					out[o] = style.build === 'max' ? Math.max(out[o], v) : out[o] + v * (1 - out[o]);
				}
		}
		carry = t - len;
	}
	const c = document.createElement('canvas');
	c.width = width;
	c.height = height;
	const ctx = c.getContext('2d')!;
	const img = ctx.createImageData(width, height);
	const paper = style.grain > 0 ? alphaOf(paperCanvas(style.grain)) : null;
	for (let i = 0; i < out.length; i++) {
		let a = out[i];
		if (paper) a *= 1 - paper[(((Math.floor(i / width) % 256) * 256 + (i % width) % 256) * 4) + 3] / 255;
		img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = 255;
		img.data[i * 4 + 3] = Math.round(255 * Math.min(1, a));
	}
	ctx.putImageData(img, 0, 0);
	return c.toDataURL();
}

/** Sample strokes for the exposure and warp brushes in the brush dropdown,
 * white on transparent like the tip previews (the menu tints them).
 * Exposure: a dim band, brightened where the S-curve passed. Warp: straight
 * lines, dragged along by the S-curve. */
export function modePreview(kind: 'exposure' | 'warp', width = 132, height = 30): string {
	const key = `mode_${kind}_${width}_${height}`;
	let url = previews.get(key);
	if (url) return url;
	const c = document.createElement('canvas');
	c.width = width;
	c.height = height;
	const g = c.getContext('2d')!;
	const curve = (x: number) => height / 2 + Math.sin(((x - 8) / (width - 16)) * Math.PI * 2) * (height / 2 - 6) * 0.8;
	if (kind === 'exposure') {
		// The picture underneath: a dim band with stripes.
		for (let x = 0; x < width; x += 6) {
			g.fillStyle = `rgba(255,255,255,${0.18 + 0.1 * ((x / 6) % 2)})`;
			g.fillRect(x, 3, 6, height - 6);
		}
		// Brightened along the stroke, soft at its edges.
		g.save();
		g.beginPath();
		g.rect(0, 3, width, height - 6);
		g.clip();
		g.lineCap = 'round';
		for (const [w, a] of [[16, 0.25], [12, 0.35], [8, 0.6]] as const) {
			g.strokeStyle = `rgba(255,255,255,${a})`;
			g.lineWidth = w;
			g.beginPath();
			for (let x = 8; x <= width - 8; x++) (x === 8 ? g.moveTo : g.lineTo).call(g, x, curve(x));
			g.stroke();
		}
		g.restore();
	} else {
		g.strokeStyle = '#fff';
		g.lineWidth = 1.4;
		for (let y0 = 3; y0 < height; y0 += 4.8) {
			g.beginPath();
			for (let x = 0; x <= width; x++) {
				const d = curve(x) - y0;
				const pull = 0.65 * Math.exp(-(d * d) / 60);
				const y = y0 + d * pull;
				(x === 0 ? g.moveTo : g.lineTo).call(g, x, y);
			}
			g.stroke();
		}
	}
	url = c.toDataURL();
	previews.set(key, url);
	return url;
}
