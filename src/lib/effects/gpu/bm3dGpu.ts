// Layer: effects/gpu. BM3D denoising on WebGPU — the same algorithm as
// ../cpu/bm3d.ts (CBM3D: opponent colour space, matching on Y, hard
// threshold step + empirical Wiener step), run as compute shaders over the
// WHOLE image (the CPU path splits it into strips with overlap).
//
// Per step:
//   1. MATCH  — one thread per reference block: brute-force search of the
//      window for the best N blocks (same order, threshold and early cut as
//      the CPU), group size rounded down to a power of two.
//   2. FILTER — one 64-thread workgroup per (reference block, channel): the
//      group lives in workgroup memory, thread t owns DCT coefficient t, so
//      the 2-D DCTs are split over the threads and the 1-D Haar along the
//      stack is one private column per thread. Shrink (hard threshold or
//      Wiener), invert, and add the Kaiser-weighted blocks into per-pixel
//      numerator/denominator sums (float add via compare-exchange).
//   3. RESOLVE — numerator / denominator per pixel.
// Big dispatches are split into chunks (one submit each) so no single
// submit runs long enough to trip the OS GPU watchdog, and so Cancel lands.
//
// Anything going wrong throws; the caller falls back to the CPU workers.

import { m as msg } from '../../i18n';
import { B, PRESETS, kaiser, type Bm3dOptions } from '../cpu/bm3d';
import { abortError, getDevice, readBuffer } from './device';

export { webGpuAvailable } from './device';

const BB = B * B;
const MAX_N = 32; // largest group size of any preset (workgroup memory: 32 × 64 floats)

// ------------------------------------------------------------ constants

function f(v: number): string {
	const s = String(Math.fround(v));
	return /[.eE]/.test(s) ? s : `${s}.0`;
}

function dctTables(): { ce: number[]; co: number[] } {
	const ce: number[] = [];
	const co: number[] = [];
	for (let m = 0; m < 4; m++) {
		for (let n = 0; n < 4; n++) {
			const ke = 2 * m;
			const ko = 2 * m + 1;
			ce.push((ke === 0 ? Math.sqrt(1 / 8) : 0.5) * Math.cos(((2 * n + 1) * ke * Math.PI) / 16));
			co.push(0.5 * Math.cos(((2 * n + 1) * ko * Math.PI) / 16));
		}
	}
	return { ce, co };
}

const { ce: CE, co: CO } = dctTables();
const WIN = Array.from(kaiser(2));

// ------------------------------------------------------------ shaders

const PRELUDE = /* wgsl */ `
struct P {
	w: u32, h: u32, nx: u32, nRefs: u32,
	step: u32, radius: i32, maxN: u32, refOffset: u32,
	tau: f32, s2: f32, lambda: f32, wiener: u32,
	channel: u32, n: u32, refEnd: u32, pad: u32,
};
@group(0) @binding(0) var<uniform> P_: P;

fn refPos(r: u32) -> vec2<u32> {
	let ix = r % P_.nx;
	let iy = r / P_.nx;
	return vec2<u32>(min(ix * P_.step, P_.w - 8u), min(iy * P_.step, P_.h - 8u));
}
`;

const MATCH = /* wgsl */ `${PRELUDE}
@group(0) @binding(1) var<storage, read> guide: array<f32>;
@group(0) @binding(2) var<storage, read_write> matches: array<u32>;
@group(0) @binding(3) var<storage, read_write> counts: array<u32>;

@compute @workgroup_size(64)
fn main(@builtin(global_invocation_id) gid: vec3<u32>) {
	let r = P_.refOffset + gid.x;
	if (r >= P_.refEnd) { return; }
	let rp = refPos(r);
	let rx = i32(rp.x);
	let ry = i32(rp.y);
	let w = i32(P_.w);
	let maxN = P_.maxN;
	var pd: array<f32, ${MAX_N}>;
	var pp: array<u32, ${MAX_N}>;
	var count = 1u;
	pp[0] = rp.x | (rp.y << 16u);
	pd[0] = -1.0;
	let limit = P_.tau * 64.0;
	let x0 = max(0, rx - P_.radius);
	let x1 = min(w - 8, rx + P_.radius);
	let y0 = max(0, ry - P_.radius);
	let y1 = min(i32(P_.h) - 8, ry + P_.radius);
	let refIdx = ry * w + rx;
	for (var y = y0; y <= y1; y++) {
		for (var x = x0; x <= x1; x++) {
			if (x == rx && y == ry) { continue; }
			var cut = limit;
			if (count == maxN) { cut = min(pd[count - 1u], limit); }
			var d = 0.0;
			let cand = y * w + x;
			for (var rr = 0; rr < 8 && d < cut; rr++) {
				let a = refIdx + rr * w;
				let b = cand + rr * w;
				for (var c = 0; c < 8; c++) {
					let t = guide[a + c] - guide[b + c];
					d += t * t;
				}
			}
			if (d >= cut) { continue; }
			var i = count - 1u;
			if (count < maxN) { i = count; count++; }
			while (i > 1u && pd[i - 1u] > d) {
				pd[i] = pd[i - 1u];
				pp[i] = pp[i - 1u];
				i--;
			}
			pd[i] = d;
			pp[i] = u32(x) | (u32(y) << 16u);
		}
	}
	var p2 = 1u;
	while (p2 * 2u <= count) { p2 *= 2u; }
	counts[r] = p2;
	let base = r * maxN;
	for (var k = 0u; k < p2; k++) { matches[base + k] = pp[k]; }
}
`;

