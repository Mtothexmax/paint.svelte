import{$ as e,B as t,F as n,G as r,H as i,I as a,J as o,N as s,O as c,P as l,Q as u,St as d,V as f,Z as p,_t as m,a as h,at as ee,b as te,bt as g,c as ne,et as _,it as v,j as y,lt as re,nt as ie,ot as b,p as x,q as S,r as ae,rt as C,tt as w,ut as oe,vt as se,y as ce,z as le}from"./Dy1VmD9f.js";import"./xihTtKlq.js";import{i as T}from"./Dz4-zdJY.js";import{_ as ue,h as de,p as fe,t as E}from"./D0ButeGr.js";import{t as pe}from"./5u5K3M8R.js";import{a as me,i as he,n as ge,r as _e,s as ve,t as ye}from"./9DUIDM45.js";import{t as be}from"./BgaN2Ijv.js";import{t as xe}from"./DydQpSl9.js";import{c as Se,d as Ce,f as we,l as Te,n as Ee,o as De,r as Oe,s as ke,t as Ae,u as je}from"./BcDNW9Iy.js";import{t as Me}from"./Dy-dKyVJ.js";import{R as D,S as Ne,a as Pe,b as O,i as Fe,n as Ie,o as Le,r as Re,s as k,t as ze,x as Be,y as A}from"./DjlLTBcU.js";import{t as Ve}from"./DUFrxdee.js";import{t as He}from"./DbzVRl76.js";import{n as j}from"./BCyjM-yZ.js";import{U as Ue,a as M,t as N}from"./7g5tzuZ4.js";import{n as We,t as Ge}from"./B4OKD3G0.js";import{t as P}from"./CjPAYiXT.js";import{n as Ke}from"./DadWXmse.js";import{n as qe}from"./DHP427Sd.js";import{t as F}from"./H30izoiN.js";var Je=((e={},t={})=>(t.locale??T())===`de`?`Filter wechseln`:`Change filter`),Ye=((e={},t={})=>(t.locale??T())===`de`?`Wird berechnet`:`Computing`),Xe=((e,t={})=>(t.locale??T())===`de`?`Nächster Filter: ${e?.nextDef}`:`Next filter: ${e?.nextDef}`),Ze=((e,t={})=>(t.locale??T())===`de`?`Voriger Filter: ${e?.prevDef}`:`Previous filter: ${e?.prevDef}`),I=a(`<button type="button" role="tab"> </button>`),L=a(`<div class="ftabs svelte-iho20z" role="tablist"></div>`);function Qe(e,n){se(n,!0);let r=h(n,`value`,15);function a(e){e!==r()&&(r(e),n.oninput?.())}var o=L();c(o,21,()=>n.options,e=>e.value,(e,n)=>{var o=I();let c;var u=_(o,!0);S(()=>{c=te(o,1,`ftab svelte-iho20z`,null,c,{on:i(n).value===r()}),x(o,`aria-selected`,i(n).value===r()),x(o,`title`,i(n).title??i(n).label),s(u,i(n).label)}),t(`click`,o,()=>a(i(n).value)),l(e,o)}),d(o),S(()=>x(o,`aria-label`,n.label)),l(e,o),m()}le([`click`]);var R=`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline' blob:; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; media-src data: blob:; worker-src blob:; webrtc 'block'; require-trusted-types-for 'script'; trusted-types default"><meta http-equiv="x-dns-prefetch-control" content="off"><style>/* Look of a script plugin's page: matches the app's windows. */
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
	color: #8fc4e8;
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
	background: #3878ae;
}
:is(button, select, input, textarea):focus-visible {
	outline: 2px solid #8fc4e8;
	outline-offset: 1px;
}
input[type='range'] {
	flex: 1 1 60px;
	min-width: 0;
	accent-color: #3878ae;
}
input[type='checkbox'] {
	width: 16px;
	height: 16px;
	margin: 0;
	accent-color: #3878ae;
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
	let texts = {};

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
		language: 'en',

		/** The text in the app's language, from "translations" in the header. */
		text(english, ...values) {
			const found = Object.hasOwn(texts, english) ? texts[english] : english;
			return found.replace(/\\{(\\d+)\\}/g, (all, i) => (i in values ? values[i] : all));
		},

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
		let { source, init } = e.data;
		port = e.ports[0];
		({ texts, ...init } = init);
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
<\/script></head><body></body></html>`,$e=50,z=1024,et=2e5,B=1024,V=e=>typeof e==`number`&&Number.isFinite(e),tt=e=>`#${(e&16777215).toString(16).padStart(6,`0`)}`;function H(e,t){return e.kind===`color`?tt(t):e.kind===`checkbox`?t!==0:t}function U(e,t){if(e.kind===`color`)return typeof t==`string`&&/^#[0-9a-f]{6}$/i.test(t)?parseInt(t.slice(1),16):void 0;if(e.kind===`checkbox`)return+!!t;if(V(t))return e.options?e.options.some(e=>e.value===t)?t:void 0:Math.max(e.min??-1/0,Math.min(e.max??1/0,t))}function nt(e){if(e.kind!==`xy`)return[e];let{key:t,label:n,step:r,showWhen:i}=e;return[{key:`${t}X`,label:`${n} X`,min:e.minX??-100,max:e.maxX??100,step:r,default:e.default,showWhen:i},{key:`${t}Y`,label:`${n} Y`,min:e.minY??-100,max:e.maxY??100,step:e.stepY??r,default:e.defaultY??e.default,showWhen:i}]}function rt(e){let{key:t,label:n,min:r,max:i,step:a,options:o,showWhen:s}=e,c=e.kind===`tabs`?`select`:!e.kind||e.kind===`slider`||e.kind===`xy`?`range`:e.kind;return{key:t,label:n,type:c,default:H(e,e.default),...o?{options:o.map(({value:e,label:t})=>({value:e,label:t}))}:c===`range`||c===`angle`?{min:r,max:i,step:a}:{},...s&&{showWhen:{key:s.key,values:[...s.values]}}}}var W=e=>!!e&&!e.dialog&&!e.apply&&!e.script&&!e.unlisted,G=(e,t)=>Object.fromEntries(e.map(e=>[e.key,H(e,t[e.key]??e.default)])),K=e=>e.filter(({effect:e,settings:t})=>!e.isNoop?.(t));async function q(e,t,n){let{width:r,height:i}=t,{pixels:a}=t,o=K(e);for(let e=0;e<o.length;){n.throwIfAborted();let{effect:s,settings:c}=o[e];if(Ne(s,c)){a=await s.compute({...t,pixels:a},c,n),e++;continue}let l=await s.prepare?.({...t,pixels:a},c,n),u=A(s.filter(c,!1,l));for(e++;e<o.length&&!O(o[e].effect,o[e].settings);e++)u.push(...A(o[e].effect.filter(o[e].settings)));let d=E(),f=await Re(d,a,r,i),p=M(r,i);k(d,d.surfaces.getTexture(f),p,u),a=N(d,p,r,i).pixels,p.destroy(!0),d.surfaces.dispose(f)}return a}function J(e,t,n){return{...e,isNoop:()=>{let e=n();return e.kind===`none`||e.kind===`effects`&&!K(e.steps).length},filter:r=>{let i=n();return i.kind===`shader`?j(t,{...e.defaults,...r},!1,i.data):i.kind===`effects`?K(i.steps).flatMap(e=>A(e.effect.filter(e.settings))):[]},usesCompute:()=>{let e=n();return e.kind===`pixels`||e.kind===`effects`&&K(e.steps).some(e=>O(e.effect,e.settings))},compute:async(e,t,r)=>{let i=n();if(i.kind===`effects`)return q(i.steps,e,r);if(i.kind!==`pixels`)return e.pixels;if(i.width!==e.width||i.height!==e.height)throw Error(`the plugin returned ${i.width} × ${i.height} pixels instead of ${e.width} × ${e.height}.`);return i.pixels}}}var it=class{base;plugin;events;effect;result={kind:`none`};port=null;params;timer=0;moves=[];constructor(e,t,n){this.base=e,this.plugin=t,this.events=n,this.params=t.params,this.effect=J(e,t,()=>this.result)}snapshot(){let e=this.result;return J(this.base,this.plugin,()=>e)}start(e,t){let n=D.active;if(!n)return;let r=n.selection.active?n.selection.bounds:null,i=null;try{i=JSON.parse(Ge(this.storage,{json:`null`}).json)}catch{}let a={width:n.width,height:n.height,selection:r&&{x:r.x,y:r.y,width:r.width,height:r.height},values:G(this.params,t),effects:(de()?.effects??[]).filter(W).map(e=>({id:e.id,name:e.label,icon:e.icon??``,menu:ue(e.menu),controls:e.params.flatMap(nt).map(rt)})),saved:i,language:T(),texts:this.plugin.texts};e.onload=()=>{e.onload=null;let t=new MessageChannel;this.port=t.port1,t.port1.onmessage=e=>this.receive(e.data),e.contentWindow?.postMessage({source:this.plugin.script,init:a},`*`,[t.port2])},e.srcdoc=R}changed(e,t=!1){this.port?.postMessage({t:t?`reset`:`values`,values:G(this.params,e)})}close(){clearTimeout(this.timer),this.port?.close(),this.port=null,F.set(null)}get storage(){return`plugins.${this.plugin.id}`}update(e){this.result=e,clearTimeout(this.timer),this.timer=window.setTimeout(()=>this.events.onUpdate(),8)}receive(e){try{this.handle(e)}catch(e){this.events.onError(e instanceof Error?e.message:String(e))}}handle(e){switch(e.t){case`shader`:{if(!this.plugin.passes.length)throw Error(`paint.shader: the plugin has no /* shader … */ part.`);let t=e.data;if(!t)return this.update({kind:`shader`,data:null});let{width:n,height:r,values:i}=t;if(!V(n)||!V(r)||n<1||r<1||n>B||r>B||!(i instanceof Float32Array)||i.length!==n*r*4)throw Error(`paint.shader: the data may be at most ${B} × ${B} cells of 4 numbers.`);return this.update({kind:`shader`,data:{width:n,height:r,values:i}})}case`run`:{let t=Array.isArray(e.steps)?e.steps:[];if(t.length>$e)throw Error(`paint.run: at most ${$e} effects are possible.`);return this.update({kind:`effects`,steps:t.map(({effect:e,values:t})=>{let n=fe(String(e));if(!W(n))throw Error(`paint.run: there is no effect "${e}".`);let r={...n.defaults};for(let e of n.params.flatMap(nt))r[e.key]=U(e,t?.[e.key])??r[e.key];return{effect:n,settings:r}})})}case`pixels`:if(!(e.data instanceof Uint8ClampedArray)||!V(e.width)||!V(e.height)||e.data.length!==e.width*e.height*4)throw Error(`paint.pixels needs an ImageData.`);return this.update({kind:`pixels`,pixels:e.data,width:e.width,height:e.height});case`none`:return this.update({kind:`none`});case`set`:{let t=this.params.find(t=>t.key===e.key),n=t&&U(t,e.value);t&&n!==void 0&&this.events.onSet(t.key,n);return}case`image`:return this.sendImage(e.id,V(e.maxSize)?e.maxSize:0);case`handles`:return this.showHandles(e.points,e.lines);case`moved`:return this.moves.shift()?.answered(),this.sendMove();case`save`:if(typeof e.json!=`string`||e.json.length>et)throw Error(`paint.save: that is too much to keep.`);return We(this.storage,{json:e.json});case`size`:return V(e.height)?this.events.onSize(Math.max(0,e.height)):void 0;case`key`:return e.key===`Enter`||e.key===`Escape`?this.events.onKey(e.key):void 0;case`error`:return this.events.onError(String(e.message).slice(0,2e3))}}sendImage(e,t){let n=Fe(E());if(!n)return this.port?.postMessage({t:`image`,id:e,error:`There is no picture.`});let{pixels:r,width:i,height:a}=n,o=t>=1?Math.min(1,t/Math.max(i,a)):1;if(o<1){let e=document.createElement(`canvas`);e.width=i,e.height=a,e.getContext(`2d`).putImageData(new ImageData(new Uint8ClampedArray(r),i,a),0,0);let t=document.createElement(`canvas`);i=t.width=Math.max(1,Math.round(i*o)),a=t.height=Math.max(1,Math.round(a*o));let n=t.getContext(`2d`);n.imageSmoothingQuality=`high`,n.drawImage(e,0,0,i,a),r=n.getImageData(0,0,i,a).data}let s=new Uint8ClampedArray(r);this.port?.postMessage({t:`image`,id:e,pixels:s,width:i,height:a},[s.buffer])}showHandles(e,t){let n=(Array.isArray(e)?e:[]).map(e=>{let[t,n]=Array.isArray(e)?e:[];if(!V(t)||!V(n))throw Error(`paint.handles: every point needs numbers for x and y.`);return{x:t,y:n}});if(n.length>z)throw Error(`paint.handles: at most ${z} points are possible.`);let r=(Array.isArray(t)?t:[]).slice(0,z*4).filter(e=>Array.isArray(e)&&!!n[e[0]]&&!!n[e[1]]);F.set(n.length?{points:n,lines:r,move:(e,t,n,r)=>this.move(e,t,n,r)}:null)}move(e,t,n,r){return new Promise(i=>{let a={index:e,x:t,y:n,done:r,answered:i},o=this.moves.length-1,s=this.moves[o];o>0&&s.index===e&&!s.done?(s.answered(),this.moves[o]=a):this.moves.push(a)===1&&this.sendMove()})}sendMove(){if(!this.moves.length)return;let{index:e,x:t,y:n,done:r}=this.moves[0];this.port?.postMessage({t:`move`,index:e,x:t,y:n,done:r})}},at=a(`<span class="filter-switcher"><button class="m-menu-btn"><img class="m-btn-ic" alt="" draggable="false"/></button> <!></span>`),ot=a(`<button class="m-menu-btn"><img class="m-btn-ic" alt="" draggable="false"/></button> <button class="m-menu-btn"><img class="m-btn-ic" alt="" draggable="false"/></button>`,1),st=a(`<span class="filter-busy" role="progressbar"></span>`),ct=a(`<!> <!>`,1),lt=a(`<button class="btn-secondary"> </button> <button class="btn-primary"> </button>`,1),ut=a(`<p class="script-error svelte-1bhxtru" role="alert"> </p>`),dt=a(`<!> <iframe sandbox="allow-scripts" referrerpolicy="no-referrer"></iframe>`,1);function Y(a,h){se(h,!0);let le=()=>oe(Ke,`$isMobile`,T),[T,ue]=re(),D=r(()=>h.effectId),O=fe(D),k=v(0),A=v(0),j=v(``),M=v(void 0),N=O?.script?new it(O,O.script,{onUpdate:()=>{ee(k),Q()},onSet:(e,t)=>{i(I)[e]=t,Q()},onSize:e=>C(A,e,!0),onKey:e=>e===`Escape`?Ct():i(et)||St(),onError:e=>C(j,e,!0)}):null,F=N?.effect??O,I=v(ie(O?me(O,Ge(`effects.${O.id}`,O.defaults)):{})),L=v(!0),R=v(!1);function $e(){O&&(C(I,structuredClone(g(O.defaults)),!0),N?.changed(g(i(I)),!0),Q())}let z=b(()=>!N&&!!O&&JSON.stringify(i(I))===JSON.stringify(O.defaults)),et=b(()=>(i(k),F?.isNoop?.(i(I))??!1)),B=O?.menu===`Adjustments`||O?.menu===`Segmentation`,V=B?we():Je(),tt=(de()?.effectMenusWithEntries??[]).flatMap(e=>e.effects.map(e=>e.id)),H=B?Ae():tt,U=H.indexOf(D),nt=U>=0?H[(U-1+H.length)%H.length]:D,rt=U>=0?H[(U+1)%H.length]:D,W=fe(nt),G=fe(rt),K=()=>!!F&&Ne(F,i(I)),q=v(!1),J=!1,Y=null,X=null,Z=null,ft=null,pt=e=>`${i(k)} ${JSON.stringify(e)}`,mt=!1;async function ht(e){if(!F?.prepare)return null;X??=new AbortController,C(q,!0);try{return Y??=Fe(E()),Y&&await F.prepare(Y,e,X.signal)}catch(e){return J||Ue(`${F.label} failed: ${e instanceof Error?e.message:String(e)}`,`error`),null}finally{C(q,!1)}}async function gt(){if(mt)return;mt=!0;let e=E();for(let t=``;;){let n=g(i(I)),r=i(L)&&!(F.isNoop?.(n)??!1),a=`${r} ${JSON.stringify(n)}`;if(J||a===t)break;t=a;let o=r?await ht(n):null;J||e.setActiveLayerFilterPreview(o&&i(L)?F.filter(n,!1,o):null)}mt=!1}async function _t(){if(!O)return;let e=g(i(I)),t=await ht(e);if(!t||J)return;let n=E();n.setActiveLayerFilterPreview(null),Le(n,O.label,()=>O.filter(e,!1,t))&&(qe({menu:`effects`,name:O.label,effectId:O.id,apply:()=>Pe(E(),O,e)}),P())}async function vt(e){if(!F?.compute)return null;let t=pt(e);if(ft?.key===t)return ft.pixels;X?.abort();let n=new AbortController;X=n,C(q,!0);try{if(Y??=Fe(E()),!Y)return null;let r=await F.compute(Y,e,n.signal);return n.signal.aborted?null:(ft={key:t,pixels:r},r)}catch(e){return!n.signal.aborted&&!J&&Ue(`${F.label} failed: ${e instanceof Error?e.message:String(e)}`,`error`),null}finally{X===n&&(X=null,C(q,!1))}}function yt(){Z&&clearTimeout(Z);let e=E();if(!i(L)){X?.abort(),e.setActiveLayerFilterPreview(null);return}let t=g(i(I)),n=pt(t);Z=setTimeout(async()=>{let r=await vt(t);if(!r||!Y||J||!i(L))return;let a=await Re(e,r,Y.width,Y.height);!J&&i(L)&&pt(g(i(I)))===n&&e.setActiveLayerTexturePreview(e.surfaces.getTexture(a)),e.surfaces.dispose(a)},Z===null||ft?0:150)}async function bt(){if(!O)return;Z&&clearTimeout(Z);let e=g(i(I)),t=N?.snapshot()??O,n=await vt(e);if(!n||!Y||J)return;let r=E();r.setActiveLayerFilterPreview(null),await Ie(r,O.label,{pixels:n,width:Y.width,height:Y.height})&&(qe({menu:`effects`,name:O.label,effectId:O.id,apply:()=>void ze(E(),t,e)}),P())}function Q(){if(!F)return;if(F.prepare)return void gt();if(K())return yt();Z&&clearTimeout(Z),X?.abort();let e=E();i(L)&&!(F.isNoop?.(i(I))??!1)?e.setActiveLayerFilterPreview(F.filter(i(I))):e.setActiveLayerFilterPreview(null)}function xt(){Q()}o(()=>{O&&We(`effects.${O.id}`,i(I))});function St(){if(!O)return;if(O.prepare)return void _t();if(K())return void bt();let e=E();e.setActiveLayerFilterPreview(null);let t=N?.snapshot()??O;Pe(e,t,i(I))&&(qe({menu:`effects`,name:O.label,effectId:O.id,apply:()=>Pe(E(),t,i(I))}),P())}function Ct(){E().setActiveLayerFilterPreview(null),P()}function wt(e){C(R,!1),e!==h.effectId&&De(e)}function $(){N?.changed(g(i(I))),Q()}ae(()=>{Q(),N&&i(M)&&N.start(i(M),g(i(I)));let e=Oe(()=>i(R),()=>C(R,!1));return()=>{J=!0,N?.close(),Z&&clearTimeout(Z),X?.abort(),e(),E().setActiveLayerFilterPreview(null)}});function Tt(e){if(e.key!==`Enter`||e.repeat||e.ctrlKey||e.altKey||e.metaKey)return;let t=e.target;t&&(t.closest(`textarea, select, button`)||t.tagName===`INPUT`&&![`checkbox`,`radio`,`range`].includes(t.type))||i(et)||(e.preventDefault(),St())}var Et=n();f(`keydown`,p,Tt);var Dt=e(Et),Ot=r=>{{let a=e=>{var n=at(),r=u(n),a=_(r),o=w(r,2),s=e=>{{let t=b(()=>le()?`up`:`down`),n=b(()=>B?Ee():void 0);Me(e,{get placement(){return i(t)},get ariaLabel(){return V},isEnabled:()=>!0,get groups(){return i(n)},onPick:wt})}};y(o,e=>{i(R)&&e(s)}),d(n),S(()=>{x(r,`title`,V),x(r,`aria-label`,V),x(r,`aria-expanded`,i(R)),x(a,`src`,Te)}),t(`click`,r,()=>C(R,!i(R))),l(e,n)},o=r=>{var i=n(),a=e(i),o=n=>{var r=ot(),i=e(r),a=_(i),o=w(i,2),s=_(o);S((e,t)=>{x(i,`title`,W.label),x(i,`aria-label`,e),x(a,`src`,Se),x(o,`title`,G.label),x(o,`aria-label`,t),x(s,`src`,ke)},[()=>B?je({prevDef:W.label}):Ze({prevDef:W.label}),()=>B?Ce({nextDef:G.label}):Xe({nextDef:G.label})]),t(`click`,i,()=>wt(nt)),t(`click`,o,()=>wt(rt)),l(n,r)};y(a,e=>{U>=0&&W&&G&&e(o)}),l(r,i)},f=t=>{var n=ct(),r=e(n);pe(r,{onPreviewChange:xt,onReset:$e,get resetDisabled(){return i(z)},get previewOn(){return i(L)},set previewOn(e){C(L,e,!0)}});var a=w(r,2),o=e=>{var t=st();S(e=>x(t,`aria-label`,e),[()=>Ye()]),l(e,t)};y(a,e=>{i(q)&&e(o)}),l(t,n)},p=n=>{var r=lt(),a=e(r),o=_(a,!0),c=w(a,2),u=_(c,!0);S((e,t)=>{s(o,e),c.disabled=i(et),s(u,t)},[()=>xe(),()=>be()]),t(`click`,a,Ct),t(`click`,c,St),l(n,r)},m=b(()=>O.script?.width??380),h=b(()=>!!N);He(r,{get title(){return O.label},onClose:Ct,get width(){return i(m)},get low(){return i(h)},dock:!0,titleLeft:a,titleRight:o,footerLeft:f,actions:p,children:(t,r)=>{var a=ct(),o=e(a);c(o,17,()=>O.params.filter(e=>Be(e,i(I))),e=>e.key,(t,r)=>{var a=n(),o=e(a),s=e=>{{let t=b(()=>i(r).options??[]);Qe(e,{get label(){return i(r).label},get options(){return i(t)},oninput:$,get value(){return i(I)[i(r).key]},set value(e){i(I)[i(r).key]=e}})}},c=e=>{he(e,{get label(){return i(r).label},oninput:$,get value(){return i(I)[i(r).key]},set value(e){i(I)[i(r).key]=e}})},u=e=>{_e(e,{get label(){return i(r).label},oninput:$,get value(){return i(I)[i(r).key]},set value(e){i(I)[i(r).key]=e}})},d=e=>{{let t=b(()=>i(r).options??[]);ve(e,{get label(){return i(r).label},get options(){return i(t)},get default(){return i(r).default},oninput:$,get value(){return i(I)[i(r).key]},set value(e){i(I)[i(r).key]=e}})}},f=e=>{ye(e,{get param(){return i(r)},get settings(){return i(I)},onChange:$})},p=e=>{{let t=b(()=>i(r).min??0),n=b(()=>i(r).max??360),a=b(()=>i(r).step??1);ge(e,{get min(){return i(t)},get max(){return i(n)},get step(){return i(a)},get default(){return i(r).default},get label(){return i(r).label},oninput:$,onCommit:$,get value(){return i(I)[i(r).key]},set value(e){i(I)[i(r).key]=e}})}},m=e=>{{let t=b(()=>i(r).min??0),n=b(()=>i(r).max??100),a=b(()=>i(r).step??1);Ve(e,{get label(){return i(r).label},get min(){return i(t)},get max(){return i(n)},get step(){return i(a)},get default(){return i(r).default},oninput:$,get gradient(){return i(r).gradient},get centerTick(){return i(r).centerTick},get value(){return i(I)[i(r).key]},set value(e){i(I)[i(r).key]=e}})}};y(o,e=>{i(r).kind===`tabs`?e(s):i(r).kind===`color`?e(c,1):i(r).kind===`checkbox`?e(u,2):i(r).kind===`select`?e(d,3):i(r).kind===`xy`?e(f,4):i(r).kind===`angle`?e(p,5):e(m,-1)}),l(t,a)});var u=w(o,2),d=t=>{var n=dt(),r=e(n),a=e=>{var t=ut(),n=_(t,!0);S(()=>s(n,i(j))),l(e,t)};y(r,e=>{i(j)&&e(a)});var o=w(r,2);let c,u;ne(o,e=>C(M,e),()=>i(M)),S(()=>{c=te(o,1,`script-frame svelte-1bhxtru`,null,c,{empty:!i(A)}),x(o,`title`,O.label),u=ce(o,``,u,{height:`${i(A)??``}px`})}),l(t,n)};y(u,e=>{N&&e(d)}),l(t,a)},$$slots:{titleLeft:!0,titleRight:!0,footerLeft:!0,actions:!0,default:!0}})}};y(Dt,e=>{O&&e(Ot)}),l(a,Et),m(),ue()}le([`click`]);export{Y as default};