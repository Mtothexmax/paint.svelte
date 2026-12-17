// Layer: core (framework-free). Paint.NET's own .pdn format:
//   "PDN3", a 3-byte header length, an XML header, the bytes 0 1, the
//   document as a .NET binary-serialised object graph (MS-NRBF), then the
//   pixels of each layer as gzip chunks of BGRA.
// The reader walks any NRBF graph and picks out what we need; the writer
// emits exactly the objects Paint.NET expects. Layers are bottom first.

import { m as msg } from '../../i18n';
import { compress, decompress } from './compress';

export interface PdnLayer {
	name: string;
	visible: boolean;
	/** 0–255 */
	opacity: number;
	/** Index into PDN_BLEND_OPS. */
	blend: number;
	/** Straight RGBA, document-sized. */
	pixels: Uint8ClampedArray<ArrayBuffer>;
}

export interface PdnImage {
	width: number;
	height: number;
	layers: PdnLayer[];
}

/** Paint.NET's blend classes in the order of its LayerBlendMode values. */
export const PDN_BLEND_OPS = [
	'Normal', 'Multiply', 'Additive', 'ColorBurn', 'ColorDodge', 'Reflect', 'Glow',
	'Overlay', 'Difference', 'Negation', 'Lighten', 'Darken', 'Screen', 'Xor'
] as const;
const blendClass = (i: number) => `PaintDotNet.UserBlendOps+${PDN_BLEND_OPS[i] ?? 'Normal'}BlendOp`;

type Bytes = Uint8Array<ArrayBuffer>;

// --- NRBF reading -----------------------------------------------------------

class Ref {
	constructor(readonly id: number) {}
}
interface Obj {
	cls: string;
	members: Record<string, Value>;
}
type Value = number | string | boolean | null | Ref | Obj | Value[] | Uint8Array;
interface ClassInfo {
	name: string;
	members: string[];
	/** [BinaryType, primitive type] per member. */
	types: [number, number][];
}

const BOOL = 1, BYTE = 2, INT32 = 8, INT64 = 9;

class NrbfReader {
	private readonly view: DataView;
	private readonly classes = new Map<number, ClassInfo>();
	readonly objects = new Map<number, Value>();
	pos = 0;
	private root = 0;

	constructor(private readonly bytes: Uint8Array) {
		this.view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
	}

	/** Reads the whole graph; `pos` is then right behind it. */
	read(): Obj {
		while (this.record() !== END);
		return this.object(new Ref(this.root));
	}

	resolve(v: Value | undefined): Value {
		return v instanceof Ref ? (this.objects.get(v.id) ?? null) : (v ?? null);
	}

	object(v: Value | undefined): Obj {
		const o = this.resolve(v);
		if (!o || typeof o !== 'object' || !('members' in o)) throw new Error(msg.damaged_pdn_structure());
		return o as Obj;
	}

	private u8(): number {
		return this.bytes[this.pos++] ?? fail();
	}
	private i32(): number {
		const v = this.view.getInt32(this.pos, true);
		this.pos += 4;
		return v;
	}
	private str(): string {
		let len = 0;
		for (let shift = 0; ; shift += 7) {
			const c = this.u8();
			len |= (c & 127) << shift;
			if (c < 128) break;
			if (shift > 28) fail();
		}
		const s = new TextDecoder().decode(this.bytes.subarray(this.pos, this.pos + len));
		this.pos += len;
		return s;
	}

	private primitive(type: number): Value {
		const at = this.pos;
		const size = [0, 1, 1, 0, 0, 0, 8, 2, 4, 8, 1, 4, 8, 8, 2, 4, 8][type] ?? 0;
		if (type === 5 || type === 18) return this.str(); // Decimal, String
		if (type === 3) {
			// Char: one UTF-8 character
			const c = this.bytes[at];
			this.pos += c < 0x80 ? 1 : c < 0xe0 ? 2 : 3;
			return new TextDecoder().decode(this.bytes.subarray(at, this.pos));
		}
		if (!size) return type === 17 ? null : fail();
		this.pos += size;
		const v = this.view;
		switch (type) {
			case BOOL: return v.getUint8(at) !== 0;
			case BYTE: return v.getUint8(at);
			case 6: return v.getFloat64(at, true);
			case 7: return v.getInt16(at, true);
			case INT32: return v.getInt32(at, true);
			case 10: return v.getInt8(at);
			case 11: return v.getFloat32(at, true);
			case 14: return v.getUint16(at, true);
			case 15: return v.getUint32(at, true);
			case 16: return Number(v.getBigUint64(at, true));
			default: return Number(v.getBigInt64(at, true)); // Int64, TimeSpan, DateTime
		}
	}

