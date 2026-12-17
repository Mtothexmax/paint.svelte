import type { CpuImage, EffectDefinition } from '../types';

// Moves everything visible on the layer to a place on the canvas. Finding the
// object's bounds means looking at every pixel, so this runs on the processor
// (a single pass, a few milliseconds).
const PLACES: [label: string, x: number | null, y: number | null][] = [
	['Center', 0.5, 0.5],
	['Center horizontally', 0.5, null],
	['Center vertically', null, 0.5],
	['Left', 0, null],
	['Right', 1, null],
	['Top', null, 0],
	['Bottom', null, 1],
	['Top left', 0, 0],
	['Top right', 1, 0],
	['Bottom left', 0, 1],
	['Bottom right', 1, 1]
];

function align({ pixels, width, height }: CpuImage, place: number): Uint8ClampedArray {
	const src = new Uint32Array(pixels.buffer, pixels.byteOffset, width * height);
	let left = width;
	let right = -1;
	let top = height;
	let bottom = -1;
	for (let y = 0; y < height; y++)
		for (let x = 0; x < width; x++) {
			if (!pixels[(y * width + x) * 4 + 3]) continue;
			if (x < left) left = x;
			if (x > right) right = x;
			if (y < top) top = y;
			bottom = y;
		}
	if (right < 0) return pixels.slice();
	const [, px, py] = PLACES[place] ?? PLACES[0];
	const toX = px === null ? left : Math.round((width - 1 - right + left) * px);
	const toY = py === null ? top : Math.round((height - 1 - bottom + top) * py);
	const out = new Uint32Array(width * height);
	for (let y = top; y <= bottom; y++) {
		const row = y * width;
		out.set(src.subarray(row + left, row + right + 1), (y - top + toY) * width + toX);
	}
	return new Uint8ClampedArray(out.buffer);
}

const definition: EffectDefinition = {
	label: 'Object Align',
	icon: '🎯',
	params: [
		{ key: 'place', label: 'Place', kind: 'select', default: 0, options: PLACES.map(([label], value) => ({ value, label })) }
	],
	filter: () => [],
	compute: async (input, settings) => align(input, settings.place)
};

export default definition;
