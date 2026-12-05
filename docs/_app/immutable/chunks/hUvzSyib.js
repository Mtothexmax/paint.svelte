import{wt as e}from"./O9tsbdb3.js";import"./-cdv0SWl.js";import{V as t,i as n,m as r}from"./CLSBDHIz.js";import{s as i}from"./B0qgwCbj.js";import{n as a}from"./DPdePvY1.js";var o=e({clearCurvesCache:()=>h,curvesFilter:()=>_,default:()=>v,defaultCurveSet:()=>s,evalCurve:()=>c}),s={rgb:[{x:0,y:0},{x:1,y:1}],r:[{x:0,y:0},{x:1,y:1}],g:[{x:0,y:0},{x:1,y:1}],b:[{x:0,y:0},{x:1,y:1}]};function c(e,t){let n=e.length;if(n===0)return t;if(t<=e[0].x)return e[0].y;if(t>=e[n-1].x)return e[n-1].y;let r=0;for(r=0;r<n-1&&!(t>=e[r].x&&t<=e[r+1].x);r++);let i=e[Math.max(0,r-1)],a=e[r],o=e[r+1],s=e[Math.min(n-1,r+2)],c=(t-a.x)/Math.max(o.x-a.x,1e-6),l=.5*(2*a.y+(-i.y+o.y)*c+(2*i.y-5*a.y+4*o.y-s.y)*c*c+(-i.y+3*a.y-3*o.y+s.y)*c*c*c);return Math.max(0,Math.min(1,l))}function l(e){let t=new Uint8Array(256);for(let n=0;n<256;n++){let r=c(e,n/255);t[n]=Math.round(r*255)}return t}function u(e){let t=l(e.rgb),n=l(e.r),r=l(e.g),i=l(e.b),a=new Uint8Array(256),o=new Uint8Array(256),s=new Uint8Array(256);for(let e=0;e<256;e++)a[e]=n[t[e]],o[e]=r[t[e]],s[e]=i[t[e]];return{r:a,g:o,b:s}}var d=new Map,f=64;function p(e){return JSON.stringify(e)}function m(e){let n=p(e),r=d.get(n);if(r)return r;let{r:i,g:a,b:o}=u(e),s=document.createElement(`canvas`);s.width=256,s.height=1;let c=s.getContext(`2d`),l=c.createImageData(256,1);for(let e=0;e<256;e++)l.data[e*4]=i[e],l.data[e*4+1]=a[e],l.data[e*4+2]=o[e],l.data[e*4+3]=255;c.putImageData(l,0,0);let m=t.from(s);if(m.source&&(m.source.scaleMode=`linear`),d.size>=f){let e=d.keys().next().value;if(e!==void 0){let t=d.get(e);t&&t.destroy(!0),d.delete(e)}}return d.set(n,m),m}function h(){for(let e of d.values())e.destroy(!0);d.clear()}var g=`
	in vec2 vTextureCoord;
	out vec4 finalColor;

	uniform sampler2D uTexture;
	uniform sampler2D uLut;

${i}

	void main()
	{
		vec4 c = adjustSample(uTexture, vTextureCoord);
		if (c.a <= 0.0)
		{
			finalColor = vec4(0.0);
			return;
		}
		vec3 rgb = vec3(
			texture(uLut, vec2(c.r, 0.5)).r,
			texture(uLut, vec2(c.g, 0.5)).g,
			texture(uLut, vec2(c.b, 0.5)).b
		);
		finalColor = adjustOutput(rgb, c.a);
	}
`;function _(e){let t=r.from({vertex:a,fragment:g,name:`curves`});return new n({glProgram:t,resources:{uLut:m(e).source}})}var v={label:`Curves`,icon:`📈`,params:[],dialog:`curves`,filter:()=>_(s),isNoop:()=>!1};export{c as i,o as n,s as r,_ as t};