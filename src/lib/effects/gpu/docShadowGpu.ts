// Layer: effects/gpu. Document shadow removal on WebGPU — the same recipe and
// results as ../cpu/docShadow.ts (dilate → median background →
// 255 − |pixel − background| → optional per-channel min-max normalise), all
// three channels at once (pixels stay packed RGBA8 in one u32).
//
//   * Dilation: separable max filter, a row pass and a column pass.
//   * Median: exact, by radix selection — 8 rounds, each counting how many
//     window samples lie below a candidate value, one bit decided per round.
//     For radius ≤ 16 the window block of a 16×16 workgroup is staged in
//     workgroup memory first; larger radii read the image directly. The
//     image is processed in bands of rows, one submit each, so no submit
//     runs long enough to trip the OS GPU watchdog and Cancel lands.
//   * Range: per-channel min/max over the non-transparent pixels (atomics),
//     then the final pass writes the result with the source alpha.
//
// Anything going wrong throws; the caller falls back to the CPU worker.

import { m } from '../../i18n';
import type { DocShadowOptions } from '../cpu/docShadow';
import { abortError, getDevice, readBuffer } from './device';

export { webGpuAvailable } from './device';

const TILE = 16;
const SHARED_MAX_R = 16;
const SHARED_SIZE = (TILE + 2 * SHARED_MAX_R) ** 2;

const PRELUDE = /* wgsl */ `
struct P {
	w: u32, h: u32, r: u32, yOff: u32,
	yEnd: u32, rank: u32, normalize: u32, pad: u32,
};
@group(0) @binding(0) var<uniform> P_: P;

fn rgb(v: u32) -> vec3<u32> { return vec3<u32>(v & 255u, (v >> 8u) & 255u, (v >> 16u) & 255u); }
fn pack(c: vec3<u32>) -> u32 { return c.x | (c.y << 8u) | (c.z << 16u); }
fn at(x: i32, y: i32) -> u32 {
	return u32(clamp(y, 0, i32(P_.h) - 1)) * P_.w + u32(clamp(x, 0, i32(P_.w) - 1));
}
`;

/** Separable max filter; `dir` (0 = rows, 1 = columns) is baked in. */
const dilate = (dir: 0 | 1) => /* wgsl */ `${PRELUDE}
@group(0) @binding(1) var<storage, read> src: array<u32>;
@group(0) @binding(2) var<storage, read_write> dst: array<u32>;

@compute @workgroup_size(${TILE}, ${TILE})
fn main(@builtin(global_invocation_id) gid: vec3<u32>) {
	if (gid.x >= P_.w || gid.y >= P_.h) { return; }
	let x = i32(gid.x);
	let y = i32(gid.y);
	let r = i32(P_.r);
	var m = vec3<u32>(0u);
	for (var d = -r; d <= r; d++) {
		${dir === 0 ? 'm = max(m, rgb(src[at(x + d, y)]));' : 'm = max(m, rgb(src[at(x, y + d)]));'}
	}
	dst[gid.y * P_.w + gid.x] = pack(m);
}
`;

/** Exact median of the window per channel by radix selection: 8 rounds,
 * each counts the window samples below a candidate and decides one bit (all
 * three channels at once). `read` is the sample at window offset (dx, dy).
 * (A two-round 16-bin histogram variant was slower: the per-thread bins
 * spill out of registers.) */
const select = (read: string) => /* wgsl */ `
	let rank = vec3<u32>(P_.rank);
	let size = 2 * i32(P_.r) + 1;
	var p = vec3<u32>(0u);
	for (var bit = 7; bit >= 0; bit--) {
		let cand = p | vec3<u32>(1u << u32(bit));
		var cnt = vec3<u32>(0u);
		for (var dy = 0; dy < size; dy++) {
			for (var dx = 0; dx < size; dx++) {
				cnt += select(vec3<u32>(0u), vec3<u32>(1u), rgb(${read}) < cand);
			}
		}
		p = select(p, cand, cnt < rank);
	}
`;

const MEDIAN_SHARED = /* wgsl */ `${PRELUDE}
@group(0) @binding(1) var<storage, read> src: array<u32>;
@group(0) @binding(2) var<storage, read_write> dst: array<u32>;
var<workgroup> tile: array<u32, ${SHARED_SIZE}>;

@compute @workgroup_size(${TILE}, ${TILE})
fn main(
	@builtin(workgroup_id) wid: vec3<u32>,
	@builtin(local_invocation_id) lid: vec3<u32>,
	@builtin(local_invocation_index) li: u32
) {
	let r = i32(P_.r);
	let T = ${TILE} + 2 * r;
	let ox = i32(wid.x) * ${TILE} - r;
	let oy = i32(P_.yOff + wid.y * ${TILE}u) - r;
	for (var i = i32(li); i < T * T; i += ${TILE * TILE}) {
		tile[i] = src[at(ox + i % T, oy + i / T)];
	}
	workgroupBarrier();
	let gx = wid.x * ${TILE}u + lid.x;
	let gy = P_.yOff + wid.y * ${TILE}u + lid.y;
	if (gx >= P_.w || gy >= P_.yEnd) { return; }
	let lx = i32(lid.x);
	let ly = i32(lid.y);
	${select('tile[(ly + dy) * T + lx + dx]')}
	dst[gy * P_.w + gx] = pack(p);
}
`;

