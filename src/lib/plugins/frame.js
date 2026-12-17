// @ts-nocheck
// Layer: plugins. Runs inside a script plugin's own sandboxed page (see
// session.ts) and offers it the `paint` object. Plain JavaScript: the file is
// put into that page as text. Guide: PLUGINS.md.
(() => {
	// WebRTC is not covered by the page's content policy everywhere, so it is
	// removed. A page inside this one would have it again, therefore none can be
	// made: the content policy sends all markup through this check, and frames
	// that appear some other way are taken out at once.
	for (const name of ['RTCPeerConnection', 'webkitRTCPeerConnection', 'WebTransport', 'XSLTProcessor']) delete window[name];
	window.trustedTypes?.createPolicy('default', {
		createHTML(markup, _type, sink) {
			if (/srcdoc/i.test(sink) || /frame|srcdoc|<!/i.test(markup)) throw new TypeError('Plugins cannot use frames.');
			return markup;
		},
		createScriptURL: (url) => (url.startsWith('blob:') ? url : null)
	});
	const FRAMES = 'iframe, frame, object, embed';
	new MutationObserver((changes) => {
		for (const { addedNodes } of changes)
			for (const node of addedNodes) {
				if (node.matches?.(FRAMES)) node.remove();
				node.querySelectorAll?.(FRAMES).forEach((f) => f.remove());
			}
	}).observe(document, { childList: true, subtree: true });

	let port = null;
	const send = (message, transfer) => port?.postMessage(message, transfer ?? []);
	const listeners = { change: new Set(), reset: new Set() };
	const emit = (name) => listeners[name].forEach((fn) => fn(paint.values));
	const waiting = new Map();
	let nextId = 1;
	let onMove = null;
	let texts = {};

	const fail = (error) => send({ t: 'error', message: String(error?.message ?? error).slice(0, 2000) });
	addEventListener('error', (e) => fail(`${e.message}${e.lineno ? ` (line ${e.lineno})` : ''}`));
	addEventListener('unhandledrejection', (e) => fail(e.reason));

	const paint = {
		width: 0,
		height: 0,
		selection: null,
		values: {},
		effects: [],
		saved: null,
		language: 'en',

		/** The text in the app's language, from "translations" in the header. */
		text(english, ...values) {
			const found = Object.hasOwn(texts, english) ? texts[english] : english;
			return found.replace(/\{(\d+)\}/g, (all, i) => (i in values ? values[i] : all));
		},

		on(name, fn) {
			if (!listeners[name]) throw new Error(`paint.on: there is no "${name}" (only "change" and "reset").`);
			listeners[name].add(fn);
		},
		set(key, value) {
			if (!(key in paint.values)) throw new Error(`paint.set: there is no control "${key}".`);
			paint.values[key] = value;
			send({ t: 'set', key, value });
		},

		// What the picture shows. Each call replaces the one before.
		shader(data) {
			const values = data && Float32Array.from(data.values);
			if (data && values.length !== data.width * data.height * 4)
				throw new Error(`paint.shader: ${data.width} × ${data.height} cells need ${data.width * data.height * 4} numbers, not ${values.length}.`);
			send({ t: 'shader', data: data && { width: data.width, height: data.height, values } }, values ? [values.buffer] : []);
		},
		run(steps) {
			send({ t: 'run', steps: steps.map((s) => ({ effect: String(s.effect), values: { ...s.values } })) });
		},
		pixels(image) {
			const data = new Uint8ClampedArray(image.data);
			send({ t: 'pixels', width: image.width, height: image.height, data }, [data.buffer]);
		},
		none() {
			send({ t: 'none' });
		},

		image({ maxSize = 0 } = {}) {
			return new Promise((resolve, reject) => {
				const id = nextId++;
				waiting.set(id, { resolve, reject });
				send({ t: 'image', id, maxSize });
			});
		},

		handles(points, options = {}) {
			onMove = options.onMove ?? null;
			send({
				t: 'handles',
				points: points.map((p) => [Number(p.x), Number(p.y)]),
				lines: (options.lines ?? []).map(([a, b]) => [a, b])
			});
		},

		save(value) {
			paint.saved = value;
			send({ t: 'save', json: JSON.stringify(value) });
		},

		controls(list, values, onChange) {
			const box = document.createElement('div');
			box.className = 'controls';
			const rows = list.map((c) => {
				const row = document.createElement('label');
				row.className = `control ${c.type}`;
				const name = document.createElement('span');
				name.textContent = c.label ?? c.key;
				const changed = (value) => {
					values[c.key] = value;
					arrange();
					onChange?.(c.key, value);
				};
				let parts;
				if (c.type === 'checkbox') {
					const input = make('input', { type: 'checkbox', checked: !!values[c.key] });
					input.onchange = () => changed(input.checked);
					parts = [input, name];
				} else if (c.type === 'color') {
					const input = make('input', { type: 'color', value: values[c.key] });
					input.oninput = () => changed(input.value);
					parts = [name, input];
				} else if (c.type === 'select') {
					const input = make('select', {});
					c.options.forEach((o, i) => input.add(new Option(o.label ?? o, String(o.value ?? i))));
					input.value = String(values[c.key]);
					input.onchange = () => changed(Number(input.value));
					parts = [name, input];
				} else {
					const limits = { min: c.min ?? 0, max: c.max ?? (c.type === 'angle' ? 360 : 100), step: c.step ?? 1 };
					const slider = make('input', { type: 'range', ...limits, value: values[c.key] });
					const number = make('input', { type: 'number', ...limits, value: values[c.key], ariaLabel: name.textContent });
					slider.oninput = () => {
						number.value = slider.value;
						changed(Number(slider.value));
					};
					number.onchange = () => {
						const v = Number(number.value);
						slider.value = String(Number.isFinite(v) ? v : values[c.key]);
						number.value = slider.value;
						changed(Number(slider.value));
					};
					parts = [name, slider, number];
				}
				row.append(...parts);
				box.append(row);
				return { c, row };
			});
			function arrange() {
				for (const { c, row } of rows) row.hidden = !!c.showWhen && !c.showWhen.values.includes(Number(values[c.showWhen.key]));
			}
			arrange();
			return box;
		}
	};

	function make(tag, properties) {
		return Object.assign(document.createElement(tag), properties);
	}

	function receive({ data }) {
		if (data.t === 'values') {
			Object.assign(paint.values, data.values);
			emit('change');
		} else if (data.t === 'reset') {
			Object.assign(paint.values, data.values);
			emit('reset');
		} else if (data.t === 'move') {
			try {
				onMove?.(data.index, { x: data.x, y: data.y }, data.done);
			} finally {
				send({ t: 'moved' });
			}
		} else if (data.t === 'image') {
			const job = waiting.get(data.id);
			waiting.delete(data.id);
			if (data.error) job?.reject(new Error(data.error));
			else job?.resolve(new ImageData(data.pixels, data.width, data.height));
		}
	}

	addEventListener('message', function start(e) {
		if (e.source !== parent || !e.ports[0]) return;
		removeEventListener('message', start);
		let { source, init } = e.data;
		port = e.ports[0];
		({ texts, ...init } = init);
		Object.assign(paint, init);
		window.paint = paint;
		port.onmessage = receive;

		// The page is as high as its content; an empty one takes no room.
		let last = -1;
		const measure = () => {
			const height = document.body.childElementCount || document.body.textContent.trim() ? Math.ceil(document.body.getBoundingClientRect().height) : 0;
			if (height !== last) send({ t: 'size', height: (last = height) });
		};
		new ResizeObserver(measure).observe(document.body);
		new MutationObserver(measure).observe(document.body, { childList: true, subtree: true, characterData: true });

		addEventListener('keydown', (k) => {
			if (k.defaultPrevented || k.ctrlKey || k.altKey || k.metaKey) return;
			if (k.key === 'Escape' || (k.key === 'Enter' && !k.target.closest?.('button, select, textarea, input:not([type=range], [type=checkbox])')))
				send({ t: 'key', key: k.key });
		});

		// Loaded as a file of its own, so error messages have the right lines.
		const script = document.createElement('script');
		script.src = URL.createObjectURL(new Blob([source], { type: 'text/javascript' }));
		script.onload = () => {
			script.remove();
			measure();
			send({ t: 'ready' });
		};
		document.head.append(script);
	});
})();
