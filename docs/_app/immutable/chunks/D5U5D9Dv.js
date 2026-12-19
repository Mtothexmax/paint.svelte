import{i as e}from"./Dz4-zdJY.js";import{u as t}from"./Cq8R9gGD.js";import{R as n}from"./CkbhNdaG.js";import"./CvSB1GS_.js";import{U as r}from"./CbyuEfBk.js";var i=((t={},n={})=>(n.locale??e())===`de`?`er lässt sich nicht übersetzen.`:`it does not compile.`),a=((t={},n={})=>(n.locale??e())===`de`?`WebGL 2 ist auf diesem Gerät nicht verfügbar.`:`WebGL 2 is not available on this device.`),o=`
uniform highp sampler2D uData;
uniform vec2 uDataSize;
vec4 data(vec2 cell)
{
	return texelFetch(uData, ivec2(clamp(cell, vec2(0.0), uDataSize - 1.0)), 0);
}
`,s={width:1,height:1,values:new Float32Array(4)},c=null;function l(e){if(c?.data===e)return c.source;c?.source.destroy();let t=new r({resource:e.values,width:e.width,height:e.height,format:`rgba32float`,alphaMode:`no-premultiply-alpha`,scaleMode:`nearest`,autoGenerateMipmaps:!1});return c={data:e,source:t},t}var u=`
vec4 pixel(vec2 p)
{
	vec4 c = texture(uTexture, clamp(p, vec2(0.5), uSize - 0.5) * uInputSize.zw);
	return c.a > 0.0 ? vec4(c.rgb / c.a, c.a) : vec4(0.0);
}
vec4 pixelOrClear(vec2 p)
{
	return any(lessThan(p, vec2(0.0))) || any(greaterThan(p, uSize)) ? vec4(0.0) : pixel(p);
}
vec4 over(vec4 top, vec4 bottom)
{
	float a = top.a + bottom.a * (1.0 - top.a);
	return a > 0.0 ? vec4((top.rgb * top.a + bottom.rgb * bottom.a * (1.0 - top.a)) / a, a) : vec4(0.0);
}
// Where the needle of an angle control points: 0 = up, 90 = right.
vec2 direction(float degrees)
{
	float a = radians(degrees);
	return vec2(sin(a), -cos(a));
}
float luma(vec3 c)
{
	return dot(c, vec3(0.299, 0.587, 0.114));
}
vec3 rgb2hsv(vec3 c)
{
	float hi = max(c.r, max(c.g, c.b));
	float d = hi - min(c.r, min(c.g, c.b));
	float h = 0.0;
	if (d > 0.0)
	{
		if (hi == c.r) h = mod((c.g - c.b) / d, 6.0);
		else if (hi == c.g) h = (c.b - c.r) / d + 2.0;
		else h = (c.r - c.g) / d + 4.0;
	}
	return vec3(h / 6.0, hi > 0.0 ? d / hi : 0.0, hi);
}
vec3 hsv2rgb(vec3 c)
{
	vec3 k = clamp(abs(mod(c.x * 6.0 + vec3(0.0, 4.0, 2.0), 6.0) - 3.0) - 1.0, 0.0, 1.0);
	return c.z * mix(vec3(1.0), k, c.y);
}
float random(vec2 p)
{
	uvec2 q = uvec2(ivec2(floor(p))) * uvec2(1597334677u, 3812015801u);
	uint n = (q.x ^ q.y) * 1597334677u;
	n = (n ^ (n >> 15)) * 2246822519u;
	return float((n ^ (n >> 13)) >> 8) / 16777215.0;
}
`;function d(e,t){return`#version 300 es
precision highp float;
precision highp int;
in vec2 vTextureCoord;
out vec4 finalColor;
uniform vec4 uInputSize;
uniform sampler2D uTexture;
uniform vec2 uSize;
uniform vec4 uSelection;
${e.params.map(e=>`uniform ${e.kind===`color`?`vec3`:`float`} u_${e.key};`).join(`
`)}
${u}${e.script===null?``:o}
#line ${t.line}
${t.code}
void main()
{
	vec4 c = clamp(effect(vTextureCoord * uInputSize.xy), 0.0, 1.0);
	finalColor = vec4(c.rgb * c.a, c.a);
}
`}function f(e){let t=document.createElement(`canvas`);t.width=t.height=1;let n=t.getContext(`webgl2`);if(!n)return a();try{for(let t of e.passes){let r=n.createShader(n.FRAGMENT_SHADER);if(n.shaderSource(r,d(e,t)),n.compileShader(r),!n.getShaderParameter(r,n.COMPILE_STATUS))return(n.getShaderInfoLog(r)??``).replace(/\0/g,``).trim()||i()}return null}finally{n.getExtension(`WEBGL_lose_context`)?.loseContext()}}function p(e,r,i=!1,a=null){let o=n.active,c=[o?.width??1,o?.height??1],u=!i&&o?.selection.active?o.selection.bounds:null,f=e.script===null?null:a??s;return e.passes.map(n=>{let i={uSize:{value:c,type:`vec2<f32>`},uSelection:{value:u?[u.x,u.y,u.width,u.height]:[0,0,...c],type:`vec4<f32>`}};for(let t of e.params){let e=r[t.key];i[`u_${t.key}`]=t.kind===`color`?{value:[(e>>16&255)/255,(e>>8&255)/255,(e&255)/255],type:`vec3<f32>`}:{value:e,type:`f32`}}return f?(i.uDataSize={value:[f.width,f.height],type:`vec2<f32>`},t(d(e,n),i,0,{uData:l(f)})):t(d(e,n),i)})}export{p as n,f as t};