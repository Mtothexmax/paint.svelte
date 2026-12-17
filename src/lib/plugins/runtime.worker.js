// @ts-nocheck — plain script, never bundled or type-checked
// Layer: plugins. Loaded as TEXT (?raw) and started as a worker inside the
// sandboxed frame (sandbox.ts) — plain JavaScript, no imports. Provides the
// `paintDotJs` API, runs the plugin's code and its effects.
(() => {
	'use strict';
	let registered = [];
	const effects = new Map();

	const clamp = (v, min, max) => Math.max(min, Math.min(max, v));

	const pixels = {
		selectionBounds(mask, width, height) {
			if (!mask) return { x: 0, y: 0, width, height };
			let left = width;
			let top = height;
			let right = 0;
			let bottom = 0;
			for (let y = 0, i = 0; y < height; y++)
				for (let x = 0; x < width; x++, i++)
					if (mask[i]) {
						if (x < left) left = x;
						if (x >= right) right = x + 1;
						if (y < top) top = y;
						bottom = y + 1;
					}
			return right ? { x: left, y: top, width: right - left, height: bottom - top } : { x: 0, y: 0, width: 0, height: 0 };
		},
		/** Outside the image: the nearest edge pixel. */
		sample(source, width, height, x, y) {
			const i = (clamp(Math.round(y), 0, height - 1) * width + clamp(Math.round(x), 0, width - 1)) * 4;
			return [source[i], source[i + 1], source[i + 2], source[i + 3]];
		},
		/** Hue in degrees, saturation and value 0..1. */
		rgbToHsv(r, g, b) {
			const max = Math.max(r, g, b);
			const d = max - Math.min(r, g, b);
			let h = 0;
			if (d > 0) {
				if (max === r) h = (g - b) / d;
				else if (max === g) h = (b - r) / d + 2;
				else h = (r - g) / d + 4;
			}
			return [(h * 60 + 360) % 360, max === 0 ? 0 : d / max, max / 255];
		},
		hsvToRgb(h, s, v) {
			const channel = (n) => {
				const k = (n + (((h % 360) + 360) % 360) / 60) % 6;
				return Math.round((v - v * s * Math.max(0, Math.min(k, 4 - k, 1))) * 255);
			};
			return [channel(5), channel(3), channel(1)];
		},
		convolve(source, width, height, kernel, { divisor = 1, bias = 0, preserveAlpha = true } = {}) {
			const size = Math.sqrt(kernel.length);
			if (!Number.isInteger(size) || size % 2 !== 1 || size > 31 || !Number.isFinite(divisor) || divisor === 0)
				throw new Error('convolve() needs an odd square kernel (up to 31×31) and a divisor other than 0.');
			const out = new Uint8ClampedArray(source);
			const r = (size - 1) / 2;
			const channels = preserveAlpha ? 3 : 4;
			for (let y = 0; y < height; y++)
				for (let x = 0; x < width; x++)
					for (let c = 0; c < channels; c++) {
						let sum = 0;
						for (let ky = 0, k = 0; ky < size; ky++) {
							const row = clamp(y + ky - r, 0, height - 1) * width;
							for (let kx = 0; kx < size; kx++, k++) sum += source[(row + clamp(x + kx - r, 0, width - 1)) * 4 + c] * kernel[k];
						}
						out[(y * width + x) * 4 + c] = sum / divisor + bias;
					}
			return out;
		}
	};

	const missing = (what) =>
		new Proxy(
			{},
			{
				get() {
					throw new Error(`This plugin needs ${what}, which Paint.svelte does not offer.`);
				}
			}
		);

	self.paintDotJs = Object.freeze({
		apiVersion: 1,
		/** Lets a plugin tell the two apps apart. */
		host: 'paint.svelte',
		controls: Object.freeze({
			range: (key, label, min, max, defaultValue, step = 1, options = {}) => ({
				type: 'range',
				key,
				label,
				min,
				max,
				defaultValue,
				step,
				...options
			}),
			checkbox: (key, label, defaultValue = false) => ({ type: 'checkbox', key, label, defaultValue }),
			select: (key, label, defaultValue, choices) => ({ type: 'select', key, label, defaultValue, choices }),
			color: (key, label, defaultValue = '#000000') => ({ type: 'color', key, label, defaultValue }),
			text: (key, label, defaultValue = '') => ({ type: 'text', key, label, defaultValue })
		}),
		utils: Object.freeze({ clamp, clampByte: (v) => clamp(Math.round(v), 0, 255) }),
		pixels: Object.freeze(pixels),
		dialogs: missing('its own window'),
		effects: missing('access to other effects'),
		registerPlugin(definition) {
			registered.push(definition);
		}
	});

	// The one page feature effects commonly use: a canvas to draw on.
	self.document = Object.freeze({
		createElement(name) {
			if (String(name).toLowerCase() === 'canvas') return new OffscreenCanvas(300, 150);
			throw new Error('This plugin needs its own window, which Paint.svelte does not offer.');
		}
	});

	/** The plain description the app builds its menus and dialogs from. */
	function describe(definition) {
		const list = Array.isArray(definition.effects) ? definition.effects : [];
		return {
			fileTypes: Array.isArray(definition.fileTypes) ? definition.fileTypes.length : 0,
			effects: list.map((e) => {
				effects.set(e.id, e);
				const hasControls = Array.isArray(e.controls) && e.controls.length > 0;
				return {
					id: e.id,
					name: e.name,
					menu: e.menu,
					category: e.category && typeof e.category === 'object' ? e.category.name : e.category,
					icon: e.icon,
					controls: e.controls,
					ownWindow: typeof e.configure === 'function' && !hasControls,
					cpu: typeof e.render === 'function' || typeof e.renderPixel === 'function',
					shader: typeof e.shader === 'string' ? [e.shader] : e.shader
				};
			})
		};
	}

	function renderPixels(effect, source, destination, width, height, bounds, values) {
		for (let y = bounds.y; y < bounds.y + bounds.height; y++)
			for (let x = bounds.x, i = (y * width + bounds.x) * 4; x < bounds.x + bounds.width; x++, i += 4) {
				const out = effect.renderPixel({
					r: source[i],
					g: source[i + 1],
					b: source[i + 2],
					a: source[i + 3],
					x,
					y,
					width,
					height,
					values
				});
				if (!out || out.length !== 4) throw new Error('renderPixel() must return [red, green, blue, alpha].');
				destination[i] = out[0];
				destination[i + 1] = out[1];
				destination[i + 2] = out[2];
				destination[i + 3] = out[3];
			}
		return destination;
	}

	async function render({ effect: effectId, pixels: buffer, mask, width, height, values }) {
		const effect = effects.get(effectId);
		if (!effect) throw new Error('This effect no longer exists in the plugin.');
		const source = new Uint8ClampedArray(buffer);
		const destination = new Uint8ClampedArray(source);
		const selection = mask ? new Uint8Array(mask) : null;
		const selectionBounds = pixels.selectionBounds(selection, width, height);
		if (typeof effect.renderPixel === 'function')
			return renderPixels(effect, source, destination, width, height, selectionBounds, values);
		// May be async here; paint.js itself needs it synchronous.
		const result = (await effect.render({ source, destination, width, height, values, selection, selectionBounds })) ?? destination;
		const data = typeof ImageData !== 'undefined' && result instanceof ImageData ? result.data : result;
		if (!ArrayBuffer.isView(data) || data.length !== width * height * 4) throw new Error('render() returned an image of the wrong size.');
		return data;
	}

	async function handle(message) {
		if (message.type === 'load') {
			registered = [];
			// Global scope and sloppy mode, like the classic script it is written as.
			(0, eval)(`${message.source}\n//# sourceURL=plugin.js`);
			if (registered.length !== 1) throw new Error('plugin.js must call paintDotJs.registerPlugin() exactly once.');
			// JSON: only plain values leave the sandbox.
			return [JSON.stringify(describe(registered[0])), []];
		}
		const copy = new Uint8ClampedArray(await render(message));
		return [copy.buffer, [copy.buffer]];
	}

	self.onmessage = (event) => {
		self.onmessage = null;
		const port = event.ports[0];
		port.onmessage = async ({ data }) => {
			try {
				const [result, transfer] = await handle(data);
				port.postMessage({ id: data.id, result }, transfer);
			} catch (err) {
				port.postMessage({ id: data.id, error: String((err && err.message) || err).slice(0, 2000) });
			}
		};
	};
})();