	/** The extra type info that follows a BinaryType; returns the primitive. */
	private typeInfo(binary: number): number {
		if (binary === 0 || binary === 7) return this.u8();
		if (binary === 3) this.str();
		else if (binary === 4) {
			this.str();
			this.i32();
		}
		return 0;
	}

	private classInfo(typed: boolean): ClassInfo {
		const name = this.str();
		const n = this.i32();
		if (n < 0 || n > 10000) fail();
		const members = Array.from({ length: n }, () => this.str());
		if (!typed) return fail(); // would need the .NET type itself
		const binary = Array.from({ length: n }, () => this.u8());
		return { name, members, types: binary.map((b) => [b, this.typeInfo(b)]) };
	}

	private instance(id: number, info: ClassInfo): Obj {
		const o: Obj = { cls: info.name, members: {} };
		this.objects.set(id, o);
		info.members.forEach((m, i) => {
			const [binary, prim] = info.types[i];
			o.members[m] = binary === 0 ? this.primitive(prim) : this.value();
		});
		return o;
	}

	private elements(n: number): Value[] {
		const out: Value[] = [];
		while (out.length < n) {
			const v = this.record();
			if (v === END || v === null_) fail();
			if (v instanceof Nulls) for (let i = 0; i < v.count && out.length < n; i++) out.push(null);
			else out.push(v as Value);
		}
		return out;
	}

	/** Next record that is a value (library records in between are skipped). */
	private value(): Value {
		const v = this.record();
		if (v === END || v instanceof Nulls) return fail();
		return v === null_ ? this.value() : (v as Value);
	}

	private record(): Value | typeof END | typeof null_ | Nulls {
		const type = this.u8();
		switch (type) {
			case 0:
				this.root = this.i32();
				this.pos += 12;
				return null_;
			case 12:
				this.i32();
				this.str();
				return this.record();
			case 1: {
				const id = this.i32();
				const info = this.classes.get(this.i32()) ?? fail();
				this.classes.set(id, info);
				return this.instance(id, info);
			}
			case 2:
			case 3:
			case 4:
			case 5: {
				const id = this.i32();
				const info = this.classInfo(type >= 4);
				if (type === 5) this.i32(); // library
				this.classes.set(id, info);
				return this.instance(id, info);
			}
			case 6: {
				const id = this.i32();
				const s = this.str();
				this.objects.set(id, s);
				return s;
			}
			case 7: {
				const id = this.i32();
				const kind = this.u8();
				const rank = this.i32();
				let n = 1;
				for (let i = 0; i < rank; i++) n *= this.i32();
				if (kind >= 3) this.pos += rank * 4; // lower bounds
				const binary = this.u8();
				const prim = this.typeInfo(binary);
				const a = binary === 0 ? Array.from({ length: n }, () => this.primitive(prim)) : this.elements(n);
				this.objects.set(id, a);
				return a;
			}
			case 8:
				return this.primitive(this.u8());
			case 9:
				return new Ref(this.i32());
			case 10:
				return null;
			case 11:
				return END;
			case 13:
				return new Nulls(this.u8());
			case 14:
				return new Nulls(this.i32());
			case 15: {
				const id = this.i32();
				const n = this.i32();
				const prim = this.u8();
				let a: Value;
				if (prim === BYTE) {
					a = this.bytes.subarray(this.pos, this.pos + n);
					this.pos += n;
				} else {
					a = Array.from({ length: n }, () => this.primitive(prim));
				}
				this.objects.set(id, a);
				return a;
			}
			case 16:
			case 17: {
				const id = this.i32();
				const a = this.elements(this.i32());
				this.objects.set(id, a);
				return a;
			}
			default:
				return fail();
		}
	}
}

const END = Symbol('end');
const null_ = Symbol('no value');
class Nulls {
	constructor(readonly count: number) {}
}
function fail(): never {
	throw new Error(msg.damaged_or_unsupported_pdn_file());
}

// --- reading ----------------------------------------------------------------

export function isPdnData(b: Uint8Array): boolean {
	return b[0] === 0x50 && b[1] === 0x44 && b[2] === 0x4e && b[3] === 0x33;
}

