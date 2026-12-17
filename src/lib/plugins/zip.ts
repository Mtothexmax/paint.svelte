// Layer: plugins. Minimal ZIP reader for plugin packages: stored and deflated
// entries, no ZIP64 / encryption. Sizes are enforced while unpacking, never
// taken from the (untrusted) header alone.

const MAX_FILES = 128;
const MAX_TOTAL = 8 * 1024 * 1024;

type Bytes = Uint8Array<ArrayBuffer>;

async function inflate(data: Bytes, limit: number): Promise<Bytes> {
	const reader = new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
	const chunks: Uint8Array[] = [];
	let length = 0;
	for (;;) {
		const { done, value } = await reader.read();
		if (done) break;
		length += value.length;
		if (length > limit) {
			void reader.cancel();
			throw new Error('The unpacked plugin is larger than 8 MB.');
		}
		chunks.push(value);
	}
	const out = new Uint8Array(length);
	let at = 0;
	for (const c of chunks) {
		out.set(c, at);
		at += c.length;
	}
	return out;
}

/** All files of the archive by name (folders left out). */
export async function readZip(bytes: Bytes): Promise<Map<string, Bytes>> {
	const broken = () => new Error('This is not a valid plugin package (damaged ZIP file).');
	const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
	let end = -1;
	for (let i = bytes.length - 22; i >= 0 && i >= bytes.length - 22 - 0xffff; i--) {
		if (view.getUint32(i, true) === 0x06054b50) {
			end = i;
			break;
		}
	}
	if (end < 0) throw broken();
	const count = view.getUint16(end + 10, true);
	if (count > MAX_FILES) throw new Error(`Plugin packages may contain at most ${MAX_FILES} files.`);
	const files = new Map<string, Bytes>();
	const decoder = new TextDecoder();
	let total = 0;
	try {
		let at = view.getUint32(end + 16, true);
		for (let n = 0; n < count; n++) {
			if (view.getUint32(at, true) !== 0x02014b50) throw broken();
			const flags = view.getUint16(at + 8, true);
			const method = view.getUint16(at + 10, true);
			const packed = view.getUint32(at + 20, true);
			const nameLength = view.getUint16(at + 28, true);
			const extraLength = view.getUint16(at + 30, true);
			const commentLength = view.getUint16(at + 32, true);
			const local = view.getUint32(at + 42, true);
			const name = decoder.decode(bytes.subarray(at + 46, at + 46 + nameLength));
			at += 46 + nameLength + extraLength + commentLength;
			if (name.endsWith('/')) continue;
			if (flags & 1) throw new Error('Encrypted plugin packages are not supported.');
			if (files.has(name)) throw new Error(`The package contains ${name} twice.`);
			if (view.getUint32(local, true) !== 0x04034b50) throw broken();
			const start = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true);
			if (start + packed > bytes.length) throw broken();
			const raw = bytes.slice(start, start + packed);
			let data: Bytes;
			if (method === 0) data = raw;
			else if (method === 8) data = await inflate(raw, MAX_TOTAL - total);
			else throw new Error('The package uses an unsupported ZIP compression.');
			total += data.length;
			if (total > MAX_TOTAL) throw new Error('The unpacked plugin is larger than 8 MB.');
			files.set(name, data);
		}
	} catch (err) {
		// Offsets pointing outside the file / broken deflate data.
		if (err instanceof RangeError || err instanceof TypeError) throw broken();
		throw err;
	}
	return files;
}
