import"./Dz4-zdJY.js";import{a as e,i as t,n,r,t as i}from"./BD9gRiDA.js";var a=16,o=16,s=2304,c=`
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
`,l=e=>`${c}
@group(0) @binding(1) var<storage, read> src: array<u32>;
@group(0) @binding(2) var<storage, read_write> dst: array<u32>;

@compute @workgroup_size(${a}, ${a})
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
`,u=e=>`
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
`,d=`${c}
@group(0) @binding(1) var<storage, read> src: array<u32>;
@group(0) @binding(2) var<storage, read_write> dst: array<u32>;
var<workgroup> tile: array<u32, ${s}>;

@compute @workgroup_size(${a}, ${a})
fn main(
	@builtin(workgroup_id) wid: vec3<u32>,
	@builtin(local_invocation_id) lid: vec3<u32>,
	@builtin(local_invocation_index) li: u32
) {
	let r = i32(P_.r);
	let T = ${a} + 2 * r;
	let ox = i32(wid.x) * ${a} - r;
	let oy = i32(P_.yOff + wid.y * ${a}u) - r;
	for (var i = i32(li); i < T * T; i += 256) {
		tile[i] = src[at(ox + i % T, oy + i / T)];
	}
	workgroupBarrier();
	let gx = wid.x * ${a}u + lid.x;
	let gy = P_.yOff + wid.y * ${a}u + lid.y;
	if (gx >= P_.w || gy >= P_.yEnd) { return; }
	let lx = i32(lid.x);
	let ly = i32(lid.y);
	${u(`tile[(ly + dy) * T + lx + dx]`)}
	dst[gy * P_.w + gx] = pack(p);
}
`,f=`${c}
@group(0) @binding(1) var<storage, read> src: array<u32>;
@group(0) @binding(2) var<storage, read_write> dst: array<u32>;

@compute @workgroup_size(${a}, ${a})
fn main(@builtin(global_invocation_id) gid: vec3<u32>) {
	let gx = gid.x;
	let gy = P_.yOff + gid.y;
	if (gx >= P_.w || gy >= P_.yEnd) { return; }
	let x0 = i32(gx) - i32(P_.r);
	let y0 = i32(gy) - i32(P_.r);
	${u(`src[at(x0 + dx, y0 + dy)]`)}
	dst[gy * P_.w + gx] = pack(p);
}
`,p=`
fn diffAt(i: u32) -> vec3<u32> {
	let a = vec3<i32>(rgb(img[i]));
	let b = vec3<i32>(rgb(bg[i]));
	return vec3<u32>(vec3<i32>(255) - abs(a - b));
}
`,m=`${c}
@group(0) @binding(1) var<storage, read> img: array<u32>;
@group(0) @binding(2) var<storage, read> bg: array<u32>;
@group(0) @binding(3) var<storage, read_write> rng: array<atomic<u32>, 6>;
${p}
@compute @workgroup_size(${a}, ${a})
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
`,h=`${c}
@group(0) @binding(1) var<storage, read> img: array<u32>;
@group(0) @binding(2) var<storage, read> bg: array<u32>;
@group(0) @binding(3) var<storage, read> rng: array<u32, 6>;
@group(0) @binding(4) var<storage, read_write> outp: array<u32>;
${p}
@compute @workgroup_size(${a}, ${a})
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
`,g=new WeakMap;function _(e){let t=g.get(e);if(t)return t;let n=t=>e.createComputePipelineAsync({layout:`auto`,compute:{module:e.createShaderModule({code:t}),entryPoint:`main`}});return t=(async()=>{let[e,t,r,i,a,o]=await Promise.all([n(l(0)),n(l(1)),n(d),n(f),n(m),n(h)]);return{dilateH:e,dilateV:t,medianShared:r,medianGlobal:i,range:a,final:o}})(),t.catch(()=>g.delete(e)),g.set(e,t),t}var v=3e9;async function y(t,s,c,l,u){let d=await n(),f=s*c*4;if(f>d.limits.maxStorageBufferBindingSize)throw Error(e());let p=await _(d),m=Math.max(0,Math.round(l.dilateRadius)),h=Math.max(0,Math.round(l.medianRadius)),g=2*h+1,y=GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_SRC|GPUBufferUsage.COPY_DST,b=[],x=(e,t=y)=>{let n=d.createBuffer({size:Math.max(16,e),usage:t});return b.push(n),n};d.pushErrorScope(`validation`);let S=!0,C=async()=>{S=!1;let e=await d.popErrorScope();if(e)throw Error(`WebGPU: ${e.message}`)};try{let e=x(f);d.queue.writeBuffer(e,0,t.buffer,t.byteOffset,f);let n=x(f),_=x(f),y=x(f),b=x(f),S=x(24);d.queue.writeBuffer(S,0,new Uint32Array([255,255,255,0,0,0]));let w=(e,t=0,n=c)=>{let r=x(32,GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST);return d.queue.writeBuffer(r,0,new Uint32Array([s,c,e,t,n,g*g+1>>1,l.normalize===0?0:1,0])),r},T=(e,t,n)=>d.createBindGroup({layout:e.getBindGroupLayout(0),entries:[t,...n].map((e,t)=>({binding:t,resource:{buffer:e}}))}),E=Math.ceil(s/a),D=Math.ceil(c/a),O=async(e,t,n=D)=>{if(u.aborted)throw i();let r=d.createCommandEncoder(),a=r.beginComputePass();a.setPipeline(e),a.setBindGroup(0,t),a.dispatchWorkgroups(E,n),a.end(),d.queue.submit([r.finish()])},k=w(m);await O(p.dilateH,T(p.dilateH,k,[e,n])),await O(p.dilateV,T(p.dilateV,k,[n,_]));let A=h<=o?p.medianShared:p.medianGlobal,j=s*g*g*8,M=Math.max(a,Math.floor(v/j/a)*a);for(let e=0;e<c;e+=M){let t=Math.min(c,e+M);await O(A,T(A,w(h,e,t),[_,y]),Math.ceil((t-e)/a)),await d.queue.onSubmittedWorkDone()}let N=w(h);await O(p.range,T(p.range,N,[e,y,S])),await O(p.final,T(p.final,N,[e,y,S,b])),await C();let P=new Uint8ClampedArray(await r(d,b,f));if(u.aborted)throw i();return P}finally{S&&d.popErrorScope();for(let e of b)e.destroy()}}export{y as removeDocShadowsGpu,t as webGpuAvailable};