/** One layer's chunked pixels at `pos`; returns them and the end offset. */
async function readPixels(b: Bytes, pos: number, length: number): Promise<{ data: Bytes; end: number }> {
	const view = new DataView(b.buffer, b.byteOffset, b.byteLength);
	const format = b[pos]; // 0 gzip, 1 raw
	const chunkSize = view.getUint32(pos + 1);
	if (format > 1 || !chunkSize) fail();
	pos += 5;
	const data = new Uint8Array(length);
	for (let left = Math.ceil(length / chunkSize); left > 0; left--) {
		const index = view.getUint32(pos);
		const size = view.getUint32(pos + 4);
		pos += 8;
		if (pos + size > b.length || index * chunkSize >= length) fail();
		const stored = b.subarray(pos, pos + size) as Bytes;
		const raw = format === 0 ? await decompress(stored, 'gzip') : stored;
		if (index * chunkSize + raw.length > length) fail();
		data.set(raw, index * chunkSize);
		pos += size;
	}
	return { data, end: pos };
}

/** `check` may refuse the size before any pixels are unpacked (→ null). */
export async function decodePdn(buffer: ArrayBuffer, check: (w: number, h: number) => boolean): Promise<PdnImage | null> {
	const bytes = new Uint8Array(buffer);
	if (!isPdnData(bytes)) fail();
	const start = 7 + (bytes[4] | (bytes[5] << 8) | (bytes[6] << 16));
	let body: Bytes = bytes.subarray(start);
	if (body[0] === 0 && body[1] === 1) body = body.subarray(2);
	else if (body[0] === 0x1f && body[1] === 0x8b) body = await decompress(body, 'gzip'); // very old files
	else fail();

	const graph = new NrbfReader(body);
	const doc = graph.read().members;
	const width = Number(doc.width);
	const height = Number(doc.height);
	if (!(width > 0 && height > 0)) fail();
	if (!check(width, height)) return null;
	const list = graph.object(doc.layers).members;
	const items = graph.resolve(list['ArrayList+_items'] ?? list._items);
	const count = Number(list['ArrayList+_size'] ?? list._size);
	if (!Array.isArray(items) || !(count > 0) || items.length < count) fail();

	let pos = graph.pos;
	const layers: PdnLayer[] = [];
	for (const item of (items as Value[]).slice(0, count)) {
		const layer = graph.object(item).members;
		const props = graph.object(layer['Layer+properties']).members;
		const surface = graph.object(layer.surface).members;
		const block = graph.object(surface.scan0).members;
		const stride = Number(surface.stride);
		const length = Number(block.length64 ?? block.length ?? stride * height);
		if (Number(surface.width) !== width || Number(surface.height) !== height || stride < width * 4 || length < stride * height) fail();
		let data: Uint8Array;
		if (block.deferred) {
			const r = await readPixels(body, pos, length);
			data = r.data;
			pos = r.end;
		} else {
			const inline = graph.resolve(block.pointerData);
			data = inline instanceof Uint8Array && inline.length >= length ? inline : fail();
		}
		const pixels = new Uint8ClampedArray(width * height * 4);
		for (let y = 0, d = 0; y < height; y++) {
			for (let s = y * stride, end = s + width * 4; s < end; s += 4, d += 4) {
				pixels[d] = data[s + 2];
				pixels[d + 1] = data[s + 1];
				pixels[d + 2] = data[s];
				pixels[d + 3] = data[s + 3];
			}
		}
		// The blend class decides, as in Paint.NET.
		const op = graph.resolve(graph.object(layer.properties).members.blendOp);
		const cls = op && typeof op === 'object' && 'cls' in op ? (op as Obj).cls : '';
		layers.push({
			name: String(graph.resolve(props.name) ?? ''),
			visible: props.visible !== false,
			opacity: typeof props.opacity === 'number' ? props.opacity : 255,
			blend: Math.max(0, PDN_BLEND_OPS.findIndex((_, i) => blendClass(i) === cls)),
			pixels
		});
	}
	return { width, height, layers };
}

// --- writing ----------------------------------------------------------------

const VERSION = '5.112.9563.32325';
const PAIR =
	'System.Collections.Generic.KeyValuePair`2[[System.String, mscorlib, Version=4.0.0.0, Culture=neutral, PublicKeyToken=b77a5c561934e089],[System.String, mscorlib, Version=4.0.0.0, Culture=neutral, PublicKeyToken=b77a5c561934e089]]';
