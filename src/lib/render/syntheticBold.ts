// Layer: render. Makes "Bold" visible for every font. The browser thickens a
// regular face by itself, but not a family whose only face already counts as
// bold (Arial Black, Segoe UI Semibold, …): there bold and normal text come
// out pixel-identical. That is measured here, and such text gets an outline
// in the text colour on top of its fill.

import { writable } from 'svelte/store';

/** Outline width relative to the font size. */
const STROKE_EM = 1 / 20;
const SAMPLE = 'Hamburg 123 ΑΩ ←★';

/** Bumped when font data was activated: everything measured before is stale. */
export const fontsVersion = writable(0);
const cache = new Map<string, boolean>();
fontsVersion.subscribe(() => cache.clear());

export function notifyFontsChanged(): void {
	fontsVersion.update((v) => v + 1);
}

/** Total glyph coverage of the sample in the given weight. */
function inkOf(family: string, weight: string, italic: boolean): number {
	const canvas = document.createElement('canvas');
	canvas.width = 640;
	canvas.height = 64;
	const ctx = canvas.getContext('2d', { willReadFrequently: true });
	if (!ctx) return 0;
	ctx.font = `${italic ? 'italic ' : ''}${weight} 32px "${family}", sans-serif`;
	ctx.fillText(SAMPLE, 8, 44);
	const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
	let sum = 0;
	for (let i = 3; i < data.length; i += 4) sum += data[i];
	return sum;
}

/** Outline width in px that bold text needs at `size`, 0 when the browser
 * already draws the family visibly bolder. */
export function syntheticBoldStroke(family: string, size: number, bold: boolean, italic: boolean): number {
	if (!bold || typeof document === 'undefined') return 0;
	const key = `${family}|${italic ? 'i' : ''}`;
	let needed = cache.get(key);
	if (needed === undefined) {
		try {
			const normal = inkOf(family, 'normal', italic);
			needed = normal > 0 && inkOf(family, 'bold', italic) < normal * 1.04;
		} catch {
			needed = false;
		}
		cache.set(key, needed);
	}
	return needed ? size * STROKE_EM : 0;
}
