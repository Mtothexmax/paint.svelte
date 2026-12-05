// Layer: effects/gpu. Content-Aware Fill on WebGPU.
//
// Same method and orchestration as ../cpu/contentAwareFill.ts (multi-scale
// PatchMatch completion, Wexler et al. 2007 / Barnes et al. 2009) — the CPU
// still builds the pyramid, the hole/source masks, the coarse pre-fill and
// the coarse→fine NNF upsampling (all cheap). The two expensive steps run as
// compute shaders:
//
//   * PatchMatch: every target patch is processed IN PARALLEL. Sequential
//     scan-line propagation becomes jump-flood propagation (Barnes et al.,
//     "The Generalized PatchMatch Correspondence Algorithm", 2010): each pass
//     looks at the neighbours at distance k (k = 8, 4, 2, 1, …), ping-ponging
//     between two NNF buffers, plus an exponentially shrinking random search.
//   * Voting: one thread per hole pixel gathers the colours all overlapping
//     matched patches propose, weighted by patch similarity.
//
// Anything going wrong (no WebGPU, buffer limits, device lost) throws; the
// caller falls back to the CPU worker.

import {
	composeResult,
	emIterations,
	fieldForLevel,
	onionPeel,
	prepareFill,
	randomInit,
	upsampleField,
	type ContentAwareOptions,
	type Field,
	type Level
} from '../cpu/contentAwareFill';

const WG = 64;

const PRELUDE = /* wgsl */ `
struct P {
	w: u32, h: u32, r: i32, count: u32,
	k: i32, iter: u32, seed: u32, maxR: i32,
	invTwoSigma2: f32, weighted: u32, nwgX: u32, pad: u32,
};
@group(0) @binding(0) var<uniform> P_: P;

fn inb(q: vec2<i32>) -> bool {
	return q.x >= 0 && q.y >= 0 && q.x < i32(P_.w) && q.y < i32(P_.h);
}
fn idx(q: vec2<i32>) -> u32 { return u32(q.y) * P_.w + u32(q.x); }
fn linearId(wid: vec3<u32>, lid: vec3<u32>) -> u32 { return (wid.y * P_.nwgX + wid.x) * ${WG}u + lid.x; }
`;

/** Patch SSD; target pixels outside the image are skipped, sources are
 * always complete patches (guaranteed by the valid mask). */
const DIST = /* wgsl */ `
fn dist(t: vec2<i32>, s: vec2<i32>, cut: f32) -> f32 {
	var d = 0.0;
	let r = P_.r;
	for (var dy = -r; dy <= r; dy++) {
		let yy = t.y + dy;
		if (yy < 0 || yy >= i32(P_.h)) { continue; }
		for (var dx = -r; dx <= r; dx++) {
			let xx = t.x + dx;
			if (xx < 0 || xx >= i32(P_.w)) { continue; }
			let a = img[u32(yy) * P_.w + u32(xx)] - img[u32(s.y + dy) * P_.w + u32(s.x + dx)];
			d += dot(a, a);
		}
		if (d >= cut) { return d; }
	}
	return d;
}
`;

const REFRESH = /* wgsl */ `${PRELUDE}
@group(0) @binding(1) var<storage, read> img: array<vec4<f32>>;
@group(0) @binding(2) var<storage, read> targets: array<u32>;
@group(0) @binding(3) var<storage, read> nnf: array<vec2<i32>>;
@group(0) @binding(4) var<storage, read_write> nnd: array<f32>;
${DIST}
@compute @workgroup_size(${WG})
fn main(@builtin(workgroup_id) wid: vec3<u32>, @builtin(local_invocation_id) lid: vec3<u32>) {
	let i = linearId(wid, lid);
	if (i >= P_.count) { return; }
	let p = targets[i];
	let t = vec2<i32>(i32(p % P_.w), i32(p / P_.w));
	nnd[p] = dist(t, nnf[p], 3.0e38);
}
`;

