import{$ as e,B as t,F as n,H as r,I as i,J as a,N as o,O as s,P as c,Q as l,St as u,V as d,Z as f,_t as p,a as m,at as ee,b as te,bt as h,c as ne,et as g,it as _,j as v,lt as re,nt as ie,ot as y,p as b,q as x,r as ae,rt as S,tt as C,ut as oe,vt as se,y as ce,z as le}from"./Dy1VmD9f.js";import"./xihTtKlq.js";import{P as ue,Pt as de,R as w,_ as fe,a as pe,g as T,i as me,n as he,r as ge,s as _e,t as ve,v as ye,xt as be}from"./B8FhOveC.js";import{h as xe,p as E,t as D}from"./Fea7nhVS.js";import{t as Se}from"./XbRdpmmn.js";import{c as Ce,n as we,s as Te}from"./BGhMumci.js";import{n as Ee}from"./PSj1CetZ.js";import{t as De}from"./D4y7ap62.js";import{i as Oe,n as ke,o as Ae,r as je,t as Me}from"./DrOlCeUD.js";import{t as Ne}from"./BHObBncP.js";import{t as O}from"./C1vasWhh.js";import{t as Pe}from"./CtBYTzQ6.js";import{t as Fe}from"./Hj_WaoRT.js";import{c as Ie,l as Le,n as Re,o as ze,r as Be,s as Ve,t as He}from"./IjbaAyRH.js";import{n as k}from"./BJ6Bqul9.js";var A=i(`<button type="button" role="tab"> </button>`),j=i(`<div class="ftabs svelte-iho20z" role="tablist"></div>`);function Ue(e,n){se(n,!0);let i=m(n,`value`,15);function a(e){e!==i()&&(i(e),n.oninput?.())}var l=j();s(l,21,()=>n.options,e=>e.value,(e,n)=>{var s=A();let l;var u=g(s,!0);x(()=>{l=te(s,1,`ftab svelte-iho20z`,null,l,{on:r(n).value===i()}),b(s,`aria-selected`,r(n).value===i()),b(s,`title`,r(n).title??r(n).label),o(u,r(n).label)}),t(`click`,s,()=>a(r(n).value)),c(e,s)}),u(l),x(()=>b(l,`aria-label`,n.label)),c(e,l),p()}le([`click`]);var M=`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline' blob:; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; media-src data: blob:; worker-src blob:; webrtc 'block'; require-trusted-types-for 'script'; trusted-types default"><meta http-equiv="x-dns-prefetch-control" content="off"><style>/* Look of a script plugin's page: matches the app's windows. */
:root {
	color-scheme: dark;
}
* {
	box-sizing: border-box;
}
[hidden] {
	display: none !important;
}
html {
	overflow-x: hidden;
}
body {
	margin: 0;
	display: flow-root;
	font: 12px/1.45 'Segoe UI', system-ui, -apple-system, sans-serif;
	color: #e7e9ee;
	-webkit-user-select: none;
	user-select: none;
}
h2,
h3 {
	margin: 8px 0 6px;
	font-size: 12px;
	font-weight: 600;
}
p {
	margin: 0 0 8px;
	color: #9da2ac;
}
a {
	color: #6fb6ff;
}
button,
select,
input[type='text'],
input[type='number'],
textarea {
	font: inherit;
	color: #e7e9ee;
	border: 1px solid rgba(0, 0, 0, 0.7);
	border-radius: 5px;
	background: #0b0c0e;
	padding: 4px 8px;
	min-height: 28px;
}
button {
	background: linear-gradient(180deg, #34383f, #22252a);
	box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.08);
	cursor: pointer;
}
button:hover:not(:disabled) {
	background: linear-gradient(180deg, #3d424a, #2a2d33);
}
button:disabled {
	opacity: 0.4;
	cursor: default;
}
button.primary {
	background: #2c6fe0;
}
:is(button, select, input, textarea):focus-visible {
	outline: 2px solid #6fd4ff;
	outline-offset: 1px;
}
input[type='range'] {
	flex: 1 1 60px;
	min-width: 0;
	accent-color: #2c6fe0;
}
input[type='checkbox'] {
	width: 16px;
	height: 16px;
	margin: 0;
	accent-color: #2c6fe0;
}
input[type='color'] {
	width: 48px;
	height: 26px;
	padding: 2px;
	border: 1px solid rgba(0, 0, 0, 0.7);
	border-radius: 5px;
	background: #0b0c0e;
}
canvas {
	display: block;
	max-width: 100%;
	touch-action: none;
}
.row {
	display: flex;
	align-items: center;
	gap: 6px;
	flex-wrap: wrap;
}
.grow {
	flex: 1 1 auto;
	min-width: 0;
}
.card {
	margin-bottom: 6px;
	padding: 6px 8px;
	border-radius: 6px;
	background: rgba(255, 255, 255, 0.05);
	box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.07);
}
.controls {
	display: flex;
	flex-direction: column;
	gap: 5px;
}
.control {
	display: flex;
	align-items: center;
	gap: 8px;
	min-height: 28px;
}
.control > span {
	flex: 0 0 110px;
	overflow-wrap: anywhere;
}
.control.checkbox > span {
	flex: 1 1 auto;
}
.control select {
	flex: 1 1 auto;
	min-width: 0;
}
.control input[type='number'] {
	width: 64px;
}
</style><script>// @ts-nocheck
// Layer: plugins. Runs inside a script plugin's own sandboxed page (see
// session.ts) and offers it the \`paint\` object. Plain JavaScript: the file is
// put into that page as text. Guide: PLUGINS.md.
(() => {
	// WebRTC is not covered by the page's content policy everywhere, so it is
	// removed. A page inside this one would have it again, therefore none can be
	// made: the content policy sends all markup through this check, and frames
	// that appear some other way are taken out at once.
	for (const name of ['RTCPeerConnection', 'webkitRTCPeerConnection', 'WebTransport', 'XSLTProcessor']) delete window[name];
	window.trustedTypes?.createPolicy('default', {
		createHTML(markup, _type, sink) {
			if (/srcdoc/i.test(sink) || /frame|srcdoc|<!/i.test(markup)) throw new TypeError('Plugins cannot use frames.');
			return markup;
		},
		createScriptURL: (url) => (url.startsWith('blob:') ? url : null)
	});
	const FRAMES = 'iframe, frame, object, embed';
	new MutationObserver((changes) => {
		for (const { addedNodes } of changes)
			for (const node of addedNodes) {
				if (node.matches?.(FRAMES)) node.remove();
				node.querySelectorAll?.(FRAMES).forEach((f) => f.remove());
			}
	}).observe(document, { childList: true, subtree: true });

	let port = null;
	const send = (message, transfer) => port?.postMessage(message, transfer ?? []);
	const listeners = { change: new Set(), reset: new Set() };
	const emit = (name) => listeners[name].forEach((fn) => fn(paint.values));
	const waiting = new Map();
	let nextId = 1;
	let onMove = null;

	const fail = (error) => send({ t: 'error', message: String(error?.message ?? error).slice(0, 2000) });
	addEventListener('error', (e) => fail(\`\${e.message}\${e.lineno ? \` (line \${e.lineno})\` : ''}\`));
	addEventListener('unhandledrejection', (e) => fail(e.reason));

	const paint = {
		width: 0,
		height: 0,
		selection: null,
		values: {},
		effects: [],
		saved: null,

		on(name, fn) {
			if (!listeners[name]) throw new Error(\`paint.on: there is no "\${name}" (only "change" and "reset").\`);
			listeners[name].add(fn);
		},
		set(key, value) {
			if (!(key in paint.values)) throw new Error(\`paint.set: there is no control "\${key}".\`);
			paint.values[key] = value;
			send({ t: 'set', key, value });
		},

		// What the picture shows. Each call replaces the one before.
		shader(data) {
			const values = data && Float32Array.from(data.values);
			if (data && values.length !== data.width * data.height * 4)
				throw new Error(\`paint.shader: \${data.width} × \${data.height} cells need \${data.width * data.height * 4} numbers, not \${values.length}.\`);
			send({ t: 'shader', data: data && { width: data.width, height: data.height, values } }, values ? [values.buffer] : []);
		},
		run(steps) {
			send({ t: 'run', steps: steps.map((s) => ({ effect: String(s.effect), values: { ...s.values } })) });
		},
		pixels(image) {
			const data = new Uint8ClampedArray(image.data);
			send({ t: 'pixels', width: image.width, height: image.height, data }, [data.buffer]);
		},
		none() {
			send({ t: 'none' });
		},

		image({ maxSize = 0 } = {}) {
			return new Promise((resolve, reject) => {
				const id = nextId++;
				waiting.set(id, { resolve, reject });
				send({ t: 'image', id, maxSize });
			});
		},

		handles(points, options = {}) {
			onMove = options.onMove ?? null;
			send({
				t: 'handles',
				points: points.map((p) => [Number(p.x), Number(p.y)]),
				lines: (options.lines ?? []).map(([a, b]) => [a, b])
			});
		},

		save(value) {
			paint.saved = value;
			send({ t: 'save', json: JSON.stringify(value) });
		},

		controls(list, values, onChange) {
			const box = document.createElement('div');
			box.className = 'controls';
			const rows = list.map((c) => {
				const row = document.createElement('label');
				row.className = \`control \${c.type}\`;
				const name = document.createElement('span');
				name.textContent = c.label ?? c.key;
				const changed = (value) => {
					values[c.key] = value;
					arrange();
					onChange?.(c.key, value);
				};
				let parts;
				if (c.type === 'checkbox') {
					const input = make('input', { type: 'checkbox', checked: !!values[c.key] });
					input.onchange = () => changed(input.checked);
					parts = [input, name];
				} else if (c.type === 'color') {
					const input = make('input', { type: 'color', value: values[c.key] });
					input.oninput = () => changed(input.value);
					parts = [name, input];
				} else if (c.type === 'select') {
					const input = make('select', {});
					c.options.forEach((o, i) => input.add(new Option(o.label ?? o, String(o.value ?? i))));
					input.value = String(values[c.key]);
					input.onchange = () => changed(Number(input.value));
					parts = [name, input];
				} else {
					const limits = { min: c.min ?? 0, max: c.max ?? (c.type === 'angle' ? 360 : 100), step: c.step ?? 1 };
					const slider = make('input', { type: 'range', ...limits, value: values[c.key] });
					const number = make('input', { type: 'number', ...limits, value: values[c.key], ariaLabel: name.textContent });
					slider.oninput = () => {
						number.value = slider.value;
						changed(Number(slider.value));
					};
					number.onchange = () => {
						const v = Number(number.value);
						slider.value = String(Number.isFinite(v) ? v : values[c.key]);
						number.value = slider.value;
						changed(Number(slider.value));
					};
					parts = [name, slider, number];
				}
				row.append(...parts);
				box.append(row);
				return { c, row };
			});
			function arrange() {
				for (const { c, row } of rows) row.hidden = !!c.showWhen && !c.showWhen.values.includes(Number(values[c.showWhen.key]));
			}
			arrange();
			return box;
		}
	};

	function make(tag, properties) {
		return Object.assign(document.createElement(tag), properties);
	}

	function receive({ data }) {
		if (data.t === 'values') {
			Object.assign(paint.values, data.values);
			emit('change');
		} else if (data.t === 'reset') {
			Object.assign(paint.values, data.values);
			emit('reset');
		} else if (data.t === 'move') {
			try {
				onMove?.(data.index, { x: data.x, y: data.y }, data.done);
			} finally {
				send({ t: 'moved' });
			}
		} else if (data.t === 'image') {
			const job = waiting.get(data.id);
			waiting.delete(data.id);
			if (data.error) job?.reject(new Error(data.error));
			else job?.resolve(new ImageData(data.pixels, data.width, data.height));
		}
	}

	addEventListener('message', function start(e) {
		if (e.source !== parent || !e.ports[0]) return;
		removeEventListener('message', start);
		const { source, init } = e.data;
		port = e.ports[0];
		Object.assign(paint, init);
		window.paint = paint;
		port.onmessage = receive;

		// The page is as high as its content; an empty one takes no room.
		let last = -1;
		const measure = () => {
			const height = document.body.childElementCount || document.body.textContent.trim() ? Math.ceil(document.body.getBoundingClientRect().height) : 0;
			if (height !== last) send({ t: 'size', height: (last = height) });
		};
		new ResizeObserver(measure).observe(document.body);
		new MutationObserver(measure).observe(document.body, { childList: true, subtree: true, characterData: true });

		addEventListener('keydown', (k) => {
			if (k.defaultPrevented || k.ctrlKey || k.altKey || k.metaKey) return;
			if (k.key === 'Escape' || (k.key === 'Enter' && !k.target.closest?.('button, select, textarea, input:not([type=range], [type=checkbox])')))
				send({ t: 'key', key: k.key });
		});

		// Loaded as a file of its own, so error messages have the right lines.
		const script = document.createElement('script');
		script.src = URL.createObjectURL(new Blob([source], { type: 'text/javascript' }));
		script.onload = () => {
			script.remove();
			measure();
			send({ t: 'ready' });
		};
		document.head.append(script);
	});
})();
<\/script></head><body></body></html>`,N=50,P=1024,We=2e5,F=1024,I=e=>typeof e==`number`&&Number.isFinite(e),L=e=>`#${(e&16777215).toString(16).padStart(6,`0`)}`;function R(e,t){return e.kind===`color`?L(t):e.kind===`checkbox`?t!==0:t}function Ge(e,t){if(e.kind===`color`)return typeof t==`string`&&/^#[0-9a-f]{6}$/i.test(t)?parseInt(t.slice(1),16):void 0;if(e.kind===`checkbox`)return+!!t;if(I(t))return e.options?e.options.some(e=>e.value===t)?t:void 0:Math.max(e.min??-1/0,Math.min(e.max??1/0,t))}function z(e){if(e.kind!==`xy`)return[e];let{key:t,label:n,step:r,showWhen:i}=e;return[{key:`${t}X`,label:`${n} X`,min:e.minX??-100,max:e.maxX??100,step:r,default:e.default,showWhen:i},{key:`${t}Y`,label:`${n} Y`,min:e.minY??-100,max:e.maxY??100,step:e.stepY??r,default:e.defaultY??e.default,showWhen:i}]}function B(e){let{key:t,label:n,min:r,max:i,step:a,options:o,showWhen:s}=e,c=e.kind===`tabs`?`select`:!e.kind||e.kind===`slider`||e.kind===`xy`?`range`:e.kind;return{key:t,label:n,type:c,default:R(e,e.default),...o?{options:o.map(({value:e,label:t})=>({value:e,label:t}))}:c===`range`||c===`angle`?{min:r,max:i,step:a}:{},...s&&{showWhen:{key:s.key,values:[...s.values]}}}}var V=e=>!!e&&!e.dialog&&!e.apply&&!e.script,H=(e,t)=>Object.fromEntries(e.map(e=>[e.key,R(e,t[e.key]??e.default)])),U=e=>e.filter(({effect:e,settings:t})=>!e.isNoop?.(t));async function W(e,t,n){let{width:r,height:i}=t,{pixels:a}=t,o=U(e);for(let e=0;e<o.length;){n.throwIfAborted();let{effect:s,settings:c}=o[e];if(ye(s,c)){a=await s.compute({...t,pixels:a},c,n),e++;continue}let l=[];for(;e<o.length&&!ye(o[e].effect,o[e].settings);e++)l.push(...T(o[e].effect.filter(o[e].settings)));let u=D(),d=await ge(u,a,r,i),f=w(r,i);_e(u,u.surfaces.getTexture(d),f,l),a=ue(u,f,r,i).pixels,f.destroy(!0),u.surfaces.dispose(d)}return a}function G(e,t,n){return{...e,isNoop:()=>{let e=n();return e.kind===`none`||e.kind===`effects`&&!U(e.steps).length},filter:r=>{let i=n();return i.kind===`shader`?k(t,{...e.defaults,...r},!1,i.data):i.kind===`effects`?U(i.steps).flatMap(e=>T(e.effect.filter(e.settings))):[]},usesCompute:()=>{let e=n();return e.kind===`pixels`||e.kind===`effects`&&U(e.steps).some(e=>ye(e.effect,e.settings))},compute:async(e,t,r)=>{let i=n();if(i.kind===`effects`)return W(i.steps,e,r);if(i.kind!==`pixels`)return e.pixels;if(i.width!==e.width||i.height!==e.height)throw Error(`the plugin returned ${i.width} × ${i.height} pixels instead of ${e.width} × ${e.height}.`);return i.pixels}}}var Ke=class{base;plugin;events;effect;result={kind:`none`};port=null;params;timer=0;moves=[];constructor(e,t,n){this.base=e,this.plugin=t,this.events=n,this.params=t.params,this.effect=G(e,t,()=>this.result)}snapshot(){let e=this.result;return G(this.base,this.plugin,()=>e)}start(e,t){let n=de.active;if(!n)return;let r=n.selection.active?n.selection.bounds:null,i=null;try{i=JSON.parse(Te(this.storage,{json:`null`}).json)}catch{}let a={width:n.width,height:n.height,selection:r&&{x:r.x,y:r.y,width:r.width,height:r.height},values:H(this.params,t),effects:(xe()?.effects??[]).filter(V).map(e=>({id:e.id,name:e.label,icon:e.icon??``,menu:e.menu,controls:e.params.flatMap(z).map(B)})),saved:i};e.onload=()=>{e.onload=null;let t=new MessageChannel;this.port=t.port1,t.port1.onmessage=e=>this.receive(e.data),e.contentWindow?.postMessage({source:this.plugin.script,init:a},`*`,[t.port2])},e.srcdoc=M}changed(e,t=!1){this.port?.postMessage({t:t?`reset`:`values`,values:H(this.params,e)})}close(){clearTimeout(this.timer),this.port?.close(),this.port=null,O.set(null)}get storage(){return`plugins.${this.plugin.id}`}update(e){this.result=e,clearTimeout(this.timer),this.timer=window.setTimeout(()=>this.events.onUpdate(),8)}receive(e){try{this.handle(e)}catch(e){this.events.onError(e instanceof Error?e.message:String(e))}}handle(e){switch(e.t){case`shader`:{if(!this.plugin.passes.length)throw Error(`paint.shader: the plugin has no /* shader … */ part.`);let t=e.data;if(!t)return this.update({kind:`shader`,data:null});let{width:n,height:r,values:i}=t;if(!I(n)||!I(r)||n<1||r<1||n>F||r>F||!(i instanceof Float32Array)||i.length!==n*r*4)throw Error(`paint.shader: the data may be at most ${F} × ${F} cells of 4 numbers.`);return this.update({kind:`shader`,data:{width:n,height:r,values:i}})}case`run`:{let t=Array.isArray(e.steps)?e.steps:[];if(t.length>N)throw Error(`paint.run: at most ${N} effects are possible.`);return this.update({kind:`effects`,steps:t.map(({effect:e,values:t})=>{let n=E(String(e));if(!V(n))throw Error(`paint.run: there is no effect "${e}".`);let r={...n.defaults};for(let e of n.params.flatMap(z))r[e.key]=Ge(e,t?.[e.key])??r[e.key];return{effect:n,settings:r}})})}case`pixels`:if(!(e.data instanceof Uint8ClampedArray)||!I(e.width)||!I(e.height)||e.data.length!==e.width*e.height*4)throw Error(`paint.pixels needs an ImageData.`);return this.update({kind:`pixels`,pixels:e.data,width:e.width,height:e.height});case`none`:return this.update({kind:`none`});case`set`:{let t=this.params.find(t=>t.key===e.key),n=t&&Ge(t,e.value);t&&n!==void 0&&this.events.onSet(t.key,n);return}case`image`:return this.sendImage(e.id,I(e.maxSize)?e.maxSize:0);case`handles`:return this.showHandles(e.points,e.lines);case`moved`:return this.moves.shift()?.answered(),this.sendMove();case`save`:if(typeof e.json!=`string`||e.json.length>We)throw Error(`paint.save: that is too much to keep.`);return Ce(this.storage,{json:e.json});case`size`:return I(e.height)?this.events.onSize(Math.max(0,e.height)):void 0;case`key`:return e.key===`Enter`||e.key===`Escape`?this.events.onKey(e.key):void 0;case`error`:return this.events.onError(String(e.message).slice(0,2e3))}}sendImage(e,t){let n=me(D());if(!n)return this.port?.postMessage({t:`image`,id:e,error:`There is no picture.`});let{pixels:r,width:i,height:a}=n,o=t>=1?Math.min(1,t/Math.max(i,a)):1;if(o<1){let e=document.createElement(`canvas`);e.width=i,e.height=a,e.getContext(`2d`).putImageData(new ImageData(new Uint8ClampedArray(r),i,a),0,0);let t=document.createElement(`canvas`);i=t.width=Math.max(1,Math.round(i*o)),a=t.height=Math.max(1,Math.round(a*o));let n=t.getContext(`2d`);n.imageSmoothingQuality=`high`,n.drawImage(e,0,0,i,a),r=n.getImageData(0,0,i,a).data}let s=new Uint8ClampedArray(r);this.port?.postMessage({t:`image`,id:e,pixels:s,width:i,height:a},[s.buffer])}showHandles(e,t){let n=(Array.isArray(e)?e:[]).map(e=>{let[t,n]=Array.isArray(e)?e:[];if(!I(t)||!I(n))throw Error(`paint.handles: every point needs numbers for x and y.`);return{x:t,y:n}});if(n.length>P)throw Error(`paint.handles: at most ${P} points are possible.`);let r=(Array.isArray(t)?t:[]).slice(0,P*4).filter(e=>Array.isArray(e)&&!!n[e[0]]&&!!n[e[1]]);O.set(n.length?{points:n,lines:r,move:(e,t,n,r)=>this.move(e,t,n,r)}:null)}move(e,t,n,r){return new Promise(i=>{let a={index:e,x:t,y:n,done:r,answered:i},o=this.moves.length-1,s=this.moves[o];o>0&&s.index===e&&!s.done?(s.answered(),this.moves[o]=a):this.moves.push(a)===1&&this.sendMove()})}sendMove(){if(!this.moves.length)return;let{index:e,x:t,y:n,done:r}=this.moves[0];this.port?.postMessage({t:`move`,index:e,x:t,y:n,done:r})}},qe=i(`<span class="filter-switcher"><button class="m-menu-btn"><img class="m-btn-ic" alt="" draggable="false"/></button> <!></span>`),Je=i(`<button class="m-menu-btn"><img class="m-btn-ic" alt="" draggable="false"/></button> <button class="m-menu-btn"><img class="m-btn-ic" alt="" draggable="false"/></button>`,1),Ye=i(`<span class="filter-busy" aria-live="polite">Computing…</span>`),Xe=i(`<!> <!>`,1),Ze=i(`<button class="btn-secondary">Cancel</button> <button class="btn-primary"> </button>`,1),Qe=i(`<p class="script-error svelte-1bhxtru" role="alert"> </p>`),$e=i(`<!> <iframe sandbox="allow-scripts" referrerpolicy="no-referrer"></iframe>`,1);function K(i,m){se(m,!0);let le=()=>oe(we,`$isMobile`,ue),[ue,de]=re(),w=E(m.effectId),T=_(0),_e=_(0),O=_(``),k=_(void 0),A=w?.script?new Ke(w,w.script,{onUpdate:()=>{ee(T),Q()},onSet:(e,t)=>{r(M)[e]=t,Q()},onSize:e=>S(_e,e,!0),onKey:e=>e===`Escape`?ot():r(I)||at(),onError:e=>S(O,e,!0)}):null,j=A?.effect??w,M=_(ie(w?Te(`effects.${w.id}`,w.defaults):{})),N=_(!0),P=_(!1);function We(){w&&(S(M,structuredClone(h(w.defaults)),!0),A?.changed(h(r(M)),!0),Q())}let F=y(()=>!A&&!!w&&JSON.stringify(r(M))===JSON.stringify(w.defaults)),I=y(()=>(r(T),j?.isNoop?.(r(M))??!1)),L=w?.menu===`Adjustments`||w?.menu===`Segmentation`,R=L?`adjustment`:`filter`,Ge=(xe()?.effectMenusWithEntries??[]).flatMap(e=>e.effects.map(e=>e.id)),z=L?He():Ge,B=z.indexOf(m.effectId),V=B>=0?z[(B-1+z.length)%z.length]:m.effectId,H=B>=0?z[(B+1)%z.length]:m.effectId,U=E(V),W=E(H),G=()=>!!j&&ye(j,r(M)),K=_(!1),q=!1,J=null,Y=null,X=null,Z=null,et=e=>`${r(T)} ${JSON.stringify(e)}`;async function tt(e){if(!j?.compute)return null;let t=et(e);if(Z?.key===t)return Z.pixels;Y?.abort();let n=new AbortController;Y=n,S(K,!0);try{if(J??=me(D()),!J)return null;let r=await j.compute(J,e,n.signal);return n.signal.aborted?null:(Z={key:t,pixels:r},r)}catch(e){return!n.signal.aborted&&!q&&be(`${j.label} failed: ${e instanceof Error?e.message:String(e)}`,`error`),null}finally{Y===n&&(Y=null,S(K,!1))}}function nt(){X&&clearTimeout(X);let e=D();if(!r(N)){Y?.abort(),e.setActiveLayerFilterPreview(null);return}let t=h(r(M)),n=et(t);X=setTimeout(async()=>{let i=await tt(t);if(!i||!J||q||!r(N))return;let a=await ge(e,i,J.width,J.height);!q&&r(N)&&et(h(r(M)))===n&&e.setActiveLayerTexturePreview(e.surfaces.getTexture(a)),e.surfaces.dispose(a)},X===null||Z?0:150)}async function rt(){if(!w)return;X&&clearTimeout(X);let e=h(r(M)),t=A?.snapshot()??w,n=await tt(e);if(!n||!J||q)return;let i=D();i.setActiveLayerFilterPreview(null),await he(i,w.label,{pixels:n,width:J.width,height:J.height})&&(Ee({menu:`effects`,name:w.label,effectId:w.id,apply:()=>void ve(D(),t,e)}),Se())}function Q(){if(!j)return;if(G())return nt();X&&clearTimeout(X),Y?.abort();let e=D();r(N)&&!(j.isNoop?.(r(M))??!1)?e.setActiveLayerFilterPreview(j.filter(r(M))):e.setActiveLayerFilterPreview(null)}function it(){Q()}a(()=>{w&&Ce(`effects.${w.id}`,r(M))});function at(){if(!w)return;if(G())return void rt();let e=D();e.setActiveLayerFilterPreview(null);let t=A?.snapshot()??w;pe(e,t,r(M))&&(Ee({menu:`effects`,name:w.label,effectId:w.id,apply:()=>pe(D(),t,r(M))}),Se())}function ot(){D().setActiveLayerFilterPreview(null),Se()}function st(e){S(P,!1),e!==m.effectId&&ze(e)}function $(){A?.changed(h(r(M))),Q()}ae(()=>{Q(),A&&r(k)&&A.start(r(k),h(r(M)));let e=Be(()=>r(P),()=>S(P,!1));return()=>{q=!0,A?.close(),X&&clearTimeout(X),Y?.abort(),e(),D().setActiveLayerFilterPreview(null)}});function ct(e){if(e.key!==`Enter`||e.repeat||e.ctrlKey||e.altKey||e.metaKey)return;let t=e.target;t&&(t.closest(`textarea, select, button`)||t.tagName===`INPUT`&&![`checkbox`,`radio`,`range`].includes(t.type))||r(I)||(e.preventDefault(),at())}var lt=n();d(`keydown`,f,ct);var ut=e(lt),dt=i=>{{let a=e=>{var n=qe(),i=l(n),a=g(i),o=C(i,2),s=e=>{{let t=y(()=>le()?`up`:`down`),n=y(()=>L?Re():void 0);De(e,{get placement(){return r(t)},get ariaLabel(){return`Replace ${R}`},isEnabled:()=>!0,get groups(){return r(n)},onPick:st})}};v(o,e=>{r(P)&&e(s)}),u(n),x(()=>{b(i,`title`,`Change ${R}`),b(i,`aria-label`,`Change ${R}`),b(i,`aria-expanded`,r(P)),b(a,`src`,Le)}),t(`click`,i,()=>S(P,!r(P))),c(e,n)},d=r=>{var i=n(),a=e(i),o=n=>{var r=Je(),i=e(r),a=g(i),o=C(i,2),s=g(o);x(()=>{b(i,`title`,U.label),b(i,`aria-label`,`Previous ${R}: ${U.label??``}`),b(a,`src`,Ie),b(o,`title`,W.label),b(o,`aria-label`,`Next ${R}: ${W.label??``}`),b(s,`src`,Ve)}),t(`click`,i,()=>st(V)),t(`click`,o,()=>st(H)),c(n,r)};v(a,e=>{B>=0&&U&&W&&e(o)}),c(r,i)},f=t=>{var n=Xe(),i=e(n);Pe(i,{onPreviewChange:it,onReset:We,get resetDisabled(){return r(F)},get previewOn(){return r(N)},set previewOn(e){S(N,e,!0)}});var a=C(i,2),o=e=>{var t=Ye();c(e,t)};v(a,e=>{r(K)&&e(o)}),c(t,n)},p=n=>{var i=Ze(),a=e(i),s=C(a,2),l=g(s,!0);x(()=>{s.disabled=r(I),o(l,r(K)?`Apply…`:`Apply`)}),t(`click`,a,ot),t(`click`,s,at),c(n,i)},m=y(()=>w.script?.width??380),ee=y(()=>!!A);Fe(i,{get title(){return w.label},onClose:ot,get width(){return r(m)},get low(){return r(ee)},dock:!0,titleLeft:a,titleRight:d,footerLeft:f,actions:p,children:(t,i)=>{var a=Xe(),l=e(a);s(l,17,()=>w.params.filter(e=>fe(e,r(M))),e=>e.key,(t,i)=>{var a=n(),o=e(a),s=e=>{{let t=y(()=>r(i).options??[]);Ue(e,{get label(){return r(i).label},get options(){return r(t)},oninput:$,get value(){return r(M)[r(i).key]},set value(e){r(M)[r(i).key]=e}})}},l=e=>{Oe(e,{get label(){return r(i).label},oninput:$,get value(){return r(M)[r(i).key]},set value(e){r(M)[r(i).key]=e}})},u=e=>{je(e,{get label(){return r(i).label},oninput:$,get value(){return r(M)[r(i).key]},set value(e){r(M)[r(i).key]=e}})},d=e=>{{let t=y(()=>r(i).options??[]);Ae(e,{get label(){return r(i).label},get options(){return r(t)},get default(){return r(i).default},oninput:$,get value(){return r(M)[r(i).key]},set value(e){r(M)[r(i).key]=e}})}},f=e=>{Me(e,{get param(){return r(i)},get settings(){return r(M)},onChange:$})},p=e=>{{let t=y(()=>r(i).min??0),n=y(()=>r(i).max??360),a=y(()=>r(i).step??1);ke(e,{get min(){return r(t)},get max(){return r(n)},get step(){return r(a)},get default(){return r(i).default},get label(){return r(i).label},oninput:$,onCommit:$,get value(){return r(M)[r(i).key]},set value(e){r(M)[r(i).key]=e}})}},m=e=>{{let t=y(()=>r(i).min??0),n=y(()=>r(i).max??100),a=y(()=>r(i).step??1);Ne(e,{get label(){return r(i).label},get min(){return r(t)},get max(){return r(n)},get step(){return r(a)},get default(){return r(i).default},oninput:$,get gradient(){return r(i).gradient},get centerTick(){return r(i).centerTick},get value(){return r(M)[r(i).key]},set value(e){r(M)[r(i).key]=e}})}};v(o,e=>{r(i).kind===`tabs`?e(s):r(i).kind===`color`?e(l,1):r(i).kind===`checkbox`?e(u,2):r(i).kind===`select`?e(d,3):r(i).kind===`xy`?e(f,4):r(i).kind===`angle`?e(p,5):e(m,-1)}),c(t,a)});var u=C(l,2),d=t=>{var n=$e(),i=e(n),a=e=>{var t=Qe(),n=g(t,!0);x(()=>o(n,r(O))),c(e,t)};v(i,e=>{r(O)&&e(a)});var s=C(i,2);let l,u;ne(s,e=>S(k,e),()=>r(k)),x(()=>{l=te(s,1,`script-frame svelte-1bhxtru`,null,l,{empty:!r(_e)}),b(s,`title`,w.label),u=ce(s,``,u,{height:`${r(_e)??``}px`})}),c(t,n)};v(u,e=>{A&&e(d)}),c(t,a)},$$slots:{titleLeft:!0,titleRight:!0,footerLeft:!0,actions:!0,default:!0}})}};v(ut,e=>{w&&e(dt)}),c(i,lt),p(),de()}le([`click`]);export{K as default};