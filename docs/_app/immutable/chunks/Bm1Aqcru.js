import{i as e,n as t,r as n,t as r}from"./BP4ORtpf.js";var i=16,a=16,o=2304,s=`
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
`,c=e=>`${s}
@group(0) @binding(1) var<storage, read> src: array<u32>;
@group(0) @binding(2) var<storage, read_write> dst: array<u32>;

@compute @workgroup_size(${i}, ${i})
fn main(@builtin(global_invocation_id) gid: vec3<u32>) {
	if (gid.x >= P_.w || gid.y >= P_.h) { return; }
	let x = i32(gid.x);
	let y = i32(gid.y);
	let r = i32(P_.r);
	var m = vec3<u32>(0u);
	for (var d = -r; d <= r; d++) {
		${e===0?`m = max(m, rgb(src[at(x + d, y)]));`:`m = max(m, rgb(src[at(x, y + d)]));`}
	}
	dst[gid.y * P_.w + gid.x] = pack(m);
}
`,l=e=>`
	let rank = vec3<u32>(P_.rank);
	let size = 2 * i32(P_.r) + 1;
	var p = vec3<u32>(0u);
	for (var bit = 7; bit >= 0; bit--) {
		let cand = p | vec3<u32>(1u << u32(bit));
		var cnt = vec3<u32>(0u);
		for (var dy = 0; dy < size; dy++) {
			for (var dx = 0; dx < size; dx++) {
				cnt += select(vec3<u32>(0u), vec3<u32>(1u), rgb(${e}) < cand);
			}
		}
		p = select(p, cand, cnt < rank);
	}
`,u=`${s}
@group(0) @binding(1) var<storage, read> src: array<u32>;
@group(0) @binding(2) var<storage, read_write> dst: array<u32>;
var<workgroup> tile: array<u32, ${o}>;

@compute @workgroup_size(${i}, ${i})
fn main(
	@builtin(workgroup_id) wid: vec3<u32>,
	@builtin(local_invocation_id) lid: vec3<u32>,
	@builtin(local_invocation_index) li: u32
) {
	let r = i32(P_.r);
	let T = ${i} + 2 * r;
	let ox = i32(wid.x) * ${i} - r;
	let oy = i32(P_.yOff + wid.y * ${i}u) - r;
	for (var i = i32(li); i < T * T; i += 256) {
		tile[i] = src[at(ox + i % T, oy + i / T)];
	}
	workgroupBarrier();
	let gx = wid.x * ${i}u + lid.x;
	let gy = P_.yOff + wid.y * ${i}u + lid.y;
	if (gx >= P_.w || gy >= P_.yEnd) { return; }
	let lx = i32(lid.x);
	let ly = i32(lid.y);
	${l(`tile[(ly + dy) * T + lx + dx]`)}
	dst[gy * P_.w + gx] = pack(p);
}
`,d=`${s}
@group(0) @binding(1) var<storage, read> src: array<u32>;
@group(0) @binding(2) var<storage, read_write> dst: array<u32>;

@compute @workgroup_size(${i}, ${i})
fn main(@builtin(global_invocation_id) gid: vec3<u32>) {
	let gx = gid.x;
	let gy = P_.yOff + gid.y;
	if (gx >= P_.w || gy >= P_.yEnd) { return; }
	let x0 = i32(gx) - i32(P_.r);
	let y0 = i32(gy) - i32(P_.r);
	${l(`src[at(x0 + dx, y0 + dy)]`)}
	dst[gy * P_.w + gx] = pack(p);
}
`,f=`
fn diffAt(i: u32) -> vec3<u32> {
	let a = vec3<i32>(rgb(img[i]));
	let b = vec3<i32>(rgb(bg[i]));
	return vec3<u32>(vec3<i32>(255) - abs(a - b));
}
`,p=`${s}
@group(0) @binding(1) var<storage, read> img: array<u32>;
@group(0) @binding(2) var<storage, read> bg: array<u32>;
@group(0) @binding(3) var<storage, read_write> rng: array<atomic<u32>, 6>;
${f}
@compute @workgroup_size(${i}, ${i})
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
`,m=`${s}
@group(0) @binding(1) var<storage, read> img: array<u32>;
@group(0) @binding(2) var<storage, read> bg: array<u32>;
@group(0) @binding(3) var<storage, read> rng: array<u32, 6>;
@group(0) @binding(4) var<storage, read_write> outp: array<u32>;
${f}
@compute @workgroup_size(${i}, ${i})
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
`,h=new WeakMap;function g(e){let t=h.get(e);if(t)return t;let n=t=>e.createComputePipelineAsync({layout:`auto`,compute:{module:e.createShaderModule({code:t}),entryPoint:`main`}});return t=(async()=>{let[e,t,r,i,a,o]=await Promise.all([n(c(0)),n(c(1)),n(u),n(d),n(p),n(m)]);return{dilateH:e,dilateV:t,medianShared:r,medianGlobal:i,range:a,final:o}})(),t.catch(()=>h.delete(e)),h.set(e,t),t}var _=3e9;async function v(e,o,s,c,l){let u=await t(),d=o*s*4;if(d>u.limits.maxStorageBufferBindingSize)throw Error(`Image too large for this GPU`);let f=await g(u),p=Math.max(0,Math.round(c.dilateRadius)),m=Math.max(0,Math.round(c.medianRadius)),h=2*m+1,v=GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_SRC|GPUBufferUsage.COPY_DST,y=[],b=(e,t=v)=>{let n=u.createBuffer({size:Math.max(16,e),usage:t});return y.push(n),n};u.pushErrorScope(`validation`);let x=!0,S=async()=>{x=!1;let e=await u.popErrorScope();if(e)throw Error(`WebGPU: ${e.message}`)};try{let t=b(d);u.queue.writeBuffer(t,0,e.buffer,e.byteOffset,d);let g=b(d),v=b(d),y=b(d),x=b(d),C=b(24);u.queue.writeBuffer(C,0,new Uint32Array([255,255,255,0,0,0]));let w=(e,t=0,n=s)=>{let r=b(32,GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST);return u.queue.writeBuffer(r,0,new Uint32Array([o,s,e,t,n,h*h+1>>1,c.normalize===0?0:1,0])),r},T=(e,t,n)=>u.createBindGroup({layout:e.getBindGroupLayout(0),entries:[t,...n].map((e,t)=>({binding:t,resource:{buffer:e}}))}),E=Math.ceil(o/i),D=Math.ceil(s/i),O=async(e,t,n=D)=>{if(l.aborted)throw r();let i=u.createCommandEncoder(),a=i.beginComputePass();a.setPipeline(e),a.setBindGroup(0,t),a.dispatchWorkgroups(E,n),a.end(),u.queue.submit([i.finish()])},k=w(p);await O(f.dilateH,T(f.dilateH,k,[t,g])),await O(f.dilateV,T(f.dilateV,k,[g,v]));let A=m<=a?f.medianShared:f.medianGlobal,j=o*h*h*8,M=Math.max(i,Math.floor(_/j/i)*i);for(let e=0;e<s;e+=M){let t=Math.min(s,e+M);await O(A,T(A,w(m,e,t),[v,y]),Math.ceil((t-e)/i)),await u.queue.onSubmittedWorkDone()}let N=w(m);await O(f.range,T(f.range,N,[t,y,C])),await O(f.final,T(f.final,N,[t,y,C,x])),await S();let P=new Uint8ClampedArray(await n(u,x,d));if(l.aborted)throw r();return P}finally{x&&u.popErrorScope();for(let e of y)e.destroy()}}export{v as removeDocShadowsGpu,e as webGpuAvailable};