const list = (a: number[]) => a.map(f).join(', ');

const FILTER = /* wgsl */ `${PRELUDE}
@group(0) @binding(1) var<storage, read> noisy: array<f32>;
@group(0) @binding(2) var<storage, read> basic: array<f32>;
@group(0) @binding(3) var<storage, read> matches: array<u32>;
@group(0) @binding(4) var<storage, read> counts: array<u32>;
@group(0) @binding(5) var<storage, read_write> acc: array<atomic<u32>>;

var<private> CE: array<f32, 16> = array<f32, 16>(${list(CE)});
var<private> CO: array<f32, 16> = array<f32, 16>(${list(CO)});
var<private> WIN: array<f32, 64> = array<f32, 64>(${list(WIN)});

var<workgroup> S: array<f32, ${MAX_N * BB}>;
var<workgroup> red: array<f32, 64>;
var<workgroup> wgCount: u32;

fn dct8(off: u32, stride: u32) {
	var s: array<f32, 4>;
	var d: array<f32, 4>;
	for (var n = 0u; n < 4u; n++) {
		let a = S[off + n * stride];
		let b = S[off + (7u - n) * stride];
		s[n] = a + b;
		d[n] = a - b;
	}
	for (var m = 0u; m < 4u; m++) {
		let r = m * 4u;
		S[off + 2u * m * stride] = CE[r] * s[0] + CE[r + 1u] * s[1] + CE[r + 2u] * s[2] + CE[r + 3u] * s[3];
		S[off + (2u * m + 1u) * stride] = CO[r] * d[0] + CO[r + 1u] * d[1] + CO[r + 2u] * d[2] + CO[r + 3u] * d[3];
	}
}

fn idct8(off: u32, stride: u32) {
	var s: array<f32, 4>;
	var d: array<f32, 4>;
	for (var m = 0u; m < 4u; m++) {
		s[m] = S[off + 2u * m * stride];
		d[m] = S[off + (2u * m + 1u) * stride];
	}
	for (var n = 0u; n < 4u; n++) {
		let e = CE[n] * s[0] + CE[4u + n] * s[1] + CE[8u + n] * s[2] + CE[12u + n] * s[3];
		let o = CO[n] * d[0] + CO[4u + n] * d[1] + CO[8u + n] * d[2] + CO[12u + n] * d[3];
		S[off + n * stride] = e + o;
		S[off + (7u - n) * stride] = e - o;
	}
}

const R2 = 0.70710678118654752;

fn haarF(g: ptr<function, array<f32, ${MAX_N}>>, count: u32) {
	var tmp: array<f32, ${MAX_N}>;
	for (var len = count; len > 1u; len >>= 1u) {
		let hl = len >> 1u;
		for (var i = 0u; i < hl; i++) {
			let a = (*g)[2u * i];
			let b = (*g)[2u * i + 1u];
			tmp[i] = (a + b) * R2;
			tmp[hl + i] = (a - b) * R2;
		}
		for (var i = 0u; i < len; i++) { (*g)[i] = tmp[i]; }
	}
}

fn haarI(g: ptr<function, array<f32, ${MAX_N}>>, count: u32) {
	var tmp: array<f32, ${MAX_N}>;
	for (var len = 2u; len <= count; len <<= 1u) {
		let hl = len >> 1u;
		for (var i = 0u; i < hl; i++) {
			let a = (*g)[i];
			let d = (*g)[hl + i];
			tmp[2u * i] = (a + d) * R2;
			tmp[2u * i + 1u] = (a - d) * R2;
		}
		for (var i = 0u; i < len; i++) { (*g)[i] = tmp[i]; }
	}
}

fn addF(i: u32, v: f32) {
	var old = atomicLoad(&acc[i]);
	loop {
		let res = atomicCompareExchangeWeak(&acc[i], old, bitcast<u32>(bitcast<f32>(old) + v));
		if (res.exchanged) { break; }
		old = res.old_value;
	}
}

@compute @workgroup_size(64)
fn main(@builtin(workgroup_id) wid: vec3<u32>, @builtin(local_invocation_index) t: u32) {
	let r = P_.refOffset + wid.x;
	if (r >= P_.refEnd) { return; }
	if (t == 0u) { wgCount = counts[r]; }
	let count = workgroupUniformLoad(&wgCount);
	let base = r * P_.maxN;
	let plane = P_.channel * P_.n;
	let w = P_.w;
	let rows = count * 8u;
	let wiener = P_.wiener == 1u;

	var bcol: array<f32, ${MAX_N}>;
	var gcol: array<f32, ${MAX_N}>;

	// Basic-estimate spectrum (Wiener step only): load, 2-D DCT, Haar column.
	if (wiener) {
		for (var k = 0u; k < count; k++) {
			let pk = matches[base + k];
			let x = (pk & 0xffffu) + (t & 7u);
			let y = (pk >> 16u) + (t >> 3u);
			S[k * 64u + t] = basic[plane + y * w + x];
		}
		workgroupBarrier();
		for (var i = t; i < rows; i += 64u) { dct8((i >> 3u) * 64u + (i & 7u) * 8u, 1u); }
		workgroupBarrier();
		for (var i = t; i < rows; i += 64u) { dct8((i >> 3u) * 64u + (i & 7u), 8u); }
		workgroupBarrier();
		for (var k = 0u; k < count; k++) { bcol[k] = S[k * 64u + t]; }
		haarF(&bcol, count);
		workgroupBarrier();
	}

	// Noisy spectrum.
	for (var k = 0u; k < count; k++) {
		let pk = matches[base + k];
		let x = (pk & 0xffffu) + (t & 7u);
		let y = (pk >> 16u) + (t >> 3u);
		S[k * 64u + t] = noisy[plane + y * w + x];
	}
	workgroupBarrier();
	for (var i = t; i < rows; i += 64u) { dct8((i >> 3u) * 64u + (i & 7u) * 8u, 1u); }
	workgroupBarrier();
	for (var i = t; i < rows; i += 64u) { dct8((i >> 3u) * 64u + (i & 7u), 8u); }
	workgroupBarrier();
	for (var k = 0u; k < count; k++) { gcol[k] = S[k * 64u + t]; }
	haarF(&gcol, count);

	// Shrink.
	var stat = 0.0;
	if (wiener) {
		for (var k = 0u; k < count; k++) {
			let b2 = bcol[k] * bcol[k];
			let wc = b2 / (b2 + P_.s2);
			gcol[k] *= wc;
			stat += wc * wc;
		}
	} else {
		for (var k = 0u; k < count; k++) {
			if (k == 0u && t == 0u) { continue; } // DC of the 3-D transform
			if (abs(gcol[k]) <= P_.lambda) { gcol[k] = 0.0; } else { stat += 1.0; }
		}
	}
	red[t] = stat;
	workgroupBarrier();
	for (var s = 32u; s > 0u; s >>= 1u) {
		if (t < s) { red[t] += red[t + s]; }
		workgroupBarrier();
	}
	var weight: f32;
	if (wiener) { weight = 1.0 / (P_.s2 * max(red[0], 1e-6)); }
	else { weight = 1.0 / (P_.s2 * (red[0] + 1.0)); }

	// Invert.
	haarI(&gcol, count);
	for (var k = 0u; k < count; k++) { S[k * 64u + t] = gcol[k]; }
	workgroupBarrier();
	for (var i = t; i < rows; i += 64u) { idct8((i >> 3u) * 64u + (i & 7u), 8u); }
	workgroupBarrier();
	for (var i = t; i < rows; i += 64u) { idct8((i >> 3u) * 64u + (i & 7u) * 8u, 1u); }
	workgroupBarrier();

	// Aggregate (numerator in [0, n), denominator in [n, 2n)).
	let kw = weight * WIN[t];
	for (var k = 0u; k < count; k++) {
		let pk = matches[base + k];
		let x = (pk & 0xffffu) + (t & 7u);
		let y = (pk >> 16u) + (t >> 3u);
		let p = y * w + x;
		addF(p, kw * S[k * 64u + t]);
		addF(P_.n + p, kw);
	}
}
`;

