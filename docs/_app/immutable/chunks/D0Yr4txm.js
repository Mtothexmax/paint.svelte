import{Tt as e}from"./Dy1VmD9f.js";import{i as t}from"./Dz4-zdJY.js";import{c as n}from"./Cq8R9gGD.js";import"./CvSB1GS_.js";import{V as r,i,m as a}from"./CbyuEfBk.js";import{t as o}from"./Bj4g9K4z.js";var s=((e={},n={})=>(n.locale??t())===`de`?`Gradationskurven`:`Curves`),c=e({clearCurvesCache:()=>_,curvesFilter:()=>y,default:()=>b,defaultCurveSet:()=>l,evalCurve:()=>u}),l={rgb:[{x:0,y:0},{x:1,y:1}],r:[{x:0,y:0},{x:1,y:1}],g:[{x:0,y:0},{x:1,y:1}],b:[{x:0,y:0},{x:1,y:1}]};function u(e,t){let n=e.length;if(n===0)return t;if(t<=e[0].x)return e[0].y;if(t>=e[n-1].x)return e[n-1].y;let r=0;for(r=0;r<n-1&&!(t>=e[r].x&&t<=e[r+1].x);r++);let i=e[r],a=e[r+1],o=r>0?e[r-1]:{x:2*i.x-a.x,y:2*i.y-a.y},s=r+2<n?e[r+2]:{x:2*a.x-i.x,y:2*a.y-i.y},c=(t-i.x)/Math.max(a.x-i.x,1e-6),l=.5*(2*i.y+(-o.y+a.y)*c+(2*o.y-5*i.y+4*a.y-s.y)*c*c+(-o.y+3*i.y-3*a.y+s.y)*c*c*c);return Math.max(0,Math.min(1,l))}function d(e){let t=new Uint8Array(256);for(let n=0;n<256;n++){let r=u(e,n/255);t[n]=Math.round(r*255)}return t}function f(e){let t=d(e.rgb),n=d(e.r),r=d(e.g),i=d(e.b),a=new Uint8Array(256),o=new Uint8Array(256),s=new Uint8Array(256);for(let e=0;e<256;e++)a[e]=n[t[e]],o[e]=r[t[e]],s[e]=i[t[e]];return{r:a,g:o,b:s}}var p=new Map,m=64;function h(e){return JSON.stringify(e)}function g(e){let t=h(e),n=p.get(t);if(n)return n;let{r:i,g:a,b:o}=f(e),s=document.createElement(`canvas`);s.width=256,s.height=1;let c=s.getContext(`2d`),l=c.createImageData(256,1);for(let e=0;e<256;e++)l.data[e*4]=i[e],l.data[e*4+1]=a[e],l.data[e*4+2]=o[e],l.data[e*4+3]=255;c.putImageData(l,0,0);let u=r.from(s);if(u.source&&(u.source.scaleMode=`linear`),p.size>=m){let e=p.keys().next().value;if(e!==void 0){let t=p.get(e);t&&t.destroy(!0),p.delete(e)}}return p.set(t,u),u}function _(){for(let e of p.values())e.destroy(!0);p.clear()}var v=`
	in vec2 vTextureCoord;
	out vec4 finalColor;

	uniform sampler2D uTexture;
	uniform sampler2D uLut;

${n}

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
`;function y(e){let t=a.from({vertex:o,fragment:v,name:`curves`});return new i({glProgram:t,resources:{uLut:g(e).source}})}var b={label:s(),icon:`📈`,params:[],dialog:`curves`,filter:()=>y(l),isNoop:()=>!1};export{s as a,u as i,c as n,l as r,y as t};