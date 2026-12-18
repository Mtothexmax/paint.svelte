import{i as e}from"./Dz4-zdJY.js";import{a as t,i as n,n as r,r as i,t as a}from"./BD9gRiDA.js";var o=((t={},n={})=>(n.locale??e())===`de`?`Bitte zuerst den Bereich auswählen, der gefüllt werden soll.`:`Select the area to fill first.`),s=((t={},n={})=>(n.locale??e())===`de`?`Die Auswahl bedeckt das ganze Bild – es bleibt nichts, woraus gefüllt werden könnte.`:`The selection covers the whole image — nothing left to sample from.`);function c(e){let t=e|0||2654435769;return()=>(t^=t<<13,t^=t>>>17,t^=t<<5,(t>>>0)/4294967296)}function l(e,t,n,r){if(r<=0)return e.slice();let i=new Uint8Array(t*n),a=new Uint8Array(t*n);for(let a=0;a<n;a++){let n=a*t,o=-1e9;for(let a=0;a<t;a++)e[n+a]&&(o=a),a-o<=r&&(i[n+a]=1);o=1e9;for(let a=t-1;a>=0;a--)e[n+a]&&(o=a),o-a<=r&&(i[n+a]=1)}for(let e=0;e<t;e++){let o=-1e9;for(let s=0;s<n;s++)i[s*t+e]&&(o=s),s-o<=r&&(a[s*t+e]=1);o=1e9;for(let s=n-1;s>=0;s--)i[s*t+e]&&(o=s),o-s<=r&&(a[s*t+e]=1)}return a}function u(e){let t=Math.max(1,e.w>>1),n=Math.max(1,e.h>>1),r=new Float32Array(t*n*4),i=new Uint8Array(t*n);for(let a=0;a<n;a++)for(let n=0;n<t;n++){let o=0,s=0,c=0,l=0,u=0,d=0;for(let t=0;t<2;t++)for(let r=0;r<2;r++){let i=Math.min(e.w-1,2*n+r),f=Math.min(e.h-1,2*a+t)*e.w+i;if(e.hole[f]){o=1;continue}c+=e.img[f*4],l+=e.img[f*4+1],u+=e.img[f*4+2],d+=e.img[f*4+3],s++}let f=a*t+n;i[f]=o,s&&(r[f*4]=c/s,r[f*4+1]=l/s,r[f*4+2]=u/s,r[f*4+3]=d/s)}return{w:t,h:n,img:r,hole:i}}function d(e){let{w:t,h:n,img:r}=e,i=new Uint8Array(t*n),a=[];for(let r=0;r<t*n;r++)i[r]=+!e.hole[r];for(let e=0;e<t*n;e++)i[e]||a.push(e);let o=t+n+2;for(;a.length&&o-->0;){let e=[],o=[];for(let s of a){let a=s%t,c=s/t|0,l=0,u=0,d=0,f=0,p=0;for(let e=-1;e<=1;e++)for(let o=-1;o<=1;o++){let s=a+o,m=c+e;if(s<0||m<0||s>=t||m>=n)continue;let h=m*t+s;i[h]&&(u+=r[h*4],d+=r[h*4+1],f+=r[h*4+2],p+=r[h*4+3],l++)}l?(r[s*4]=u/l,r[s*4+1]=d/l,r[s*4+2]=f/l,r[s*4+3]=p/l,e.push(s)):o.push(s)}if(!e.length)break;for(let t of e)i[t]=1;a=o}}function f(e,t,n){let{w:r,h:i}=e,a=l(e.hole,r,i,t),o=new Uint8Array(r*i),s=[],c=[];for(let e=0;e<i;e++)for(let l=0;l<r;l++){let u=e*r+l;if(a[u]){c.push(u);continue}l<t||e<t||l>=r-t||e>=i-t||n&&(l<n.x0||l>n.x1||e<n.y0||e>n.y1)||(o[u]=1,s.push(u))}return{targets:Int32Array.from(c),nnx:new Int32Array(r*i),nny:new Int32Array(r*i),nnd:new Float32Array(r*i).fill(1/0),valid:o,validList:Int32Array.from(s)}}function p(e,t,n){let{w:r}=e,i=t.validList;for(let e=0;e<t.targets.length;e++){let a=t.targets[e],o=i[Math.floor(n()*i.length)];t.nnx[a]=o%r,t.nny[a]=o/r|0}}function m(e,t,n,r,i){if(!t)throw Error(o());let a=n*r,d=Math.max(1,Math.floor(Math.max(3,Math.round(i.patchSize))/2)),f=c(Math.round(i.seed)+1),p=new Uint8Array(a),m=0;for(let e=0;e<a;e++)t[e]>0&&(p[e]=1);p=l(p,n,r,Math.max(0,Math.round(i.expand)));let h=n,g=r,_=-1,v=-1;for(let e=0;e<r;e++)for(let t=0;t<n;t++)p[e*n+t]&&(m++,t<h&&(h=t),t>_&&(_=t),e<g&&(g=e),e>v&&(v=e));if(m===0)throw Error(o());if(m===a)throw Error(s());let y=new Float32Array(a*4);for(let t=0;t<a*4;t++)y[t]=e[t];let b=[{w:n,h:r,img:y,hole:p}],x=Math.max(_-h+1,v-g+1);for(;x>4*d&&Math.min(b[b.length-1].w,b[b.length-1].h)>=8*d+8;)b.push(u(b[b.length-1])),x=Math.ceil(x/2);return{levels:b,r:d,box:{x0:h,y0:g,x1:_,y1:v},rand:f}}function h(e,t,n){let r=e.levels[t],i=1<<t,a=n>0?Math.ceil(n/i):0,o=e.box,s=a>0?{x0:Math.floor(o.x0/i)-a,y0:Math.floor(o.y0/i)-a,x1:Math.ceil(o.x1/i)+a,y1:Math.ceil(o.y1/i)+a}:null,c=f(r,e.r,s);return c.validList.length===0&&s&&(c=f(r,e.r,null)),c}function g(e,t,n,r,i){for(let a=0;a<t.targets.length;a++){let o=t.targets[a],s=o%e.w,c=o/e.w|0,l=Math.min(n.w-1,s>>1),u=Math.min(n.h-1,c>>1)*n.w+l,d=2*r.nnx[u]+(s&1),f=2*r.nny[u]+(c&1);if(!(d>=0&&f>=0&&d<e.w&&f<e.h&&t.valid[f*e.w+d])){let n=t.validList[Math.floor(i()*t.validList.length)];d=n%e.w,f=n/e.w|0}t.nnx[o]=d,t.nny[o]=f}}function _(e,t){return e===t-1?6:e===0?2:3}function v(e,t){let n=new Uint8ClampedArray(e.length);n.set(e);let r=t.img,i=t.w*t.h;for(let e=0;e<i;e++)t.hole[e]&&(n[e*4]=r[e*4],n[e*4+1]=r[e*4+1],n[e*4+2]=r[e*4+2],n[e*4+3]=r[e*4+3]);return n}var y=64,b=`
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
fn linearId(wid: vec3<u32>, lid: vec3<u32>) -> u32 { return (wid.y * P_.nwgX + wid.x) * ${y}u + lid.x; }
`,x=`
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
`,S=`${b}
@group(0) @binding(1) var<storage, read> img: array<vec4<f32>>;
@group(0) @binding(2) var<storage, read> targets: array<u32>;
@group(0) @binding(3) var<storage, read> nnf: array<vec2<i32>>;
@group(0) @binding(4) var<storage, read_write> nnd: array<f32>;
${x}
@compute @workgroup_size(${y})
fn main(@builtin(workgroup_id) wid: vec3<u32>, @builtin(local_invocation_id) lid: vec3<u32>) {
	let i = linearId(wid, lid);
	if (i >= P_.count) { return; }
	let p = targets[i];
	let t = vec2<i32>(i32(p % P_.w), i32(p / P_.w));
	nnd[p] = dist(t, nnf[p], 3.0e38);
}
`,C=`${b}
@group(0) @binding(1) var<storage, read> img: array<vec4<f32>>;
@group(0) @binding(2) var<storage, read> targets: array<u32>;
@group(0) @binding(3) var<storage, read> nnfIn: array<vec2<i32>>;
@group(0) @binding(4) var<storage, read> nndIn: array<f32>;
@group(0) @binding(5) var<storage, read_write> nnfOut: array<vec2<i32>>;
@group(0) @binding(6) var<storage, read_write> nndOut: array<f32>;
@group(0) @binding(7) var<storage, read> valid: array<u32>;
${x}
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
@compute @workgroup_size(${y})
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
`,w=`${b}
@group(0) @binding(1) var<storage, read_write> img: array<vec4<f32>>;
@group(0) @binding(2) var<storage, read> holes: array<u32>;
@group(0) @binding(3) var<storage, read> nnf: array<vec2<i32>>;
@group(0) @binding(4) var<storage, read> nnd: array<f32>;
@compute @workgroup_size(${y})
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
`,T=new WeakMap;function E(e){let t=T.get(e);if(t)return t;let n=t=>e.createComputePipeline({layout:`auto`,compute:{module:e.createShaderModule({code:t}),entryPoint:`main`}});return t={refresh:n(S),pm:n(C),vote:n(w)},T.set(e,t),t}async function D(e,n,o,s,c,l){let u=await r();if(o*s*16>u.limits.maxStorageBufferBindingSize)throw Error(t());let f=E(u),b=m(e,n,o,s,c),{levels:x,r:S,rand:C}=b,w=Math.round(c.seed)*7919+17>>>0,T=u.createBuffer({size:48,usage:GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST}),D=[T],O=(e,t,n)=>{let r=u.createBuffer({size:Math.max(16,Math.ceil(e/4)*4),usage:t});return n&&u.queue.writeBuffer(r,0,n.buffer,n.byteOffset,n.byteLength),D.push(r),r},k=GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_DST|GPUBufferUsage.COPY_SRC,A=0,j=(e,t,n,r)=>{if(n===0)return;let i=Math.ceil(n/y),a=Math.min(i,65535),o=Math.ceil(i/a),s=new ArrayBuffer(48),c=new DataView(s);c.setUint32(0,r.l.w,!0),c.setUint32(4,r.l.h,!0),c.setInt32(8,S,!0),c.setUint32(12,n,!0),c.setInt32(16,r.k??1,!0),c.setUint32(20,A++,!0),c.setUint32(24,w,!0),c.setInt32(28,Math.max(r.l.w,r.l.h),!0),c.setFloat32(32,r.invTwoSigma2??0,!0),c.setUint32(36,+!!r.weighted,!0),c.setUint32(40,a,!0),u.queue.writeBuffer(T,0,s);let l=u.createBindGroup({layout:e.getBindGroupLayout(0),entries:[T,...t].map((e,t)=>({binding:t,resource:{buffer:e}}))}),d=u.createCommandEncoder(),f=d.beginComputePass();f.setPipeline(e),f.setBindGroup(0,l),f.dispatchWorkgroups(a,o),f.end(),u.queue.submit([d.finish()])};try{let t=null;for(let e=x.length-1;e>=0;e--){if(l.aborted)throw a();let n=x[e],r=n.w*n.h,o=h(b,e,c.sampleRadius);if(o.validList.length===0){d(n),t=null;continue}let s=!t;s?(p(n,o,C),d(n)):g(n,o,t.l,t.f,C);let m=new Int32Array(r*2).fill(-1);for(let e=0;e<o.targets.length;e++){let t=o.targets[e];m[t*2]=o.nnx[t],m[t*2+1]=o.nny[t]}let v=[];for(let e=0;e<r;e++)n.hole[e]&&v.push(e);let y=Uint32Array.from(v),S=new Uint32Array(r);for(let e=0;e<r;e++)S[e]=o.valid[e];let w=o.targets.length,T=O(r*16,k,n.img),E=O(r*4,k,S),A=O(w*4,k,new Uint32Array(o.targets.buffer,o.targets.byteOffset,w)),M=O(y.length*4,k,y),N=O(r*8,k,m),P=O(r*8,k,m),F=O(r*4,k),I=O(r*4,k);s||j(f.vote,[T,M,N,F],y.length,{l:n,weighted:!1});let L=_(e,x.length);for(let e=0;e<L;e++){if(l.aborted)throw a();j(f.refresh,[T,A,N,F],w,{l:n});let t=e===0?[8,4,2,1,8,4,2,1]:[4,2,1,1];for(let e of t)j(f.pm,[T,A,N,F,P,I,E],w,{l:n,k:e}),[N,P]=[P,N],[F,I]=[I,F];let s=new Float32Array(await i(u,F,r*4)),c=[],d=Math.max(1,Math.floor(w/2e3));for(let e=0;e<w;e+=d){let t=s[o.targets[e]];Number.isFinite(t)&&c.push(t)}c.sort((e,t)=>e-t);let p=Math.max(1,c[Math.floor(c.length*.75)]??1);j(f.vote,[T,M,N,F],y.length,{l:n,weighted:!0,invTwoSigma2:1/(2*p)})}let R=new Int32Array(await i(u,N,r*8));for(let e=0;e<w;e++){let t=o.targets[e];o.nnx[t]=R[t*2],o.nny[t]=R[t*2+1]}e===0&&n.img.set(new Float32Array(await i(u,T,r*16)));for(let e of[T,E,A,M,N,P,F,I])e.destroy(),D.splice(D.indexOf(e),1);t={l:n,f:o}}return v(e,x[0])}finally{for(let e of D)e.destroy()}}export{D as contentAwareFillGpu,n as webGpuAvailable};