const RESOLVE = /* wgsl */ `${PRELUDE}
@group(0) @binding(1) var<storage, read> noisy: array<f32>;
@group(0) @binding(2) var<storage, read> acc: array<f32>;
@group(0) @binding(3) var<storage, read_write> outp: array<f32>;

@compute @workgroup_size(64)
fn main(@builtin(global_invocation_id) gid: vec3<u32>, @builtin(num_workgroups) nwg: vec3<u32>) {
	let i = gid.y * nwg.x * 64u + gid.x;
	if (i >= P_.n) { return; }
	let de = acc[P_.n + i];
	let o = P_.channel * P_.n + i;
	if (de > 0.0) { outp[o] = acc[i] / de; } else { outp[o] = noisy[o]; }
}
`;

// ------------------------------------------------------------ pipelines

interface Pipes {
	match: GPUComputePipeline;
	filter: GPUComputePipeline;
	resolve: GPUComputePipeline;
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
		const [match, filter, resolve] = await Promise.all([make(MATCH), make(FILTER), make(RESOLVE)]);
		return { match, filter, resolve };
	})();
	p.catch(() => pipeCache.delete(device));
	pipeCache.set(device, p);
	return p;
}

// ------------------------------------------------------------ run

/** Reference blocks per submit. Matching is heavier per reference (one
 * thread searches the whole window) than filtering (64 threads share one). */