const PM = /* wgsl */ `${PRELUDE}
@group(0) @binding(1) var<storage, read> img: array<vec4<f32>>;
@group(0) @binding(2) var<storage, read> targets: array<u32>;
@group(0) @binding(3) var<storage, read> nnfIn: array<vec2<i32>>;
@group(0) @binding(4) var<storage, read> nndIn: array<f32>;
@group(0) @binding(5) var<storage, read_write> nnfOut: array<vec2<i32>>;
@group(0) @binding(6) var<storage, read_write> nndOut: array<f32>;
@group(0) @binding(7) var<storage, read> valid: array<u32>;
${DIST}
fn pcg(v: u32) -> u32 {
	let s = v * 747796405u + 2891336453u;
	let w = ((s >> ((s >> 28u) + 4u)) ^ s) * 277803737u;
	return (w >> 22u) ^ w;
}
fn tryCand(t: vec2<i32>, c: vec2<i32>, best: ptr<function, vec2<i32>>, bd: ptr<function, f32>) {
	if (!inb(c)) { return; }
	if (valid[idx(c)] == 0u) { return; }
	if (c.x == (*best).x && c.y == (*best).y) { return; }
	let d = dist(t, c, *bd);
	if (d < *bd) { *bd = d; *best = c; }
}
@compute @workgroup_size(${WG})
fn main(@builtin(workgroup_id) wid: vec3<u32>, @builtin(local_invocation_id) lid: vec3<u32>) {
	let i = linearId(wid, lid);
	if (i >= P_.count) { return; }
	let p = targets[i];
	let t = vec2<i32>(i32(p % P_.w), i32(p / P_.w));
	var best = nnfIn[p];
	var bd = nndIn[p];
	// Jump-flood propagation from the neighbours at distance k.
	let k = P_.k;
	let offs = array<vec2<i32>, 4>(vec2<i32>(k, 0), vec2<i32>(-k, 0), vec2<i32>(0, k), vec2<i32>(0, -k));
	for (var j = 0; j < 4; j++) {
		let q = t + offs[j];
		if (!inb(q)) { continue; }
		let c = nnfIn[idx(q)];
		if (c.x < 0) { continue; }
		tryCand(t, c - offs[j], &best, &bd);
	}
	// Random search around the best match, radius halving each step.
	var st = pcg(p ^ (P_.iter * 2654435769u) ^ P_.seed);
	var rad = P_.maxR;
	loop {
		if (rad < 1) { break; }
		st = pcg(st);
		let ux = f32(st) / 4294967296.0;
		st = pcg(st);
		let uy = f32(st) / 4294967296.0;
		let o = vec2<i32>(i32(round((ux * 2.0 - 1.0) * f32(rad))), i32(round((uy * 2.0 - 1.0) * f32(rad))));
		tryCand(t, best + o, &best, &bd);
		rad = rad / 2;
	}
	nnfOut[p] = best;
	nndOut[p] = bd;
}
`;

const VOTE = /* wgsl */ `${PRELUDE}
@group(0) @binding(1) var<storage, read_write> img: array<vec4<f32>>;
@group(0) @binding(2) var<storage, read> holes: array<u32>;
@group(0) @binding(3) var<storage, read> nnf: array<vec2<i32>>;
@group(0) @binding(4) var<storage, read> nnd: array<f32>;
@compute @workgroup_size(${WG})
fn main(@builtin(workgroup_id) wid: vec3<u32>, @builtin(local_invocation_id) lid: vec3<u32>) {
	let i = linearId(wid, lid);
	if (i >= P_.count) { return; }
	let p = holes[i];
	let pp = vec2<i32>(i32(p % P_.w), i32(p / P_.w));
	var acc = vec4<f32>(0.0);
	var ws = 0.0;
	let r = P_.r;
	for (var dy = -r; dy <= r; dy++) {
		for (var dx = -r; dx <= r; dx++) {
			let t = pp + vec2<i32>(dx, dy);
			if (!inb(t)) { continue; }
			let ti = idx(t);
			let c = nnf[ti];
			if (c.x < 0) { continue; }
			// the source pixel this patch proposes for p (never a hole pixel)
			let s = c - vec2<i32>(dx, dy);
			var wgt = 1.0;
			if (P_.weighted == 1u) { wgt = exp(-nnd[ti] * P_.invTwoSigma2) + 1e-6; }
			acc += wgt * img[idx(s)];
			ws += wgt;
		}
	}
	if (ws > 0.0) { img[p] = acc / ws; }
}
`;

// --------------------------------------------------------------- device

let devicePromise: Promise<GPUDevice> | null = null;