const MEDIAN_GLOBAL = /* wgsl */ `${PRELUDE}
@group(0) @binding(1) var<storage, read> src: array<u32>;
@group(0) @binding(2) var<storage, read_write> dst: array<u32>;

@compute @workgroup_size(${TILE}, ${TILE})
fn main(@builtin(global_invocation_id) gid: vec3<u32>) {
	let gx = gid.x;
	let gy = P_.yOff + gid.y;
	if (gx >= P_.w || gy >= P_.yEnd) { return; }
	let x0 = i32(gx) - i32(P_.r);
	let y0 = i32(gy) - i32(P_.r);
	${select('src[at(x0 + dx, y0 + dy)]')}
	dst[gy * P_.w + gx] = pack(p);
}
`;

/** 255 − |plane − bg| per channel. */
const DIFF = /* wgsl */ `
fn diffAt(i: u32) -> vec3<u32> {
	let a = vec3<i32>(rgb(img[i]));
	let b = vec3<i32>(rgb(bg[i]));
	return vec3<u32>(vec3<i32>(255) - abs(a - b));
}
`;

const RANGE = /* wgsl */ `${PRELUDE}
@group(0) @binding(1) var<storage, read> img: array<u32>;
@group(0) @binding(2) var<storage, read> bg: array<u32>;
@group(0) @binding(3) var<storage, read_write> rng: array<atomic<u32>, 6>;
${DIFF}
@compute @workgroup_size(${TILE}, ${TILE})
fn main(@builtin(global_invocation_id) gid: vec3<u32>) {
	if (gid.x >= P_.w || gid.y >= P_.h) { return; }
	let i = gid.y * P_.w + gid.x;
	if ((img[i] >> 24u) == 0u) { return; } // transparent pixels do not count
	let d = diffAt(i);
	atomicMin(&rng[0], d.x);
	atomicMin(&rng[1], d.y);
	atomicMin(&rng[2], d.z);
	atomicMax(&rng[3], d.x);
	atomicMax(&rng[4], d.y);
	atomicMax(&rng[5], d.z);
}
`;

const FINAL = /* wgsl */ `${PRELUDE}
@group(0) @binding(1) var<storage, read> img: array<u32>;
@group(0) @binding(2) var<storage, read> bg: array<u32>;
@group(0) @binding(3) var<storage, read> rng: array<u32, 6>;
@group(0) @binding(4) var<storage, read_write> outp: array<u32>;
${DIFF}
@compute @workgroup_size(${TILE}, ${TILE})
fn main(@builtin(global_invocation_id) gid: vec3<u32>) {
	if (gid.x >= P_.w || gid.y >= P_.h) { return; }
	let i = gid.y * P_.w + gid.x;
	var c = diffAt(i);
	if (P_.normalize != 0u) {
		let lo = vec3<u32>(rng[0], rng[1], rng[2]);
		let hi = vec3<u32>(rng[3], rng[4], rng[5]);
		// (c − lo) · 255 / (hi − lo), rounded half to even like the CPU's
		// Uint8ClampedArray store — in integers, so no float tie flips.
		let den = max(hi - lo, vec3<u32>(1u));
		let num = (c - min(c, lo)) * 255u;
		let q = num / den;
		let rem2 = (num % den) * 2u;
		let up = (rem2 > den) | ((rem2 == den) & ((q & vec3<u32>(1u)) == vec3<u32>(1u)));
		let scaled = min(q + select(vec3<u32>(0u), vec3<u32>(1u), up), vec3<u32>(255u));
		c = select(c, scaled, hi > lo);
	}
	outp[i] = pack(c) | (img[i] & 0xff000000u);
}
`;

interface Pipes {
	dilateH: GPUComputePipeline;
	dilateV: GPUComputePipeline;
	medianShared: GPUComputePipeline;
	medianGlobal: GPUComputePipeline;
	range: GPUComputePipeline;
	final: GPUComputePipeline;
}
const pipeCache = new WeakMap<GPUDevice, Promise<Pipes>>();

/** Compiles once per device; async creation REJECTS on a shader error (the
 * sync variant only logs it and hands back an invalid pipeline). */