const MATCH_CHUNK = 16384;
const FILTER_CHUNK = 8192;

const K3 = 1 / Math.sqrt(3);
const K2 = 1 / Math.sqrt(2);
const K6 = 1 / Math.sqrt(6);

function gridCount(size: number, step: number): number {
	const n = Math.floor((size - B) / step) + 1;
	return (n - 1) * step === size - B ? n : n + 1;
}

export async function bm3dGpu(
	src: Uint8ClampedArray,
	w: number,
	h: number,
	o: Bm3dOptions,
	signal: AbortSignal
): Promise<Uint8ClampedArray> {
	const sigma = Math.max(0, o.sigma);
	if (w < B || h < B || sigma < 0.5) return src.slice();
	if (w > 65535 || h > 65535) throw new Error(msg.image_too_large_for_the_gpu_path());
	const device = await getDevice();
	const n = w * h;
	const planes = n * 3 * 4;
	if (planes > device.limits.maxStorageBufferBindingSize) throw new Error(msg.image_too_large_for_this_gpu());
	const P = await pipes(device);
	const preset = PRESETS[Math.max(0, Math.min(2, Math.round(o.quality)))];
	const nx = gridCount(w, preset.step);
	const nRefs = nx * gridCount(h, preset.step);

	// Opponent colour space, planes Y | U | V.
	const yuv = new Float32Array(n * 3);
	for (let i = 0; i < n; i++) {
		const r = src[i * 4];
		const g = src[i * 4 + 1];
		const b = src[i * 4 + 2];
		yuv[i] = (r + g + b) * K3;
		yuv[n + i] = (r - b) * K2;
		yuv[2 * n + i] = (r - 2 * g + b) * K6;
	}

	const storage = GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC | GPUBufferUsage.COPY_DST;
	const buffers: GPUBuffer[] = [];
	const buf = (size: number, usage = storage) => {
		const b = device.createBuffer({ size: Math.max(16, size), usage });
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
		const noisy = buf(planes);
		device.queue.writeBuffer(noisy, 0, yuv);
		const est1 = buf(planes);
		const est2 = o.wiener !== 0 ? buf(planes) : null;
		const acc = buf(n * 2 * 4);
		const maxN = Math.max(preset.n1, preset.n2);
		const matches = buf(nRefs * maxN * 4);
		const counts = buf(nRefs * 4);
		const params = buf(64, GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST);
		const pv = new ArrayBuffer(64);
		const u32 = new Uint32Array(pv);
		const i32 = new Int32Array(pv);
		const f32 = new Float32Array(pv);
		const setParams = (step: 1 | 2, channel: number, refOffset: number, refEnd: number) => {
			u32[0] = w;
			u32[1] = h;
			u32[2] = nx;
			u32[3] = nRefs;
			u32[4] = preset.step;
			i32[5] = preset.radius;
			u32[6] = step === 1 ? preset.n1 : preset.n2;
			u32[7] = refOffset;
			f32[8] = step === 1 ? (sigma <= 40 ? 2500 : 5000) : 400;
			f32[9] = sigma * sigma;
			f32[10] = 2.7 * sigma;
			u32[11] = step === 2 ? 1 : 0;
			u32[12] = channel;
			u32[13] = n;
			u32[14] = refEnd;
			device.queue.writeBuffer(params, 0, pv);
		};
		const group = (pipe: GPUComputePipeline, entries: GPUBuffer[]) =>
			device.createBindGroup({
				layout: pipe.getBindGroupLayout(0),
				entries: [params, ...entries].map((buffer, binding) => ({ binding, resource: { buffer } }))
			});
		let pending = 0;
		const submit = async (fill: (pass: GPUComputePassEncoder) => void) => {
			if (signal.aborted) throw abortError();
			const enc = device.createCommandEncoder();
			const pass = enc.beginComputePass();
			fill(pass);
			pass.end();
			device.queue.submit([enc.finish()]);
			// Let a few submits queue up, then wait — keeps the GPU busy while
			// Cancel still lands within a chunk or two.
			if (++pending >= 4) {
				pending = 0;
				await device.queue.onSubmittedWorkDone();
			}
		};

		const runStep = async (step: 1 | 2, basic: GPUBuffer | null, out: GPUBuffer) => {
			const matchGroup = group(P.match, [basic ?? noisy, matches, counts]);
			for (let off = 0; off < nRefs; off += MATCH_CHUNK) {
				const end = Math.min(nRefs, off + MATCH_CHUNK);
				setParams(step, 0, off, end);
				await submit((pass) => {
					pass.setPipeline(P.match);
					pass.setBindGroup(0, matchGroup);
					pass.dispatchWorkgroups(Math.ceil((end - off) / 64));
				});
			}
			const filterGroup = group(P.filter, [noisy, basic ?? noisy, matches, counts, acc]);
			const resolveGroup = group(P.resolve, [noisy, acc, out]);
			const pixelGroups = Math.ceil(n / 64);
			const gx = Math.min(pixelGroups, 65535);
			const gy = Math.ceil(pixelGroups / gx);
			for (let ch = 0; ch < 3; ch++) {
				const enc = device.createCommandEncoder();
				enc.clearBuffer(acc);
				device.queue.submit([enc.finish()]);
				for (let off = 0; off < nRefs; off += FILTER_CHUNK) {
					const end = Math.min(nRefs, off + FILTER_CHUNK);
					setParams(step, ch, off, end);
					await submit((pass) => {
						pass.setPipeline(P.filter);
						pass.setBindGroup(0, filterGroup);
						pass.dispatchWorkgroups(end - off);
					});
				}
				setParams(step, ch, 0, nRefs);
				await submit((pass) => {
					pass.setPipeline(P.resolve);
					pass.setBindGroup(0, resolveGroup);
					pass.dispatchWorkgroups(gx, gy);
				});
			}
		};

		await runStep(1, null, est1);
		if (est2) await runStep(2, est1, est2);
		await checkErrors();
		const est = new Float32Array(await readBuffer(device, est2 ?? est1, planes));
		if (signal.aborted) throw abortError();

		const out = new Uint8ClampedArray(src.length);
		for (let i = 0; i < n; i++) {
			const y = est[i];
			const u = est[n + i];
			const v = est[2 * n + i];
			out[i * 4] = y * K3 + u * K2 + v * K6;
			out[i * 4 + 1] = y * K3 - 2 * v * K6;
			out[i * 4 + 2] = y * K3 - u * K2 + v * K6;
			out[i * 4 + 3] = src[i * 4 + 3];
		}
		return out;
	} finally {
		if (scoped) void device.popErrorScope();
		for (const b of buffers) b.destroy();
	}
}
