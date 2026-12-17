import { BufferImageSource, type Filter } from 'pixi.js';
import { makeGlFilter } from '../shaders';
import type { CpuImage, EffectDefinition, EffectSettings } from '../types';

// Edit ▸ Paste Alpha: the image on the clipboard becomes the transparency of
// the layer, the layer keeps its colours. Where the pasted image does not
// reach, nothing changes.

const AUTO = 0;
const TRANSPARENCY = 2;
const FIT = 0;
const STRETCH = 1;

const FRAGMENT = `#version 300 es
precision highp float;
precision highp int;
in vec2 vTextureCoord;
out vec4 finalColor;
uniform vec4 uInputPixel;
uniform sampler2D uTexture;
uniform sampler2D uPasted;
uniform vec4 uArea;
uniform float uTransparency;
uniform float uInvert;
uniform float uKeep;

void main()
{
	vec2 p = vTextureCoord * uInputPixel.xy;
	vec4 c = texelFetch(uTexture, ivec2(p), 0);
	if (any(lessThan(p, uArea.xy)) || any(greaterThan(p, uArea.zw)))
	{
		finalColor = c;
		return;
	}
	vec4 m = texelFetch(uPasted, ivec2(p), 0);
	float a = uTransparency > 0.5 ? m.a : dot(m.rgb, vec3(0.299, 0.587, 0.114)) * m.a;
	if (uInvert > 0.5) a = 1.0 - a;
	vec3 rgb = c.a > 0.0 ? c.rgb / c.a : vec3(0.0);
	if (uKeep > 0.5) a *= c.a;
	finalColor = vec4(rgb * a, a);
}
`;

interface ClipboardImage {
	bitmap: ImageBitmap;
	origin: { x: number; y: number } | null;
}

/** The pasted image where it belongs on the canvas. */
interface Placed {
	/** Straight RGBA8 at document size. */
	pixels: ImageData;
	/** Left, top, right, bottom of the image on the canvas. */
	area: [number, number, number, number];
	hasTransparency: boolean;
}

/** One look at the clipboard per window: the layer pixels stay the same there. */
const images = new WeakMap<Uint8ClampedArray, ClipboardImage>();
const placements = new WeakMap<ClipboardImage, { place: number; placed: Placed }>();

function put({ bitmap, origin }: ClipboardImage, w: number, h: number, place: number): Placed {
	const scale = Math.min(w / bitmap.width, h / bitmap.height);
	const width = place === STRETCH ? w : place === FIT ? Math.max(1, Math.round(bitmap.width * scale)) : bitmap.width;
	const height = place === STRETCH ? h : place === FIT ? Math.max(1, Math.round(bitmap.height * scale)) : bitmap.height;
	// In its own size a copy made here goes back to where it came from.
	const own = place !== STRETCH && place !== FIT ? origin : null;
	const x = own?.x ?? Math.round((w - width) / 2);
	const y = own?.y ?? Math.round((h - height) / 2);

	const canvas = document.createElement('canvas');
	canvas.width = w;
	canvas.height = h;
	const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
	ctx.imageSmoothingQuality = 'high';
	ctx.drawImage(bitmap, x, y, width, height);
	const pixels = ctx.getImageData(0, 0, w, h);
	const area: Placed['area'] = [Math.max(0, x), Math.max(0, y), Math.min(w, x + width), Math.min(h, y + height)];
	let hasTransparency = false;
	for (let row = area[1]; row < area[3] && !hasTransparency; row++)
		for (let i = (row * w + area[0]) * 4 + 3, end = (row * w + area[2]) * 4; i < end; i += 4)
			if (pixels.data[i] < 255) {
				hasTransparency = true;
				break;
			}
	return { pixels, area, hasTransparency };
}

async function prepare({ pixels, width, height }: CpuImage, s: EffectSettings): Promise<Placed> {
	let image = images.get(pixels);
	if (!image) {
		const { clipboardImage } = await import('../../services/clipboardService');
		const found = await clipboardImage();
		if (!found) throw new Error('there is no image on the clipboard.');
		images.set(pixels, (image = found));
	}
	const last = placements.get(image);
	if (last?.place === s.place) return last.placed;
	const placed = put(image, width, height, s.place);
	placements.set(image, { place: s.place, placed });
	return placed;
}

function pasteAlphaFilter({ pixels, area, hasTransparency }: Placed, s: EffectSettings): Filter {
	const pasted = new BufferImageSource({
		resource: new Uint8Array(pixels.data.buffer),
		width: pixels.width,
		height: pixels.height,
		format: 'rgba8unorm',
		alphaMode: 'no-premultiply-alpha',
		scaleMode: 'nearest',
		autoGenerateMipmaps: false
	});
	const transparency = s.source === TRANSPARENCY || (s.source === AUTO && hasTransparency);
	const filter = makeGlFilter(
		FRAGMENT,
		{
			uArea: { value: [...area], type: 'vec4<f32>' },
			uTransparency: { value: transparency ? 1 : 0, type: 'f32' },
			uInvert: { value: s.invert, type: 'f32' },
			uKeep: { value: s.keep, type: 'f32' }
		},
		0,
		{ uPasted: pasted }
	);
	const destroy = filter.destroy.bind(filter);
	filter.destroy = () => {
		destroy();
		pasted.destroy();
	};
	return filter;
}

const definition: EffectDefinition = {
	label: 'Paste Alpha',
	icon: '🎭',
	unlisted: true,
	params: [
		{
			key: 'source',
			label: 'Use as alpha',
			kind: 'select',
			default: AUTO,
			options: [
				{ value: AUTO, label: 'Automatic', title: 'The transparency of the pasted image if it has any, otherwise its brightness' },
				{ value: 1, label: 'Brightness (white stays visible)' },
				{ value: TRANSPARENCY, label: 'Transparency' }
			]
		},
		{
			key: 'place',
			label: 'Size',
			kind: 'select',
			default: FIT,
			options: [
				{ value: FIT, label: 'Fit to the canvas' },
				{ value: STRETCH, label: 'Stretch to the canvas' },
				{ value: 2, label: 'Original size' }
			]
		},
		{ key: 'invert', label: 'Invert', kind: 'checkbox', default: 0 },
		{ key: 'keep', label: 'Keep transparent parts of the layer transparent', kind: 'checkbox', default: 1 }
	],
	prepare,
	filter: (s, _live, data) => (data ? pasteAlphaFilter(data as Placed, s) : [])
};

export default definition;
