// Layer: render (pixi). Gives the app's own effect shaders an input texture of
// exactly the picture's size.
//
// Pixi draws whatever a filter works on into a pooled texture whose sides are
// rounded up to powers of two: a 301x201 picture lies in the corner of a
// 512x256 texture. The effects take 0..1 for the picture. So their centre was
// off, and everything that looks past the right or bottom edge (blurs,
// distortions) found the empty rest of the texture instead of the edge.

import { FilterSystem, Texture, TexturePool, type Filter } from 'pixi.js';

const marked = new WeakSet<Filter>();

/** The filter gets a texture of exactly the picture's size (plus its padding). */
export function wantsExactInput<T extends Filter>(filter: T): T {
	marked.add(filter);
	return filter;
}

interface FilterData {
	filters: Filter[];
}
interface Patched {
	_globalFilterBindGroup: { setResource(resource: unknown, index: number): void };
	_setupFilterTextures(data: FilterData, ...rest: unknown[]): void;
	_applyFiltersToTexture(data: FilterData, clear: boolean): void;
}

let installed = false;

export function installPixiExactInput(): void {
	if (installed) return;
	installed = true;

	const pool = TexturePool as unknown as {
		getOptimalTexture: (w: number, h: number, resolution?: number, antialias?: boolean, mipmaps?: boolean) => Texture;
		returnTexture: (texture: Texture, resetStyle?: boolean) => void;
		createTexture: (w: number, h: number, antialias: boolean, mipmaps: boolean) => Texture;
		textureStyle: Texture['source']['style'];
	};
	const roundedUp = pool.getOptimalTexture;
	const giveBack = pool.returnTexture;

	/** The exact textures in use, and the ones free for the next pass. */
	const used = new Set<Texture>();
	let free: Texture[] = [];
	let exact = false;

	pool.getOptimalTexture = function (w, h, resolution = 1, antialias = false, mipmaps = false) {
		if (!exact || resolution !== 1 || mipmaps) return roundedUp.call(this, w, h, resolution, antialias, mipmaps);
		const width = Math.ceil(w - 1e-6);
		const height = Math.ceil(h - 1e-6);
		const i = free.findIndex(
			(t) => t.source.pixelWidth === width && t.source.pixelHeight === height && t.source.antialias === !!antialias
		);
		const texture = i >= 0 ? free.splice(i, 1)[0] : this.createTexture(width, height, !!antialias, false);
		used.add(texture);
		return texture;
	};
	pool.returnTexture = function (texture, resetStyle) {
		if (!used.delete(texture)) return giveBack.call(this, texture, resetStyle);
		if (resetStyle) texture.source.style = this.textureStyle;
		free.push(texture);
	};

	const proto = FilterSystem.prototype as unknown as Patched;
	for (const name of ['_setupFilterTextures', '_applyFiltersToTexture'] as const) {
		const original = proto[name] as (this: Patched, data: FilterData, ...rest: unknown[]) => void;
		proto[name] = function (this: Patched, data: FilterData, ...rest: unknown[]) {
			const before = exact;
			exact = data.filters.some((f) => marked.has(f));
			try {
				if (exact && name === '_setupFilterTextures') dropOld(this);
				original.call(this, data, ...rest);
			} finally {
				exact = before;
			}
		};
	}

	/** Keeps the two textures used last: a picture of another size needs its own. */
	function dropOld(system: Patched): void {
		if (free.length <= 2) return;
		// Pixi still holds on to the last input it drew.
		system._globalFilterBindGroup.setResource(Texture.EMPTY.source, 1);
		system._globalFilterBindGroup.setResource(Texture.EMPTY.source.style, 2);
		for (const t of free.slice(0, -2)) t.destroy(true);
		free = free.slice(-2);
	}
}
