import{n as e,r as t}from"./DAVThTMA.js";import{i as n,n as r,r as i,t as a}from"./BP4ORtpf.js";var o=64,s=32;function c(e){let t=String(Math.fround(e));return/[.eE]/.test(t)?t:`${t}.0`}function l(){let e=[],t=[];for(let n=0;n<4;n++)for(let r=0;r<4;r++){let i=2*n,a=2*n+1;e.push((i===0?Math.sqrt(1/8):.5)*Math.cos((2*r+1)*i*Math.PI/16)),t.push(.5*Math.cos((2*r+1)*a*Math.PI/16))}return{ce:e,co:t}}var{ce:u,co:d}=l(),f=Array.from(t(2)),p=`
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
`,m=`${p}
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
	var pd: array<f32, ${s}>;
	var pp: array<u32, ${s}>;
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
`,h=e=>e.map(c).join(`, `),g=`${p}
@group(0) @binding(1) var<storage, read> noisy: array<f32>;
@group(0) @binding(2) var<storage, read> basic: array<f32>;
@group(0) @binding(3) var<storage, read> matches: array<u32>;
@group(0) @binding(4) var<storage, read> counts: array<u32>;
@group(0) @binding(5) var<storage, read_write> acc: array<atomic<u32>>;

var<private> CE: array<f32, 16> = array<f32, 16>(${h(u)});
var<private> CO: array<f32, 16> = array<f32, 16>(${h(d)});
var<private> WIN: array<f32, 64> = array<f32, 64>(${h(f)});

var<workgroup> S: array<f32, ${s*o}>;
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

fn haarF(g: ptr<function, array<f32, ${s}>>, count: u32) {
	var tmp: array<f32, ${s}>;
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

fn haarI(g: ptr<function, array<f32, ${s}>>, count: u32) {
	var tmp: array<f32, ${s}>;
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

	var bcol: array<f32, ${s}>;
	var gcol: array<f32, ${s}>;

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
`,_=`${p}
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
`,v=new WeakMap;function y(e){let t=v.get(e);if(t)return t;let n=t=>e.createComputePipelineAsync({layout:`auto`,compute:{module:e.createShaderModule({code:t}),entryPoint:`main`}});return t=(async()=>{let[e,t,r]=await Promise.all([n(m),n(g),n(_)]);return{match:e,filter:t,resolve:r}})(),t.catch(()=>v.delete(e)),v.set(e,t),t}var b=16384,x=8192,S=1/Math.sqrt(3),C=1/Math.sqrt(2),w=1/Math.sqrt(6);function T(e,t){let n=Math.floor((e-8)/t)+1;return(n-1)*t==e-8?n:n+1}async function E(t,n,o,s,c){let l=Math.max(0,s.sigma);if(n<8||o<8||l<.5)return t.slice();if(n>65535||o>65535)throw Error(`Image too large for the GPU path`);let u=await r(),d=n*o,f=d*3*4;if(f>u.limits.maxStorageBufferBindingSize)throw Error(`Image too large for this GPU`);let p=await y(u),m=e[Math.max(0,Math.min(2,Math.round(s.quality)))],h=T(n,m.step),g=h*T(o,m.step),_=new Float32Array(d*3);for(let e=0;e<d;e++){let n=t[e*4],r=t[e*4+1],i=t[e*4+2];_[e]=(n+r+i)*S,_[d+e]=(n-i)*C,_[2*d+e]=(n-2*r+i)*w}let v=GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_SRC|GPUBufferUsage.COPY_DST,E=[],D=(e,t=v)=>{let n=u.createBuffer({size:Math.max(16,e),usage:t});return E.push(n),n};u.pushErrorScope(`validation`);let O=!0,k=async()=>{O=!1;let e=await u.popErrorScope();if(e)throw Error(`WebGPU: ${e.message}`)};try{let e=D(f);u.queue.writeBuffer(e,0,_);let r=D(f),v=s.wiener===0?null:D(f),y=D(d*2*4),T=D(g*Math.max(m.n1,m.n2)*4),E=D(g*4),O=D(64,GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST),A=new ArrayBuffer(64),j=new Uint32Array(A),M=new Int32Array(A),N=new Float32Array(A),P=(e,t,r,i)=>{j[0]=n,j[1]=o,j[2]=h,j[3]=g,j[4]=m.step,M[5]=m.radius,j[6]=e===1?m.n1:m.n2,j[7]=r,N[8]=e===1?l<=40?2500:5e3:400,N[9]=l*l,N[10]=2.7*l,j[11]=+(e===2),j[12]=t,j[13]=d,j[14]=i,u.queue.writeBuffer(O,0,A)},F=(e,t)=>u.createBindGroup({layout:e.getBindGroupLayout(0),entries:[O,...t].map((e,t)=>({binding:t,resource:{buffer:e}}))}),I=0,L=async e=>{if(c.aborted)throw a();let t=u.createCommandEncoder(),n=t.beginComputePass();e(n),n.end(),u.queue.submit([t.finish()]),++I>=4&&(I=0,await u.queue.onSubmittedWorkDone())},R=async(t,n,r)=>{let i=F(p.match,[n??e,T,E]);for(let e=0;e<g;e+=b){let n=Math.min(g,e+b);P(t,0,e,n),await L(t=>{t.setPipeline(p.match),t.setBindGroup(0,i),t.dispatchWorkgroups(Math.ceil((n-e)/64))})}let a=F(p.filter,[e,n??e,T,E,y]),o=F(p.resolve,[e,y,r]),s=Math.ceil(d/64),c=Math.min(s,65535),l=Math.ceil(s/c);for(let e=0;e<3;e++){let n=u.createCommandEncoder();n.clearBuffer(y),u.queue.submit([n.finish()]);for(let n=0;n<g;n+=x){let r=Math.min(g,n+x);P(t,e,n,r),await L(e=>{e.setPipeline(p.filter),e.setBindGroup(0,a),e.dispatchWorkgroups(r-n)})}P(t,e,0,g),await L(e=>{e.setPipeline(p.resolve),e.setBindGroup(0,o),e.dispatchWorkgroups(c,l)})}};await R(1,null,r),v&&await R(2,r,v),await k();let z=new Float32Array(await i(u,v??r,f));if(c.aborted)throw a();let B=new Uint8ClampedArray(t.length);for(let e=0;e<d;e++){let n=z[e],r=z[d+e],i=z[2*d+e];B[e*4]=n*S+r*C+i*w,B[e*4+1]=n*S-2*i*w,B[e*4+2]=n*S-r*C+i*w,B[e*4+3]=t[e*4+3]}return B}finally{O&&u.popErrorScope();for(let e of E)e.destroy()}}export{E as bm3dGpu,n as webGpuAvailable};