const DATA = 2; // library ids
const CORE = 19;

/** A member: name, how its type is declared, and its value. */
type Member = [name: string, type: number | 'string' | 'object[]' | { sys: string } | { cls: string; lib: number }, value: (w: NrbfWriter) => void];

class NrbfWriter {
	private readonly out: number[] = [];
	private readonly known = new Map<string, number>();

	bytes(): Bytes {
		return new Uint8Array(this.out);
	}
	u8(v: number): void {
		this.out.push(v & 255);
	}
	i32(v: number): void {
		this.out.push(v & 255, (v >> 8) & 255, (v >> 16) & 255, (v >> 24) & 255);
	}
	i64(v: number): void {
		this.i32(v % 2 ** 32 | 0);
		this.i32(Math.floor(v / 2 ** 32));
	}
	str(s: string): void {
		const b = new TextEncoder().encode(s);
		let n = b.length;
		while (n > 127) {
			this.u8((n & 127) | 128);
			n >>>= 7;
		}
		this.u8(n);
		for (const c of b) this.out.push(c);
	}
	ref(id: number): void {
		this.u8(9);
		this.i32(id);
	}
	library(id: number, name: string): void {
		this.u8(12);
		this.i32(id);
		this.str(`${name}, Version=${VERSION}, Culture=neutral, PublicKeyToken=null`);
	}
	/** An object; later ones of the same class reuse its description. */
	object(id: number, name: string, lib: number | null, members: Member[]): void {
		const known = this.known.get(name);
		if (known !== undefined) {
			this.u8(1);
			this.i32(id);
			this.i32(known);
		} else {
			this.known.set(name, id);
			this.u8(lib === null ? 4 : 5);
			this.i32(id);
			this.str(name);
			this.i32(members.length);
			for (const [m] of members) this.str(m);
			for (const [, t] of members) {
				this.u8(typeof t === 'number' ? 0 : t === 'string' ? 1 : t === 'object[]' ? 5 : 'sys' in t ? 3 : 4);
			}
			for (const [, t] of members) {
				if (typeof t === 'number') this.u8(t);
				else if (typeof t === 'object' && 'sys' in t) this.str(t.sys);
				else if (typeof t === 'object') {
					this.str(t.cls);
					this.i32(t.lib);
				}
			}
			if (lib !== null) this.i32(lib);
		}
		for (const [, , value] of members) value(this);
	}
}

const int = (name: string, v: number): Member => [name, INT32, (w) => w.i32(v)];
const bool = (name: string, v: boolean): Member => [name, BOOL, (w) => w.u8(v ? 1 : 0)];
const link = (name: string, cls: string, lib: number, id: number): Member => [name, { cls, lib }, (w) => w.ref(id)];