async function getDevice(): Promise<GPUDevice> {
	if (devicePromise) return devicePromise;
	devicePromise = (async () => {
		if (typeof navigator === 'undefined' || !navigator.gpu) throw new Error('WebGPU unavailable');
		const adapter = await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' });
		if (!adapter) throw new Error('No WebGPU adapter');
		const device = await adapter.requestDevice({
			requiredLimits: {
				maxStorageBufferBindingSize: adapter.limits.maxStorageBufferBindingSize,
				maxBufferSize: adapter.limits.maxBufferSize,
				maxStorageBuffersPerShaderStage: Math.min(8, adapter.limits.maxStorageBuffersPerShaderStage)
			}
		});
		device.lost.then(() => {
			devicePromise = null; // next run gets a fresh device
		});
		return device;
	})();
	devicePromise.catch(() => (devicePromise = null));
	return devicePromise;
}

export function webGpuAvailable(): boolean {
	return typeof navigator !== 'undefined' && !!navigator.gpu;
}

// ------------------------------------------------------------- pipelines

interface Pipes {
	refresh: GPUComputePipeline;
	pm: GPUComputePipeline;
	vote: GPUComputePipeline;
}
const pipeCache = new WeakMap<GPUDevice, Pipes>();

function pipes(device: GPUDevice): Pipes {
	let p = pipeCache.get(device);
	if (p) return p;
	const make = (code: string) =>
		device.createComputePipeline({
			layout: 'auto',
			compute: { module: device.createShaderModule({ code }), entryPoint: 'main' }
		});
	p = { refresh: make(REFRESH), pm: make(PM), vote: make(VOTE) };
	pipeCache.set(device, p);
	return p;
}

// ------------------------------------------------------------- run

function abortError(): Error {
	return new DOMException('Aborted', 'AbortError');
}

async function readBuffer(device: GPUDevice, src: GPUBuffer, size: number): Promise<ArrayBuffer> {
	const staging = device.createBuffer({ size, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ });
	const enc = device.createCommandEncoder();
	enc.copyBufferToBuffer(src, 0, staging, 0, size);
	device.queue.submit([enc.finish()]);
	await staging.mapAsync(GPUMapMode.READ);
	const out = staging.getMappedRange().slice(0);
	staging.unmap();
	staging.destroy();
	return out;
}

