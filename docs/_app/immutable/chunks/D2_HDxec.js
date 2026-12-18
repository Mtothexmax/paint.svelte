import{i as e}from"./Dz4-zdJY.js";import{a as t,i as n,n as r,r as i,t as a}from"./BD9gRiDA.js";import{n as o,r as s}from"./COjZTtdM.js";var c=((t={},n={})=>(n.locale??e())===`de`?`Das Bild ist zu groß für die Berechnung auf der Grafikkarte`:`Image too large for the GPU path`),l=64,u=32;function d(e){let t=String(Math.fround(e));return/[.eE]/.test(t)?t:`${t}.0`}function f(){let e=[],t=[];for(let n=0;n<4;n++)for(let r=0;r<4;r++){let i=2*n,a=2*n+1;e.push((i===0?Math.sqrt(1/8):.5)*Math.cos((2*r+1)*i*Math.PI/16)),t.push(.5*Math.cos((2*r+1)*a*Math.PI/16))}return{ce:e,co:t}}var{ce:p,co:m}=f(),h=Array.from(s(2)),g=`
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
`,_=`${g}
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
	var pd: array<f32, ${u}>;
	var pp: array<u32, ${u}>;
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
`,v=e=>e.map(d).join(`, `),y=`${g}
@group(0) @binding(1) var<storage, read> noisy: array<f32>;
@group(0) @binding(2) var<storage, read> basic: array<f32>;
@group(0) @binding(3) var<storage, read> matches: array<u32>;
@group(0) @binding(4) var<storage, read> counts: array<u32>;
@group(0) @binding(5) var<storage, read_write> acc: array<atomic<u32>>;

var<private> CE: array<f32, 16> = array<f32, 16>(${v(p)});
var<private> CO: array<f32, 16> = array<f32, 16>(${v(m)});
var<private> WIN: array<f32, 64> = array<f32, 64>(${v(h)});

var<workgroup> S: array<f32, ${u*l}>;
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

fn haarF(g: ptr<function, array<f32, ${u}>>, count: u32) {
	var tmp: array<f32, ${u}>;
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

fn haarI(g: ptr<function, array<f32, ${u}>>, count: u32) {
	var tmp: array<f32, ${u}>;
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

	var bcol: array<f32, ${u}>;
	var gcol: array<f32, ${u}>;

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
`,b=`${g}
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
`,x=new WeakMap;function S(e){let t=x.get(e);if(t)return t;let n=t=>e.createComputePipelineAsync({layout:`auto`,compute:{module:e.createShaderModule({code:t}),entryPoint:`main`}});return t=(async()=>{let[e,t,r]=await Promise.all([n(_),n(y),n(b)]);return{match:e,filter:t,resolve:r}})(),t.catch(()=>x.delete(e)),x.set(e,t),t}var C=16384,w=8192,T=1/Math.sqrt(3),E=1/Math.sqrt(2),D=1/Math.sqrt(6);function O(e,t){let n=Math.floor((e-8)/t)+1;return(n-1)*t==e-8?n:n+1}async function k(e,n,s,l,u){let d=Math.max(0,l.sigma);if(n<8||s<8||d<.5)return e.slice();if(n>65535||s>65535)throw Error(c());let f=await r(),p=n*s,m=p*3*4;if(m>f.limits.maxStorageBufferBindingSize)throw Error(t());let h=await S(f),g=o[Math.max(0,Math.min(2,Math.round(l.quality)))],_=O(n,g.step),v=_*O(s,g.step),y=new Float32Array(p*3);for(let t=0;t<p;t++){let n=e[t*4],r=e[t*4+1],i=e[t*4+2];y[t]=(n+r+i)*T,y[p+t]=(n-i)*E,y[2*p+t]=(n-2*r+i)*D}let b=GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_SRC|GPUBufferUsage.COPY_DST,x=[],k=(e,t=b)=>{let n=f.createBuffer({size:Math.max(16,e),usage:t});return x.push(n),n};f.pushErrorScope(`validation`);let A=!0,j=async()=>{A=!1;let e=await f.popErrorScope();if(e)throw Error(`WebGPU: ${e.message}`)};try{let t=k(m);f.queue.writeBuffer(t,0,y);let r=k(m),o=l.wiener===0?null:k(m),c=k(p*2*4),b=k(v*Math.max(g.n1,g.n2)*4),x=k(v*4),S=k(64,GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST),O=new ArrayBuffer(64),A=new Uint32Array(O),M=new Int32Array(O),N=new Float32Array(O),P=(e,t,r,i)=>{A[0]=n,A[1]=s,A[2]=_,A[3]=v,A[4]=g.step,M[5]=g.radius,A[6]=e===1?g.n1:g.n2,A[7]=r,N[8]=e===1?d<=40?2500:5e3:400,N[9]=d*d,N[10]=2.7*d,A[11]=+(e===2),A[12]=t,A[13]=p,A[14]=i,f.queue.writeBuffer(S,0,O)},F=(e,t)=>f.createBindGroup({layout:e.getBindGroupLayout(0),entries:[S,...t].map((e,t)=>({binding:t,resource:{buffer:e}}))}),I=0,L=async e=>{if(u.aborted)throw a();let t=f.createCommandEncoder(),n=t.beginComputePass();e(n),n.end(),f.queue.submit([t.finish()]),++I>=4&&(I=0,await f.queue.onSubmittedWorkDone())},R=async(e,n,r)=>{let i=F(h.match,[n??t,b,x]);for(let t=0;t<v;t+=C){let n=Math.min(v,t+C);P(e,0,t,n),await L(e=>{e.setPipeline(h.match),e.setBindGroup(0,i),e.dispatchWorkgroups(Math.ceil((n-t)/64))})}let a=F(h.filter,[t,n??t,b,x,c]),o=F(h.resolve,[t,c,r]),s=Math.ceil(p/64),l=Math.min(s,65535),u=Math.ceil(s/l);for(let t=0;t<3;t++){let n=f.createCommandEncoder();n.clearBuffer(c),f.queue.submit([n.finish()]);for(let n=0;n<v;n+=w){let r=Math.min(v,n+w);P(e,t,n,r),await L(e=>{e.setPipeline(h.filter),e.setBindGroup(0,a),e.dispatchWorkgroups(r-n)})}P(e,t,0,v),await L(e=>{e.setPipeline(h.resolve),e.setBindGroup(0,o),e.dispatchWorkgroups(l,u)})}};await R(1,null,r),o&&await R(2,r,o),await j();let z=new Float32Array(await i(f,o??r,m));if(u.aborted)throw a();let B=new Uint8ClampedArray(e.length);for(let t=0;t<p;t++){let n=z[t],r=z[p+t],i=z[2*p+t];B[t*4]=n*T+r*E+i*D,B[t*4+1]=n*T-2*i*D,B[t*4+2]=n*T-r*E+i*D,B[t*4+3]=e[t*4+3]}return B}finally{A&&f.popErrorScope();for(let e of x)e.destroy()}}export{k as bm3dGpu,n as webGpuAvailable};