// Layer: plugins. Runs plugin code cut off from the app.
//
// A hidden frame with `sandbox="allow-scripts"` has an origin of its own: no
// access to this page, its storage (the saved images!) or the desktop app's
// commands. Its content policy blocks every network request. The plugin runs
// in a worker inside that frame, so a slow or endless loop never blocks the
// app — removing the frame stops it at once.

import runtimeSource from './runtime.worker.js?raw';

const LOAD_TIMEOUT = 10_000;
const RENDER_TIMEOUT = 120_000;
/** An unused sandbox is closed after this time. */
const IDLE = 60_000;

const CSP = "default-src 'none'; script-src 'unsafe-inline' 'unsafe-eval' blob:; worker-src blob:";

// Only this small, fixed script runs in the frame itself.
const FRAME = `<!doctype html><meta http-equiv="Content-Security-Policy" content="${CSP}"><script>
onmessage = (e) => {
	onmessage = null;
	const [control, port] = e.ports;
	const fail = (m) => control.postMessage(String(m || 'The plugin sandbox could not start.'));
	try {
		const w = new Worker(URL.createObjectURL(new Blob([e.data], { type: 'text/javascript' })));
		w.onerror = (ev) => fail(ev.message);
		w.postMessage(null, [port]);
	} catch (err) { fail(err && err.message); }
};
</${'script'}>`;

interface Job {
	resolve: (value: unknown) => void;
	reject: (err: Error) => void;
	timer: ReturnType<typeof setTimeout>;
}

const abortError = (): Error => new DOMException('Aborted', 'AbortError');

/** One running plugin. */
class Sandbox {
	closed = false;
	/** Description the plugin registered (unchecked). */
	readonly ready: Promise<unknown>;
	private frame: HTMLIFrameElement;
	private port: MessagePort;
	private control: MessagePort;
	private jobs = new Map<number, Job>();
	private nextId = 1;

	constructor(source: string) {
		const data = new MessageChannel();
		const control = new MessageChannel();
		this.port = data.port1;
		this.port.onmessage = (e) => this.receive(e.data);
		this.control = control.port1;
		this.control.onmessage = (e) => this.close(new Error(String(e.data).slice(0, 2000)));
		const frame = document.createElement('iframe');
		frame.setAttribute('sandbox', 'allow-scripts');
		frame.setAttribute('aria-hidden', 'true');
		frame.tabIndex = -1;
		frame.style.display = 'none';
		frame.srcdoc = FRAME;
		frame.onload = () => {
			frame.onload = null;
			// '*': the sandboxed frame has no origin that could be named.
			frame.contentWindow?.postMessage(runtimeSource, '*', [control.port2, data.port2]);
		};
		this.frame = frame;
		document.body.appendChild(frame);
		this.ready = this.request({ type: 'load', source }, [], LOAD_TIMEOUT).then((json) => JSON.parse(String(json)));
		this.ready.catch((err) => this.close(err));
	}

	request(message: object, transfer: Transferable[], timeout: number): Promise<unknown> {
		if (this.closed) return Promise.reject(abortError());
		return new Promise((resolve, reject) => {
			const id = this.nextId++;
			const timer = setTimeout(() => this.close(new Error('The plugin took too long and was stopped.')), timeout);
			this.jobs.set(id, { resolve, reject, timer });
			this.port.postMessage({ ...message, id }, transfer);
		});
	}

	private receive(data: { id?: unknown; result?: unknown; error?: unknown } | null): void {
		const id = Number(data?.id);
		const job = this.jobs.get(id);
		if (!data || !job) return;
		this.jobs.delete(id);
		clearTimeout(job.timer);
		if (data.error !== undefined) job.reject(new Error(String(data.error).slice(0, 2000)));
		else job.resolve(data.result);
	}

	/** Stops the plugin, whatever it is doing. */
	close(reason: Error = abortError()): void {
		if (this.closed) return;
		this.closed = true;
		this.port.close();
		this.control.close();
		this.frame.remove();
		for (const job of this.jobs.values()) {
			clearTimeout(job.timer);
			job.reject(reason);
		}
		this.jobs.clear();
	}
}

/** Runs the plugin once and returns the description it registered. */
export async function describePlugin(source: string): Promise<unknown> {
	const box = new Sandbox(source);
	try {
		return await box.ready;
	} finally {
		box.close();
	}
}

/** Sandboxes kept open between renders (a slider drag renders many times). */
const open = new Map<string, { box: Sandbox; idle: ReturnType<typeof setTimeout> | undefined }>();

export function closePlugin(pluginId: string): void {
	const entry = open.get(pluginId);
	if (!entry) return;
	clearTimeout(entry.idle);
	open.delete(pluginId);
	entry.box.close();
}

export interface RenderInput {
	effect: string;
	pixels: Uint8ClampedArray;
	mask?: Uint8Array;
	width: number;
	height: number;
	values: Record<string, unknown>;
}

/** Runs one effect on a COPY of the pixels. Aborting stops the plugin. */
export async function renderInSandbox(
	pluginId: string,
	source: string,
	input: RenderInput,
	signal: AbortSignal
): Promise<Uint8ClampedArray> {
	if (signal.aborted) throw abortError();
	let entry = open.get(pluginId);
	if (!entry || entry.box.closed) {
		entry = { box: new Sandbox(source), idle: undefined };
		open.set(pluginId, entry);
	}
	const { box } = entry;
	clearTimeout(entry.idle);
	const onAbort = () => box.close();
	signal.addEventListener('abort', onAbort, { once: true });
	try {
		await box.ready;
		const { effect, width, height, values } = input;
		const pixels = input.pixels.slice().buffer;
		const mask = input.mask?.slice().buffer;
		const message = { type: 'render', effect, width, height, values, pixels, mask };
		const result = await box.request(message, mask ? [pixels, mask] : [pixels], RENDER_TIMEOUT);
		if (!(result instanceof ArrayBuffer) || result.byteLength !== width * height * 4)
			throw new Error('The plugin returned an image of the wrong size.');
		return new Uint8ClampedArray(result);
	} finally {
		signal.removeEventListener('abort', onAbort);
		if (!box.closed) {
			clearTimeout(entry.idle);
			entry.idle = setTimeout(() => closePlugin(pluginId), IDLE);
		} else if (open.get(pluginId) === entry) open.delete(pluginId);
	}
}