export async function contentAwareFillGpu(
	src: Uint8ClampedArray,
	mask: Uint8Array | undefined,
	w: number,
	h: number,
	o: ContentAwareOptions,
	signal: AbortSignal
): Promise<Uint8ClampedArray> {
	const device = await getDevice();
	if (w * h * 16 > device.limits.maxStorageBufferBindingSize) throw new Error('Image too large for this GPU');
	const P = pipes(device);
	const plan = prepareFill(src, mask, w, h, o);
	const { levels, r, rand } = plan;
	const seed = (Math.round(o.seed) * 7919 + 17) >>> 0;
	const uniform = device.createBuffer({ size: 48, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
	const owned: GPUBuffer[] = [uniform];
	const buf = (size: number, usage: number, data?: ArrayBufferView) => {
		const b = device.createBuffer({ size: Math.max(16, Math.ceil(size / 4) * 4), usage });
		if (data) device.queue.writeBuffer(b, 0, data.buffer, data.byteOffset, data.byteLength);
		owned.push(b);
		return b;
	};
	const S = GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST | GPUBufferUsage.COPY_SRC;
	let iterCounter = 0;

	const dispatch = (
		pipe: GPUComputePipeline,
		entries: GPUBuffer[],
		count: number,
		params: { k?: number; weighted?: boolean; invTwoSigma2?: number; l: Level }
	) => {
		if (count === 0) return;
		const groups = Math.ceil(count / WG);
		const nwgX = Math.min(groups, 65535);
		const nwgY = Math.ceil(groups / nwgX);
		const u = new ArrayBuffer(48);
		const dv = new DataView(u);
		dv.setUint32(0, params.l.w, true);
		dv.setUint32(4, params.l.h, true);
		dv.setInt32(8, r, true);
		dv.setUint32(12, count, true);
		dv.setInt32(16, params.k ?? 1, true);
		dv.setUint32(20, iterCounter++, true);
		dv.setUint32(24, seed, true);
		dv.setInt32(28, Math.max(params.l.w, params.l.h), true);
		dv.setFloat32(32, params.invTwoSigma2 ?? 0, true);
		dv.setUint32(36, params.weighted ? 1 : 0, true);
		dv.setUint32(40, nwgX, true);
		device.queue.writeBuffer(uniform, 0, u);
		const bind = device.createBindGroup({
			layout: pipe.getBindGroupLayout(0),
			entries: [uniform, ...entries].map((b, i) => ({ binding: i, resource: { buffer: b } }))
		});
		const enc = device.createCommandEncoder();
		const pass = enc.beginComputePass();
		pass.setPipeline(pipe);
		pass.setBindGroup(0, bind);
		pass.dispatchWorkgroups(nwgX, nwgY);
		pass.end();
		device.queue.submit([enc.finish()]);
	};

	try {
		let prev: { l: Level; f: Field } | null = null;
		for (let li = levels.length - 1; li >= 0; li--) {
			if (signal.aborted) throw abortError();
			const l = levels[li];
			const n = l.w * l.h;
			const f = fieldForLevel(plan, li, o.sampleRadius);
			if (f.validList.length === 0) {
				onionPeel(l);
				prev = null;
				continue;
			}
			const first = !prev;
			if (first) {
				randomInit(l, f, rand);
				onionPeel(l); // start values for the coarsest level
			} else {
				// No pre-fill needed: every hole pixel is the centre of its own
				// target patch, so the initial vote below reaches all of them.
				upsampleField(l, f, prev!.l, prev!.f, rand);
			}

			// Level buffers.
			const nnfInit = new Int32Array(n * 2).fill(-1);
			for (let i = 0; i < f.targets.length; i++) {
				const p = f.targets[i];
				nnfInit[p * 2] = f.nnx[p];
				nnfInit[p * 2 + 1] = f.nny[p];
			}
			const holeList: number[] = [];
			for (let p = 0; p < n; p++) if (l.hole[p]) holeList.push(p);
			const holes = Uint32Array.from(holeList);
			const validU = new Uint32Array(n);
			for (let p = 0; p < n; p++) validU[p] = f.valid[p];
			const T = f.targets.length;

			const img = buf(n * 16, S, l.img);
			const valid = buf(n * 4, S, validU);
			const targets = buf(T * 4, S, new Uint32Array(f.targets.buffer, f.targets.byteOffset, T));
			const holesB = buf(holes.length * 4, S, holes);
			let nnfA = buf(n * 8, S, nnfInit);
			let nnfB = buf(n * 8, S, nnfInit);
			let nndA = buf(n * 4, S);
			let nndB = buf(n * 4, S);

			if (!first) dispatch(P.vote, [img, holesB, nnfA, nndA], holes.length, { l, weighted: false });

			const ems = emIterations(li, levels.length);
			for (let em = 0; em < ems; em++) {
				if (signal.aborted) throw abortError();
				dispatch(P.refresh, [img, targets, nnfA, nndA], T, { l });
				const jumps = em === 0 ? [8, 4, 2, 1, 8, 4, 2, 1] : [4, 2, 1, 1];
				for (const k of jumps) {
					dispatch(P.pm, [img, targets, nnfA, nndA, nnfB, nndB, valid], T, { l, k });
					[nnfA, nnfB] = [nnfB, nnfA];
					[nndA, nndB] = [nndB, nndA];
				}
				// Similarity weight scale: 75th percentile of the match distances.
				const dists = new Float32Array(await readBuffer(device, nndA, n * 4));
				const sample: number[] = [];
				const stride = Math.max(1, Math.floor(T / 2000));
				for (let i = 0; i < T; i += stride) {
					const d = dists[f.targets[i]];
					if (Number.isFinite(d)) sample.push(d);
				}
				sample.sort((a, b) => a - b);
				const sigma2 = Math.max(1, sample[Math.floor(sample.length * 0.75)] ?? 1);
				dispatch(P.vote, [img, holesB, nnfA, nndA], holes.length, {
					l,
					weighted: true,
					invTwoSigma2: 1 / (2 * sigma2)
				});
			}

			// Bring the NNF back for the next level, the image for the final result.
			const nnf = new Int32Array(await readBuffer(device, nnfA, n * 8));
			for (let i = 0; i < T; i++) {
				const p = f.targets[i];
				f.nnx[p] = nnf[p * 2];
				f.nny[p] = nnf[p * 2 + 1];
			}
			if (li === 0) l.img.set(new Float32Array(await readBuffer(device, img, n * 16)));
			for (const b of [img, valid, targets, holesB, nnfA, nnfB, nndA, nndB]) {
				b.destroy();
				owned.splice(owned.indexOf(b), 1);
			}
			prev = { l, f };
		}
		return composeResult(src, levels[0]);
	} finally {
		for (const b of owned) b.destroy();
	}
}