function writeGraph({ width, height, layers }: PdnImage): Bytes {
	const w = new NrbfWriter();
	const n = layers.length;
	// Object ids: fixed ones below 20, then seven per layer.
	const DOC = 1, LIST = 3, SAVED = 4, META = 5, ITEMS = 7;
	const id = (layer: number, part: number) => 20 + layer * 7 + part;
	const [LAYER, BPROPS, SURFACE, LPROPS, OP, BLOCK, NAME] = [0, 1, 2, 3, 4, 5, 6];

	w.u8(0);
	for (const v of [DOC, -1, 1, 0]) w.i32(v);
	w.library(DATA, 'PaintDotNet.Data');
	w.object(DOC, 'PaintDotNet.Document', DATA, [
		bool('isDisposed', false),
		link('layers', 'PaintDotNet.LayerList', DATA, LIST),
		int('width', width),
		int('height', height),
		['savedWith', { sys: 'System.Version' }, (x) => x.ref(SAVED)],
		['userMetadataItems', { sys: `${PAIR}[]` }, (x) => x.ref(META)]
	]);
	w.object(LIST, 'PaintDotNet.LayerList', DATA, [
		link('parent', 'PaintDotNet.Document', DATA, DOC),
		['ArrayList+_items', 'object[]', (x) => x.ref(ITEMS)],
		int('ArrayList+_size', n),
		int('ArrayList+_version', n)
	]);
	w.object(SAVED, 'System.Version', null, [int('_Major', 0), int('_Minor', 0), int('_Build', 0), int('_Revision', 0)]);
	// No metadata: one empty array for the document and every layer.
	w.u8(7);
	w.i32(META);
	w.u8(0);
	w.i32(1);
	w.i32(0);
	w.u8(3);
	w.str(PAIR);
	w.u8(16);
	w.i32(ITEMS);
	w.i32(n);
	for (let i = 0; i < n; i++) w.ref(id(i, LAYER));

	w.library(CORE, 'PaintDotNet.Core');
	layers.forEach((_, i) =>
		w.object(id(i, LAYER), 'PaintDotNet.BitmapLayer', DATA, [
			link('properties', 'PaintDotNet.BitmapLayer+BitmapLayerProperties', DATA, id(i, BPROPS)),
			link('surface', 'PaintDotNet.Surface', CORE, id(i, SURFACE)),
			bool('Layer+isDisposed', false),
			int('Layer+width', width),
			int('Layer+height', height),
			link('Layer+properties', 'PaintDotNet.Layer+LayerProperties', DATA, id(i, LPROPS))
		])
	);
	layers.forEach((l, i) => {
		w.object(id(i, BPROPS), 'PaintDotNet.BitmapLayer+BitmapLayerProperties', DATA, [
			// The declared type is the field's type in the first layer's object;
			// the object itself carries its real class.
			link('blendOp', blendClass(layers[0].blend), DATA, id(i, OP))
		]);
		w.object(id(i, SURFACE), 'PaintDotNet.Surface', CORE, [
			int('width', width),
			int('height', height),
			int('stride', width * 4),
			link('scan0', 'PaintDotNet.MemoryBlock', CORE, id(i, BLOCK))
		]);
		w.object(id(i, LPROPS), 'PaintDotNet.Layer+LayerProperties', DATA, [
			['name', 'string', (x) => { x.u8(6); x.i32(id(i, NAME)); x.str(l.name); }],
			['userMetadataItems', { sys: `${PAIR}[]` }, (x) => x.ref(META)],
			bool('visible', l.visible),
			bool('isBackground', false),
			['opacity', BYTE, (x) => x.u8(l.opacity)],
			['blendMode', { cls: 'PaintDotNet.LayerBlendMode', lib: DATA }, (x) =>
				x.object(-(i + 1), 'PaintDotNet.LayerBlendMode', DATA, [int('value__', l.blend)])]
		]);
	});
	layers.forEach((l, i) => {
		w.object(id(i, OP), blendClass(l.blend), DATA, []);
		w.object(id(i, BLOCK), 'PaintDotNet.MemoryBlock', CORE, [
			['length64', INT64, (x) => x.i64(width * height * 4)],
			bool('hasParent', false),
			bool('deferred', true)
		]);
	});
	w.u8(11);
	return w.bytes();
}

const CHUNK = 262144;

async function writePixels(pixels: Uint8ClampedArray): Promise<Bytes[]> {
	const head = new Uint8Array(5); // format 0: gzip
	new DataView(head.buffer).setUint32(1, CHUNK);
	const parts: Bytes[] = [head];
	for (let at = 0, index = 0; at < pixels.length; at += CHUNK, index++) {
		const bgra = new Uint8Array(Math.min(CHUNK, pixels.length - at));
		for (let i = 0; i < bgra.length; i += 4) {
			bgra[i] = pixels[at + i + 2];
			bgra[i + 1] = pixels[at + i + 1];
			bgra[i + 2] = pixels[at + i];
			bgra[i + 3] = pixels[at + i + 3];
		}
		const data = await compress(bgra, 'gzip');
		const chunk = new Uint8Array(8);
		const v = new DataView(chunk.buffer);
		v.setUint32(0, index);
		v.setUint32(4, data.length);
		parts.push(chunk, data);
	}
	return parts;
}

export async function encodePdn(image: PdnImage): Promise<Blob> {
	const xml = new TextEncoder().encode(
		`<pdnImage width="${image.width}" height="${image.height}" layers="${image.layers.length}" savedWithVersion="${VERSION}"><custom></custom></pdnImage>`
	);
	const head = new Uint8Array(9 + xml.length);
	head.set([0x50, 0x44, 0x4e, 0x33, xml.length & 255, (xml.length >> 8) & 255, (xml.length >> 16) & 255]);
	head.set(xml, 7);
	head[8 + xml.length] = 1;
	const parts: Bytes[] = [head, writeGraph(image)];
	for (const l of image.layers) parts.push(...(await writePixels(l.pixels)));
	return new Blob(parts, { type: 'application/x-paintdotnet' });
}