function pipes(device: GPUDevice): Promise<Pipes> {
	let p = pipeCache.get(device);
	if (p) return p;
	const make = (code: string) =>
		device.createComputePipelineAsync({
			layout: 'auto',
			compute: { module: device.createShaderModule({ code }), entryPoint: 'main' }
		});
	p = (async () => {
		const [dilateH, dilateV, medianShared, medianGlobal, range, final] = await Promise.all([
			make(dilate(0)),
			make(dilate(1)),
			make(MEDIAN_SHARED),
			make(MEDIAN_GLOBAL),
			make(RANGE),
			make(FINAL)
		]);
		return { dilateH, dilateV, medianShared, medianGlobal, range, final };
	})();
	p.catch(() => pipeCache.delete(device));
	pipeCache.set(device, p);
	return p;
}

/** Window samples × 8 rounds the median may touch in one submit. */
const MEDIAN_BUDGET = 3e9;

export async function removeDocShadowsGpu(
	src: Uint8ClampedArray,
	w: number,
	h: number,
	o: DocShadowOptions,
	signal: AbortSignal
): Promise<Uint8ClampedArray> {
	const device = await getDevice();
	const n = w * h;
	const bytes = n * 4;
	if (bytes > device.limits.maxStorageBufferBindingSize) throw new Error(m.image_too_large_for_this_gpu());
	const P = await pipes(device);
	const rd = Math.max(0, Math.round(o.dilateRadius));
	const rm = Math.max(0, Math.round(o.medianRadius));
	const size = 2 * rm + 1;

	const storage = GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC | GPUBufferUsage.COPY_DST;
	const buffers: GPUBuffer[] = [];
	const buf = (sz: number, usage = storage) => {
		const b = device.createBuffer({ size: Math.max(16, sz), usage });
		buffers.push(b);
		return b;
	};
	device.pushErrorScope('validation');
	let scoped = true;
	const checkErrors = async () => {
		scoped = false;
		const err = await device.popErrorScope();
		if (err) throw new Error(`WebGPU: ${err.message}`);
	};
	try {
		const img = buf(bytes);
		device.queue.writeBuffer(img, 0, src.buffer, src.byteOffset, bytes);
		const tmp = buf(bytes);
		const dil = buf(bytes);
		const bg = buf(bytes);
		const outp = buf(bytes);
		const range = buf(6 * 4);
		device.queue.writeBuffer(range, 0, new Uint32Array([255, 255, 255, 0, 0, 0]));
		// One uniform buffer per distinct parameter set (bands differ only in
		// yOff/yEnd), so a whole stage can go in one submit where it is cheap.
		const uniform = (r: number, yOff = 0, yEnd = h) => {
			const b = buf(32, GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST);
			device.queue.writeBuffer(
				b,
				0,
				new Uint32Array([w, h, r, yOff, yEnd, (size * size + 1) >> 1, o.normalize !== 0 ? 1 : 0, 0])
			);
			return b;
		};
		const group = (pipe: GPUComputePipeline, params: GPUBuffer, entries: GPUBuffer[]) =>
			device.createBindGroup({
				layout: pipe.getBindGroupLayout(0),
				entries: [params, ...entries].map((buffer, binding) => ({ binding, resource: { buffer } }))
			});
		const gx = Math.ceil(w / TILE);
		const gyAll = Math.ceil(h / TILE);
		const run = async (pipe: GPUComputePipeline, bindGroup: GPUBindGroup, wgY = gyAll) => {
			if (signal.aborted) throw abortError();
			const enc = device.createCommandEncoder();
			const pass = enc.beginComputePass();
			pass.setPipeline(pipe);
			pass.setBindGroup(0, bindGroup);
			pass.dispatchWorkgroups(gx, wgY);
			pass.end();
			device.queue.submit([enc.finish()]);
		};

		const pd = uniform(rd);
		await run(P.dilateH, group(P.dilateH, pd, [img, tmp]));
		await run(P.dilateV, group(P.dilateV, pd, [tmp, dil]));

		const median = rm <= SHARED_MAX_R ? P.medianShared : P.medianGlobal;
		const perRow = w * size * size * 8;
		const bandRows = Math.max(TILE, Math.floor(MEDIAN_BUDGET / perRow / TILE) * TILE);
		for (let y = 0; y < h; y += bandRows) {
			const yEnd = Math.min(h, y + bandRows);
			await run(median, group(median, uniform(rm, y, yEnd), [dil, bg]), Math.ceil((yEnd - y) / TILE));
			await device.queue.onSubmittedWorkDone(); // Cancel between bands
		}

		const pf = uniform(rm);
		await run(P.range, group(P.range, pf, [img, bg, range]));
		await run(P.final, group(P.final, pf, [img, bg, range, outp]));
		await checkErrors();
		const out = new Uint8ClampedArray(await readBuffer(device, outp, bytes));
		if (signal.aborted) throw abortError();
		return out;
	} finally {
		if (scoped) void device.popErrorScope();
		for (const b of buffers) b.destroy();
	}
}
