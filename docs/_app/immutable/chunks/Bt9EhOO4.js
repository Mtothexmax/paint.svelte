function e(e){let t=e|0||2654435769;return()=>(t^=t<<13,t^=t>>>17,t^=t<<5,(t>>>0)/4294967296)}function t(e,t,n,r){if(r<=0)return e.slice();let i=new Uint8Array(t*n),a=new Uint8Array(t*n);for(let a=0;a<n;a++){let n=a*t,o=-1e9;for(let a=0;a<t;a++)e[n+a]&&(o=a),a-o<=r&&(i[n+a]=1);o=1e9;for(let a=t-1;a>=0;a--)e[n+a]&&(o=a),o-a<=r&&(i[n+a]=1)}for(let e=0;e<t;e++){let o=-1e9;for(let s=0;s<n;s++)i[s*t+e]&&(o=s),s-o<=r&&(a[s*t+e]=1);o=1e9;for(let s=n-1;s>=0;s--)i[s*t+e]&&(o=s),o-s<=r&&(a[s*t+e]=1)}return a}function n(e){let t=Math.max(1,e.w>>1),n=Math.max(1,e.h>>1),r=new Float32Array(t*n*4),i=new Uint8Array(t*n);for(let a=0;a<n;a++)for(let n=0;n<t;n++){let o=0,s=0,c=0,l=0,u=0,d=0;for(let t=0;t<2;t++)for(let r=0;r<2;r++){let i=Math.min(e.w-1,2*n+r),f=Math.min(e.h-1,2*a+t)*e.w+i;if(e.hole[f]){o=1;continue}c+=e.img[f*4],l+=e.img[f*4+1],u+=e.img[f*4+2],d+=e.img[f*4+3],s++}let f=a*t+n;i[f]=o,s&&(r[f*4]=c/s,r[f*4+1]=l/s,r[f*4+2]=u/s,r[f*4+3]=d/s)}return{w:t,h:n,img:r,hole:i}}function r(e){let{w:t,h:n,img:r}=e,i=new Uint8Array(t*n),a=[];for(let r=0;r<t*n;r++)i[r]=+!e.hole[r];for(let e=0;e<t*n;e++)i[e]||a.push(e);let o=t+n+2;for(;a.length&&o-->0;){let e=[],o=[];for(let s of a){let a=s%t,c=s/t|0,l=0,u=0,d=0,f=0,p=0;for(let e=-1;e<=1;e++)for(let o=-1;o<=1;o++){let s=a+o,m=c+e;if(s<0||m<0||s>=t||m>=n)continue;let h=m*t+s;i[h]&&(u+=r[h*4],d+=r[h*4+1],f+=r[h*4+2],p+=r[h*4+3],l++)}l?(r[s*4]=u/l,r[s*4+1]=d/l,r[s*4+2]=f/l,r[s*4+3]=p/l,e.push(s)):o.push(s)}if(!e.length)break;for(let t of e)i[t]=1;a=o}}function i(e,n,r){let{w:i,h:a}=e,o=t(e.hole,i,a,n),s=new Uint8Array(i*a),c=[],l=[];for(let e=0;e<a;e++)for(let t=0;t<i;t++){let u=e*i+t;if(o[u]){l.push(u);continue}t<n||e<n||t>=i-n||e>=a-n||r&&(t<r.x0||t>r.x1||e<r.y0||e>r.y1)||(s[u]=1,c.push(u))}return{targets:Int32Array.from(l),nnx:new Int32Array(i*a),nny:new Int32Array(i*a),nnd:new Float32Array(i*a).fill(1/0),valid:s,validList:Int32Array.from(c)}}function a(e,t,n){let{w:r}=e,i=t.validList;for(let e=0;e<t.targets.length;e++){let a=t.targets[e],o=i[Math.floor(n()*i.length)];t.nnx[a]=o%r,t.nny[a]=o/r|0}}function o(r,i,a,o,s){if(!i)throw Error(`Select the area to fill first.`);let c=a*o,l=Math.max(1,Math.floor(Math.max(3,Math.round(s.patchSize))/2)),u=e(Math.round(s.seed)+1),d=new Uint8Array(c),f=0;for(let e=0;e<c;e++)i[e]>0&&(d[e]=1);d=t(d,a,o,Math.max(0,Math.round(s.expand)));let p=a,m=o,h=-1,g=-1;for(let e=0;e<o;e++)for(let t=0;t<a;t++)d[e*a+t]&&(f++,t<p&&(p=t),t>h&&(h=t),e<m&&(m=e),e>g&&(g=e));if(f===0)throw Error(`Select the area to fill first.`);if(f===c)throw Error(`The selection covers the whole image — nothing left to sample from.`);let _=new Float32Array(c*4);for(let e=0;e<c*4;e++)_[e]=r[e];let v=[{w:a,h:o,img:_,hole:d}],y=Math.max(h-p+1,g-m+1);for(;y>4*l&&Math.min(v[v.length-1].w,v[v.length-1].h)>=8*l+8;)v.push(n(v[v.length-1])),y=Math.ceil(y/2);return{levels:v,r:l,box:{x0:p,y0:m,x1:h,y1:g},rand:u}}function s(e,t,n){let r=e.levels[t],a=1<<t,o=n>0?Math.ceil(n/a):0,s=e.box,c=o>0?{x0:Math.floor(s.x0/a)-o,y0:Math.floor(s.y0/a)-o,x1:Math.ceil(s.x1/a)+o,y1:Math.ceil(s.y1/a)+o}:null,l=i(r,e.r,c);return l.validList.length===0&&c&&(l=i(r,e.r,null)),l}function c(e,t,n,r,i){for(let a=0;a<t.targets.length;a++){let o=t.targets[a],s=o%e.w,c=o/e.w|0,l=Math.min(n.w-1,s>>1),u=Math.min(n.h-1,c>>1)*n.w+l,d=2*r.nnx[u]+(s&1),f=2*r.nny[u]+(c&1);if(!(d>=0&&f>=0&&d<e.w&&f<e.h&&t.valid[f*e.w+d])){let n=t.validList[Math.floor(i()*t.validList.length)];d=n%e.w,f=n/e.w|0}t.nnx[o]=d,t.nny[o]=f}}function l(e,t){return e===t-1?6:e===0?2:3}function u(e,t){let n=new Uint8ClampedArray(e.length);n.set(e);let r=t.img,i=t.w*t.h;for(let e=0;e<i;e++)t.hole[e]&&(n[e*4]=r[e*4],n[e*4+1]=r[e*4+1],n[e*4+2]=r[e*4+2],n[e*4+3]=r[e*4+3]);return n}var d=64,f=`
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
fn linearId(wid: vec3<u32>, lid: vec3<u32>) -> u32 { return (wid.y * P_.nwgX + wid.x) * ${d}u + lid.x; }
`,p=`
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
`,m=`${f}
@group(0) @binding(1) var<storage, read> img: array<vec4<f32>>;
@group(0) @binding(2) var<storage, read> targets: array<u32>;
@group(0) @binding(3) var<storage, read> nnf: array<vec2<i32>>;
@group(0) @binding(4) var<storage, read_write> nnd: array<f32>;
${p}
@compute @workgroup_size(${d})
fn main(@builtin(workgroup_id) wid: vec3<u32>, @builtin(local_invocation_id) lid: vec3<u32>) {
	let i = linearId(wid, lid);
	if (i >= P_.count) { return; }
	let p = targets[i];
	let t = vec2<i32>(i32(p % P_.w), i32(p / P_.w));
	nnd[p] = dist(t, nnf[p], 3.0e38);
}
`,h=`${f}
@group(0) @binding(1) var<storage, read> img: array<vec4<f32>>;
@group(0) @binding(2) var<storage, read> targets: array<u32>;
@group(0) @binding(3) var<storage, read> nnfIn: array<vec2<i32>>;
@group(0) @binding(4) var<storage, read> nndIn: array<f32>;
@group(0) @binding(5) var<storage, read_write> nnfOut: array<vec2<i32>>;
@group(0) @binding(6) var<storage, read_write> nndOut: array<f32>;
@group(0) @binding(7) var<storage, read> valid: array<u32>;
${p}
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
@compute @workgroup_size(${d})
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
`,g=`${f}
@group(0) @binding(1) var<storage, read_write> img: array<vec4<f32>>;
@group(0) @binding(2) var<storage, read> holes: array<u32>;
@group(0) @binding(3) var<storage, read> nnf: array<vec2<i32>>;
@group(0) @binding(4) var<storage, read> nnd: array<f32>;
@compute @workgroup_size(${d})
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
`,_=null;async function v(){return _||(_=(async()=>{if(typeof navigator>`u`||!navigator.gpu)throw Error(`WebGPU unavailable`);let e=await navigator.gpu.requestAdapter({powerPreference:`high-performance`});if(!e)throw Error(`No WebGPU adapter`);let t=await e.requestDevice({requiredLimits:{maxStorageBufferBindingSize:e.limits.maxStorageBufferBindingSize,maxBufferSize:e.limits.maxBufferSize,maxStorageBuffersPerShaderStage:Math.min(8,e.limits.maxStorageBuffersPerShaderStage)}});return t.lost.then(()=>{_=null}),t})(),_.catch(()=>_=null),_)}function y(){return typeof navigator<`u`&&!!navigator.gpu}var b=new WeakMap;function x(e){let t=b.get(e);if(t)return t;let n=t=>e.createComputePipeline({layout:`auto`,compute:{module:e.createShaderModule({code:t}),entryPoint:`main`}});return t={refresh:n(m),pm:n(h),vote:n(g)},b.set(e,t),t}function S(){return new DOMException(`Aborted`,`AbortError`)}async function C(e,t,n){let r=e.createBuffer({size:n,usage:GPUBufferUsage.COPY_DST|GPUBufferUsage.MAP_READ}),i=e.createCommandEncoder();i.copyBufferToBuffer(t,0,r,0,n),e.queue.submit([i.finish()]),await r.mapAsync(GPUMapMode.READ);let a=r.getMappedRange().slice(0);return r.unmap(),r.destroy(),a}async function w(e,t,n,i,f,p){let m=await v();if(n*i*16>m.limits.maxStorageBufferBindingSize)throw Error(`Image too large for this GPU`);let h=x(m),g=o(e,t,n,i,f),{levels:_,r:y,rand:b}=g,w=Math.round(f.seed)*7919+17>>>0,T=m.createBuffer({size:48,usage:GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST}),E=[T],D=(e,t,n)=>{let r=m.createBuffer({size:Math.max(16,Math.ceil(e/4)*4),usage:t});return n&&m.queue.writeBuffer(r,0,n.buffer,n.byteOffset,n.byteLength),E.push(r),r},O=GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_DST|GPUBufferUsage.COPY_SRC,k=0,A=(e,t,n,r)=>{if(n===0)return;let i=Math.ceil(n/d),a=Math.min(i,65535),o=Math.ceil(i/a),s=new ArrayBuffer(48),c=new DataView(s);c.setUint32(0,r.l.w,!0),c.setUint32(4,r.l.h,!0),c.setInt32(8,y,!0),c.setUint32(12,n,!0),c.setInt32(16,r.k??1,!0),c.setUint32(20,k++,!0),c.setUint32(24,w,!0),c.setInt32(28,Math.max(r.l.w,r.l.h),!0),c.setFloat32(32,r.invTwoSigma2??0,!0),c.setUint32(36,+!!r.weighted,!0),c.setUint32(40,a,!0),m.queue.writeBuffer(T,0,s);let l=m.createBindGroup({layout:e.getBindGroupLayout(0),entries:[T,...t].map((e,t)=>({binding:t,resource:{buffer:e}}))}),u=m.createCommandEncoder(),f=u.beginComputePass();f.setPipeline(e),f.setBindGroup(0,l),f.dispatchWorkgroups(a,o),f.end(),m.queue.submit([u.finish()])};try{let t=null;for(let e=_.length-1;e>=0;e--){if(p.aborted)throw S();let n=_[e],i=n.w*n.h,o=s(g,e,f.sampleRadius);if(o.validList.length===0){r(n),t=null;continue}let u=!t;u?(a(n,o,b),r(n)):c(n,o,t.l,t.f,b);let d=new Int32Array(i*2).fill(-1);for(let e=0;e<o.targets.length;e++){let t=o.targets[e];d[t*2]=o.nnx[t],d[t*2+1]=o.nny[t]}let v=[];for(let e=0;e<i;e++)n.hole[e]&&v.push(e);let y=Uint32Array.from(v),x=new Uint32Array(i);for(let e=0;e<i;e++)x[e]=o.valid[e];let w=o.targets.length,T=D(i*16,O,n.img),k=D(i*4,O,x),j=D(w*4,O,new Uint32Array(o.targets.buffer,o.targets.byteOffset,w)),M=D(y.length*4,O,y),N=D(i*8,O,d),P=D(i*8,O,d),F=D(i*4,O),I=D(i*4,O);u||A(h.vote,[T,M,N,F],y.length,{l:n,weighted:!1});let L=l(e,_.length);for(let e=0;e<L;e++){if(p.aborted)throw S();A(h.refresh,[T,j,N,F],w,{l:n});let t=e===0?[8,4,2,1,8,4,2,1]:[4,2,1,1];for(let e of t)A(h.pm,[T,j,N,F,P,I,k],w,{l:n,k:e}),[N,P]=[P,N],[F,I]=[I,F];let r=new Float32Array(await C(m,F,i*4)),a=[],s=Math.max(1,Math.floor(w/2e3));for(let e=0;e<w;e+=s){let t=r[o.targets[e]];Number.isFinite(t)&&a.push(t)}a.sort((e,t)=>e-t);let c=Math.max(1,a[Math.floor(a.length*.75)]??1);A(h.vote,[T,M,N,F],y.length,{l:n,weighted:!0,invTwoSigma2:1/(2*c)})}let R=new Int32Array(await C(m,N,i*8));for(let e=0;e<w;e++){let t=o.targets[e];o.nnx[t]=R[t*2],o.nny[t]=R[t*2+1]}e===0&&n.img.set(new Float32Array(await C(m,T,i*16)));for(let e of[T,k,j,M,N,P,F,I])e.destroy(),E.splice(E.indexOf(e),1);t={l:n,f:o}}return u(e,_[0])}finally{for(let e of E)e.destroy()}}export{w as contentAwareFillGpu,y as webGpuAvailable};