const __vite__mapDeps=(i,m=__vite__mapDeps,d=(m.f||(m.f=["./DQe6OBLb.js","./2jixOsQP.js","./BdFj1Esq.js","./BGDrcVWm.js","./n_izy7aY.js","./Dn212JX9.js","./CSymJnzi.js","./BUxvIAkH.js","./DYNgdXPO.js","./Chb1ob9C.js"])))=>i.map(i=>d[i]);
import{ct as e,ut as t,yt as n}from"./2jixOsQP.js";import"./_WOEkEI8.js";import{t as r}from"./HclGiUj8.js";import{D as i,F as a,N as o,P as s,f as c,ht as l,j as u,mt as d,w as f,x as p}from"./BO2nIo0e.js";import{A as m,C as h,J as g,O as _,S as v,T as y,V as b,Y as x,_ as S,at as C,b as w,d as T,et as E,f as ee,i as D,it as O,l as k,m as A,o as te,rt as j,s as ne,tt as re,v as ie,x as M,z as ae}from"./BdFj1Esq.js";import{t as oe}from"./Dy2Zqe5Q.js";import{t as se}from"./Chb1ob9C.js";import{D as ce,O as le,S as ue,d as de,f as fe,g as pe,h as me,w as he,x as ge}from"./BGDrcVWm.js";import{n as N}from"./DYNgdXPO.js";import{n as _e,t as ve}from"./BjsAtqGT.js";import{d as ye,f as be}from"./CSymJnzi.js";var xe=`
in vec2 vTextureCoord;
in vec4 vColor;

out vec4 finalColor;

uniform float uBlend;

uniform sampler2D uTexture;
uniform sampler2D uBackTexture;

{FUNCTIONS}

void main()
{ 
    vec4 back = texture(uBackTexture, vTextureCoord);
    vec4 front = texture(uTexture, vTextureCoord);
    float blendedAlpha = front.a + back.a * (1.0 - front.a);
    
    {MAIN}
}
`,Se=`in vec2 aPosition;
out vec2 vTextureCoord;
out vec2 backgroundUv;

uniform vec4 uInputSize;
uniform vec4 uOutputFrame;
uniform vec4 uOutputTexture;

vec4 filterVertexPosition( void )
{
    vec2 position = aPosition * uOutputFrame.zw + uOutputFrame.xy;
    
    position.x = position.x * (2.0 / uOutputTexture.x) - 1.0;
    position.y = position.y * (2.0*uOutputTexture.z / uOutputTexture.y) - uOutputTexture.z;

    return vec4(position, 0.0, 1.0);
}

vec2 filterTextureCoord( void )
{
    return aPosition * (uOutputFrame.zw * uInputSize.zw);
}

void main(void)
{
    gl_Position = filterVertexPosition();
    vTextureCoord = filterTextureCoord();
}
`,Ce=`
struct GlobalFilterUniforms {
  uInputSize:vec4<f32>,
  uInputPixel:vec4<f32>,
  uInputClamp:vec4<f32>,
  uOutputFrame:vec4<f32>,
  uGlobalFrame:vec4<f32>,
  uOutputTexture:vec4<f32>,
};

struct BlendUniforms {
  uBlend:f32,
};

@group(0) @binding(0) var<uniform> gfu: GlobalFilterUniforms;
@group(0) @binding(1) var uTexture: texture_2d<f32>;
@group(0) @binding(2) var uSampler : sampler;
@group(0) @binding(3) var uBackTexture: texture_2d<f32>;

@group(1) @binding(0) var<uniform> blendUniforms : BlendUniforms;


struct VSOutput {
    @builtin(position) position: vec4<f32>,
    @location(0) uv : vec2<f32>
  };

fn filterVertexPosition(aPosition:vec2<f32>) -> vec4<f32>
{
    var position = aPosition * gfu.uOutputFrame.zw + gfu.uOutputFrame.xy;

    position.x = position.x * (2.0 / gfu.uOutputTexture.x) - 1.0;
    position.y = position.y * (2.0*gfu.uOutputTexture.z / gfu.uOutputTexture.y) - gfu.uOutputTexture.z;

    return vec4(position, 0.0, 1.0);
}

fn filterTextureCoord( aPosition:vec2<f32> ) -> vec2<f32>
{
    return aPosition * (gfu.uOutputFrame.zw * gfu.uInputSize.zw);
}

fn globalTextureCoord( aPosition:vec2<f32> ) -> vec2<f32>
{
  return  (aPosition.xy / gfu.uGlobalFrame.zw) + (gfu.uGlobalFrame.xy / gfu.uGlobalFrame.zw);  
}
  
@vertex
fn mainVertex(
  @location(0) aPosition : vec2<f32>, 
) -> VSOutput {
  return VSOutput(
   filterVertexPosition(aPosition),
   filterTextureCoord(aPosition)
  );
}

{FUNCTIONS}

@fragment
fn mainFragment(
  @location(0) uv: vec2<f32>
) -> @location(0) vec4<f32> {


   var back =  textureSample(uBackTexture, uSampler, uv);
   var front = textureSample(uTexture, uSampler, uv);
   var blendedAlpha = front.a + back.a * (1.0 - front.a);
   
   var out = vec4<f32>(0.0,0.0,0.0,0.0);

   {MAIN}

   return out;
}`,P=class extends D{constructor(e){let t=e.gpu,n=we({source:Ce,...t}),r=ee.from({vertex:{source:n,entryPoint:`mainVertex`},fragment:{source:n,entryPoint:`mainFragment`}}),i=e.gl,a=we({source:xe,...i}),o=A.from({vertex:Se,fragment:a}),s=new T({uBlend:{value:1,type:`f32`}});super({gpuProgram:r,glProgram:o,blendRequired:!0,resources:{blendUniforms:s,uBackTexture:b.EMPTY}})}};function we(e){let{source:t,functions:n,main:r}=e;return t.replace(`{FUNCTIONS}`,n).replace(`{MAIN}`,r)}var Te=`
	float getLuminosity(vec3 c) {
		return 0.3 * c.r + 0.59 * c.g + 0.11 * c.b;
	}

	vec3 setLuminosity(vec3 c, float lum) {
		float modLum = lum - getLuminosity(c);
		vec3 color = c.rgb + vec3(modLum);

		// clip back into legal range
		modLum = getLuminosity(color);
		vec3 modLumVec = vec3(modLum);

		float cMin = min(color.r, min(color.g, color.b));
		float cMax = max(color.r, max(color.g, color.b));

		if(cMin < 0.0) {
			color = mix(modLumVec, color, modLum / (modLum - cMin));
		}

		if(cMax > 1.0) {
			color = mix(modLumVec, color, (1.0 - modLum) / (cMax - modLum));
		}

		return color;
	}

	float getSaturation(vec3 c) {
		return max(c.r, max(c.g, c.b)) - min(c.r, min(c.g, c.b));
	}

	vec3 setSaturationMinMidMax(vec3 cSorted, float s) {
		vec3 colorSorted = cSorted;

		if(colorSorted.z > colorSorted.x) {
			colorSorted.y = (((colorSorted.y - colorSorted.x) * s) / (colorSorted.z - colorSorted.x));
			colorSorted.z = s;
		}
		else {
			colorSorted.y = 0.0;
			colorSorted.z = 0.0;
		}

		colorSorted.x = 0.0;

		return colorSorted;
	}

	vec3 setSaturation(vec3 c, float s) {
		vec3 color = c;

		if(color.r <= color.g && color.r <= color.b) {
			if(color.g <= color.b) {
				color = setSaturationMinMidMax(color.rgb, s).rgb;
			}
			else {
				color = setSaturationMinMidMax(color.rbg, s).rbg;
			}
		}
		else if(color.g <= color.r && color.g <= color.b) {
			if(color.r <= color.b) {
				color = setSaturationMinMidMax(color.grb, s).grb;
			}
			else {
				color = setSaturationMinMidMax(color.gbr, s).gbr;
			}
		}
		else {
			// Using bgr for both fixes part of hue
			if(color.r <= color.g) {
				color = setSaturationMinMidMax(color.brg, s).brg;
			}
			else {
				color = setSaturationMinMidMax(color.bgr, s).bgr;
			}
		}

		return color;
	}
    `,Ee=`
	fn getLuminosity(c: vec3<f32>) -> f32
	{
		return 0.3*c.r + 0.59*c.g + 0.11*c.b;
	}

	fn setLuminosity(c: vec3<f32>, lum: f32) -> vec3<f32>
	{
		var modLum: f32 = lum - getLuminosity(c);
		var color: vec3<f32> = c.rgb + modLum;

		// clip back into legal range
		modLum = getLuminosity(color);
		let modLumVec = vec3<f32>(modLum);

		let cMin: f32 = min(color.r, min(color.g, color.b));
		let cMax: f32 = max(color.r, max(color.g, color.b));

		if(cMin < 0.0)
		{
			color = mix(modLumVec, color, modLum / (modLum - cMin));
		}

		if(cMax > 1.0)
		{
			color = mix(modLumVec, color, (1 - modLum) / (cMax - modLum));
		}

		return color;
	}

	fn getSaturation(c: vec3<f32>) -> f32
	{
		return max(c.r, max(c.g, c.b)) - min(c.r, min(c.g, c.b));
	}

	fn setSaturationMinMidMax(cSorted: vec3<f32>, s: f32) -> vec3<f32>
	{
		var colorSorted = cSorted;

		if(colorSorted.z > colorSorted.x)
		{
			colorSorted.y = (((colorSorted.y - colorSorted.x) * s) / (colorSorted.z - colorSorted.x));
			colorSorted.z = s;
		}
		else
		{
			colorSorted.y = 0;
			colorSorted.z = 0;
		}

		colorSorted.x = 0;

		return colorSorted;
	}

	fn setSaturation(c: vec3<f32>, s: f32) -> vec3<f32>
	{
		var color = c;

		if (color.r <= color.g && color.r <= color.b)
		{
			if (color.g <= color.b)
			{
				color = vec3<f32>(setSaturationMinMidMax(color.rgb, s)).rgb;
			}
			else
			{
				color = vec3<f32>(setSaturationMinMidMax(color.rbg, s)).rbg;
			}
		}
		else if (color.g <= color.r && color.g <= color.b)
		{
			if (color.r <= color.b)
			{
				color = vec3<f32>(setSaturationMinMidMax(color.grb, s)).grb;
			}
			else
			{
				color = vec3<f32>(setSaturationMinMidMax(color.gbr, s)).gbr;
			}
		}
		else
		{
			// Using bgr for both fixes part of hue
			if (color.r <= color.g)
			{
				color = vec3<f32>(setSaturationMinMidMax(color.brg, s)).brg;
			}
			else
			{
				color  = vec3<f32>(setSaturationMinMidMax(color.bgr, s)).bgr;
			}
		}

		return color;
	}
	`,De=class extends P{constructor(){super({gl:{functions:`
                ${Te}

                vec3 blendColor(vec3 base, vec3 blend,  float opacity)
                {
                    return (setLuminosity(blend, getLuminosity(base)) * opacity + base * (1.0 - opacity));
                }
                `,main:`
                finalColor = vec4(blendColor(back.rgb, front.rgb,front.a), blendedAlpha) * uBlend;
                `},gpu:{functions:`
                ${Ee}

                fn blendColorOpacity(base:vec3<f32>,  blend:vec3<f32>,  opacity:f32) -> vec3<f32>
                {
                    return (setLuminosity(blend, getLuminosity(base)) * opacity + base * (1.0 - opacity));
                }
                `,main:`
                out = vec4<f32>(blendColorOpacity(back.rgb, front.rgb, front.a), blendedAlpha) * blendUniforms.uBlend;
                `}})}};De.extension={name:`color`,type:O.BlendMode};var Oe=class extends P{constructor(){super({gl:{functions:`
                float colorBurn(float base, float blend)
                {
                    return max((1.0 - ((1.0 - base) / blend)), 0.0);
                }

                vec3 blendColorBurn(vec3 base, vec3 blend, float opacity)
                {
                    vec3 blended = vec3(
                        colorBurn(base.r, blend.r),
                        colorBurn(base.g, blend.g),
                        colorBurn(base.b, blend.b)
                    );

                    return (blended * opacity + base * (1.0 - opacity));
                }
            `,main:`
                finalColor = vec4(blendColorBurn(back.rgb, front.rgb,front.a), blendedAlpha) * uBlend;
            `},gpu:{functions:`
                fn colorBurn(base:f32, blend:f32) -> f32
                {
                    return max((1.0-((1.0-base)/blend)),0.0);
                }

                fn blendColorBurn(base: vec3<f32>, blend: vec3<f32>, opacity: f32) -> vec3<f32>
                {
                    let blended = vec3<f32>(
                        colorBurn(base.r, blend.r),
                        colorBurn(base.g, blend.g),
                        colorBurn(base.b, blend.b)
                    );

                    return (blended * opacity + base * (1.0 - opacity));
                }
            `,main:`
                out = vec4<f32>(blendColorBurn(back.rgb, front.rgb, front.a), blendedAlpha) * blendUniforms.uBlend;
            `}})}};Oe.extension={name:`color-burn`,type:O.BlendMode};var ke=class extends P{constructor(){super({gl:{functions:`
                float colorDodge(float base, float blend)
                {
                    return base / (1.0 - blend);
                }

                vec3 blendColorDodge(vec3 base, vec3 blend, float opacity)
                {
                    vec3 blended = vec3(
                        colorDodge(base.r, blend.r),
                        colorDodge(base.g, blend.g),
                        colorDodge(base.b, blend.b)
                    );

                    return (blended * opacity + base * (1.0 - opacity));
                }
                `,main:`
                finalColor = vec4(blendColorDodge(back.rgb, front.rgb,front.a), blendedAlpha) * uBlend;
                `},gpu:{functions:`
                fn colorDodge(base: f32, blend: f32) -> f32
                {
                    return base / (1.0 - blend);
                }

                fn blendColorDodge(base: vec3<f32>, blend: vec3<f32>, opacity: f32) -> vec3<f32>
                {
                    let blended = vec3<f32>(
                        colorDodge(base.r, blend.r),
                        colorDodge(base.g, blend.g),
                        colorDodge(base.b, blend.b)
                    );

                    return (blended * opacity + base * (1.0 - opacity));
                }
                `,main:`
                    out = vec4<f32>(blendColorDodge(back.rgb, front.rgb, front.a), blendedAlpha) * blendUniforms.uBlend;
                `}})}};ke.extension={name:`color-dodge`,type:O.BlendMode};var Ae=class extends P{constructor(){super({gl:{functions:`
                vec3 blendDarken(vec3 base, vec3 blend, float opacity)
                {
                    return (min(base, blend) * opacity + base * (1.0 - opacity));
                }
                `,main:`
                finalColor = vec4(blendDarken(back.rgb, front.rgb,front.a), blendedAlpha) * uBlend;
                `},gpu:{functions:`
                fn blendDarken(base:vec3<f32>,  blend:vec3<f32>,  opacity:f32) -> vec3<f32>
                {
                    return (min(blend,base) * opacity + base * (1.0 - opacity));
                }
                `,main:`
                out = vec4<f32>(blendDarken(back.rgb, front.rgb, front.a), blendedAlpha) * blendUniforms.uBlend;
                `}})}};Ae.extension={name:`darken`,type:O.BlendMode};var je=class extends P{constructor(){super({gl:{functions:`
                vec3 blendDifference(vec3 base, vec3 blend,  float opacity)
                {
                    return (abs(blend - base) * opacity + base * (1.0 - opacity));
                }
            `,main:`
                finalColor = vec4(blendDifference(back.rgb, front.rgb,front.a), blendedAlpha) * uBlend;
            `},gpu:{functions:`
                fn blendDifference(base:vec3<f32>,  blend:vec3<f32>,  opacity:f32) -> vec3<f32>
                {
                    return (abs(blend - base) * opacity + base * (1.0 - opacity));
                }
            `,main:`
                out = vec4<f32>(blendDifference(back.rgb, front.rgb, front.a), blendedAlpha) * blendUniforms.uBlend;
            `}})}};je.extension={name:`difference`,type:O.BlendMode};var Me=class extends P{constructor(){super({gl:{functions:`
                float divide(float base, float blend)
                {
                    return (blend > 0.0) ? clamp(base / blend, 0.0, 1.0) : 1.0;
                }

                vec3 blendDivide(vec3 base, vec3 blend, float opacity)
                {
                    vec3 blended = vec3(
                        divide(base.r, blend.r),
                        divide(base.g, blend.g),
                        divide(base.b, blend.b)
                    );

                    return (blended * opacity + base * (1.0 - opacity));
                }
                `,main:`
                finalColor = vec4(blendDivide(back.rgb, front.rgb,front.a), blendedAlpha) * uBlend;
                `},gpu:{functions:`
                fn divide(base: f32, blend: f32) -> f32
                {
                    return select(1.0, clamp(base / blend, 0.0, 1.0), blend > 0.0);
                }

                fn blendDivide(base: vec3<f32>, blend: vec3<f32>, opacity: f32) -> vec3<f32>
                {
                    let blended = vec3<f32>(
                        divide(base.r, blend.r),
                        divide(base.g, blend.g),
                        divide(base.b, blend.b)
                    );
                    return (blended * opacity + base * (1.0 - opacity));
                }
            `,main:`
                out = vec4<f32>(blendDivide(back.rgb, front.rgb, front.a), blendedAlpha) * blendUniforms.uBlend;
            `}})}};Me.extension={name:`divide`,type:O.BlendMode};var Ne=class extends P{constructor(){super({gl:{functions:`
                vec3 exclusion(vec3 base, vec3 blend)
                {
                    return base + blend - 2.0 * base * blend;
                }

                vec3 blendExclusion(vec3 base, vec3 blend, float opacity)
                {
                    return (exclusion(base, blend) * opacity + base * (1.0 - opacity));
                }
                `,main:`
                finalColor = vec4(blendExclusion(back.rgb, front.rgb,front.a), blendedAlpha) * uBlend;
                `},gpu:{functions:`
                fn exclusion(base: vec3<f32>, blend: vec3<f32>) -> vec3<f32>
                {
                    return base+blend-2.0*base*blend;
                }

                fn blendExclusion(base: vec3<f32>, blend: vec3<f32>, opacity: f32) -> vec3<f32>
                {
                    return (exclusion(base, blend) * opacity + base * (1.0 - opacity));
                }
            `,main:`
                out = vec4<f32>(blendExclusion(back.rgb, front.rgb, front.a), blendedAlpha) * blendUniforms.uBlend;
            `}})}};Ne.extension={name:`exclusion`,type:O.BlendMode};var Pe=class extends P{constructor(){super({gl:{functions:`
                float hardLight(float base, float blend)
                {
                    return (blend < 0.5) ? 2.0 * base * blend : 1.0 - 2.0 * (1.0 - base) * (1.0 - blend);
                }

                vec3 blendHardLight(vec3 base, vec3 blend, float opacity)
                {
                    vec3 blended = vec3(
                        hardLight(base.r, blend.r),
                        hardLight(base.g, blend.g),
                        hardLight(base.b, blend.b)
                    );

                    return (blended * opacity + base * (1.0 - opacity));
                }
            `,main:`
                finalColor = vec4(blendHardLight(back.rgb, front.rgb,front.a), blendedAlpha) * uBlend;
            `},gpu:{functions:`
                fn hardLight(base: f32, blend: f32) -> f32
                {
                    return select(1.0 - 2.0 * (1.0 - base) * (1.0 - blend), 2.0 * base * blend, blend < 0.5);
                }

                fn blendHardLight(base: vec3<f32>, blend: vec3<f32>, opacity: f32) -> vec3<f32>
                {
                    let blended = vec3<f32>(
                        hardLight(base.r, blend.r),
                        hardLight(base.g, blend.g),
                        hardLight(base.b, blend.b)
                    );
                    return (blended * opacity + base * (1.0 - opacity));
                }
                `,main:`
                out = vec4<f32>(blendHardLight(back.rgb, front.rgb, front.a), blendedAlpha) * blendUniforms.uBlend;
                `}})}};Pe.extension={name:`hard-light`,type:O.BlendMode};var Fe=class extends P{constructor(){super({gl:{functions:`
                float hardMix(float base, float blend)
                {
                    return (base + blend >= 1.0) ? 1.0 : 0.0;
                }

                vec3 blendHardMix(vec3 base, vec3 blend,  float opacity)
                {
                    vec3 blended = vec3(
                        hardMix(base.r, blend.r),
                        hardMix(base.g, blend.g),
                        hardMix(base.b, blend.b)
                    );
                    return (blended * opacity + base * (1.0 - opacity));
                }
            `,main:`
                finalColor = vec4(blendHardMix(back.rgb, front.rgb,front.a), blendedAlpha) * uBlend;
            `},gpu:{functions:`
                fn hardMix(base: f32, blend: f32) -> f32
                {
                    return select(0.0, 1.0, base + blend >= 1.0);
                }

                fn blendHardMix(base:vec3<f32>,  blend:vec3<f32>,  opacity:f32) -> vec3<f32>
                {
                    let blended: vec3<f32> = vec3<f32>(
                        hardMix(base.r, blend.r),
                        hardMix(base.g, blend.g),
                        hardMix(base.b, blend.b)
                    );
                    return (blended * opacity + base * (1.0 - opacity));
                }
            `,main:`
                out = vec4<f32>(blendHardMix(back.rgb, front.rgb, front.a), blendedAlpha) * blendUniforms.uBlend;
            `}})}};Fe.extension={name:`hard-mix`,type:O.BlendMode};var Ie=class extends P{constructor(){super({gl:{functions:`
                vec3 blendLighten(vec3 base, vec3 blend, float opacity)
                {
                    return (max(base, blend) * opacity + base * (1.0 - opacity));
                }
                `,main:`
                finalColor = vec4(blendLighten(back.rgb, front.rgb,front.a), blendedAlpha) * uBlend;
                `},gpu:{functions:`
                fn blendLighten(base:vec3<f32>,  blend:vec3<f32>,  opacity:f32) -> vec3<f32>
                {
                    return (max(base, blend) * opacity + base * (1.0 - opacity));
                }
            `,main:`
                out = vec4<f32>(blendLighten(back.rgb, front.rgb, front.a), blendedAlpha) * blendUniforms.uBlend;
            `}})}};Ie.extension={name:`lighten`,type:O.BlendMode};var Le=class extends P{constructor(){super({gl:{functions:`
                float linearBurn(float base, float blend)
                {
                    return max(0.0, base + blend - 1.0);
                }

                vec3 blendLinearBurn(vec3 base, vec3 blend, float opacity)
                {
                    vec3 blended = vec3(
                        linearBurn(base.r, blend.r),
                        linearBurn(base.g, blend.g),
                        linearBurn(base.b, blend.b)
                    );

                    return (blended * opacity + base * (1.0 - opacity));
                }
                `,main:`
                finalColor = vec4(blendLinearBurn(back.rgb, front.rgb,front.a), blendedAlpha) * uBlend;
                `},gpu:{functions:`
                fn linearBurn(base: f32, blend: f32) -> f32
                {
                    return max(0.0, base + blend - 1.0);
                }

                fn blendLinearBurn(base:vec3<f32>,  blend:vec3<f32>,  opacity:f32) -> vec3<f32>
                {
                    let blended = vec3<f32>(
                        linearBurn(base.r, blend.r),
                        linearBurn(base.g, blend.g),
                        linearBurn(base.b, blend.b)
                    );

                    return (blended * opacity + base * (1.0 - opacity));
                }
                `,main:`
                out = vec4<f32>(blendLinearBurn(back.rgb, front.rgb, front.a), blendedAlpha) * blendUniforms.uBlend;
                `}})}};Le.extension={name:`linear-burn`,type:O.BlendMode};var Re=class extends P{constructor(){super({gl:{functions:`
                float linearDodge(float base, float blend) {
                    return min(1.0, base + blend);
                }

                vec3 blendLinearDodge(vec3 base, vec3 blend, float opacity) {
                    vec3 blended = vec3(
                        linearDodge(base.r, blend.r),
                        linearDodge(base.g, blend.g),
                        linearDodge(base.b, blend.b)
                    );
                    return (blended * opacity + base * (1.0 - opacity));
                }
                `,main:`
                finalColor = vec4(blendLinearDodge(back.rgb, front.rgb,front.a), blendedAlpha) * uBlend;
                `},gpu:{functions:`
                fn linearDodge(base: f32, blend: f32) -> f32
                {
                    return min(1, base + blend);
                }

                fn blendLinearDodge(base:vec3<f32>, blend:vec3<f32>,  opacity:f32) -> vec3<f32>
                {
                    let blended = vec3<f32>(
                        linearDodge(base.r, blend.r),
                        linearDodge(base.g, blend.g),
                        linearDodge(base.b, blend.b)
                    );

                    return (blended * opacity + base * (1.0 - opacity));
                }
            `,main:`
                out = vec4<f32>(blendLinearDodge(back.rgb, front.rgb, front.a), blendedAlpha) * blendUniforms.uBlend;
            `}})}};Re.extension={name:`linear-dodge`,type:O.BlendMode};var ze=class extends P{constructor(){super({gl:{functions:`
                float linearBurn(float base, float blend) {
                    return max(0.0, base + blend - 1.0);
                }

                float linearDodge(float base, float blend) {
                    return min(1.0, base + blend);
                }

                float linearLight(float base, float blend) {
                    return (blend <= 0.5) ? linearBurn(base,2.0*blend) : linearBurn(base,2.0*(blend-0.5));
                }

                vec3 blendLinearLight(vec3 base, vec3 blend, float opacity) {
                    vec3 blended = vec3(
                        linearLight(base.r, blend.r),
                        linearLight(base.g, blend.g),
                        linearLight(base.b, blend.b)
                    );

                    return (blended * opacity + base * (1.0 - opacity));
                }
            `,main:`
                finalColor = vec4(blendLinearLight(back.rgb, front.rgb,front.a), blendedAlpha) * uBlend;
                `},gpu:{functions:`
                fn linearBurn(base: f32, blend: f32) -> f32
                {
                    return max(0.0, base + blend - 1.0);
                }

                fn linearDodge(base: f32, blend: f32) -> f32
                {
                    return min(1.0, base + blend);
                }

                fn linearLight(base: f32, blend: f32) -> f32
                {
                    return select(linearBurn(base,2.0*(blend-0.5)), linearBurn(base,2.0*blend), blend <= 0.5);
                }

                fn blendLinearLightOpacity(base:vec3<f32>,  blend:vec3<f32>,  opacity:f32) -> vec3<f32>
                {
                    let blended = vec3<f32>(
                        linearLight(base.r, blend.r),
                        linearLight(base.g, blend.g),
                        linearLight(base.b, blend.b)
                    );

                    return (blended * opacity + base * (1.0 - opacity));
                }
            `,main:`
                out = vec4<f32>(blendLinearLightOpacity(back.rgb, front.rgb, front.a), blendedAlpha) * blendUniforms.uBlend;
            `}})}};ze.extension={name:`linear-light`,type:O.BlendMode};var Be=class extends P{constructor(){super({gl:{functions:`
                ${Te}

                vec3 blendLuminosity(vec3 base, vec3 blend,  float opacity)
                {
                    vec3 blendLuminosity = setLuminosity(base, getLuminosity(blend));
                    return (blendLuminosity * opacity + base * (1.0 - opacity));
                }
                `,main:`
                finalColor = vec4(blendLuminosity(back.rgb, front.rgb,front.a), blendedAlpha) * uBlend;
                `},gpu:{functions:`
                ${Ee}

                fn blendLuminosity(base:vec3<f32>,  blend:vec3<f32>,  opacity:f32) -> vec3<f32>
                {
                    let blendLuminosity: vec3<f32> = setLuminosity(base, getLuminosity(blend));
                    return (blendLuminosity * opacity + base * (1.0 - opacity));
                }
            `,main:`
                out = vec4<f32>(blendLuminosity(back.rgb, front.rgb, front.a), blendedAlpha) * blendUniforms.uBlend;
            `}})}};Be.extension={name:`luminosity`,type:O.BlendMode};var Ve=class extends P{constructor(){super({gl:{functions:`
                vec3 negation(vec3 base, vec3 blend)
                {
                    return 1.0-abs(1.0-base-blend);
                }

                vec3 blendNegation(vec3 base, vec3 blend, float opacity)
                {
                    return (negation(base, blend) * opacity + base * (1.0 - opacity));
                }
                `,main:`
                finalColor = vec4(blendNegation(back.rgb, front.rgb, front.a), blendedAlpha) * uBlend;
                `},gpu:{functions:`
                fn blendNegation(base: vec3<f32>, blend: vec3<f32>) -> vec3<f32>
                {
                    return 1.0-abs(1.0-base-blend);
                }

                fn blendNegationOpacity(base: vec3<f32>, blend: vec3<f32>, opacity: f32) -> vec3<f32>
                {
                    return (blendNegation(base, blend) * opacity + base * (1.0 - opacity));
                }
            `,main:`
                out = vec4<f32>(blendNegationOpacity(back.rgb, front.rgb, front.a), blendedAlpha) * blendUniforms.uBlend;
            `}})}};Ve.extension={name:`negation`,type:O.BlendMode};var He=class extends P{constructor(){super({gl:{functions:`
                float overlay(float base, float blend)
                {
                    return (base < 0.5) ? (2.0*base*blend) : (1.0-2.0*(1.0-base)*(1.0-blend));
                }

                vec3 blendOverlay(vec3 base, vec3 blend, float opacity)
                {
                    vec3 blended = vec3(
                        overlay(base.r, blend.r),
                        overlay(base.g, blend.g),
                        overlay(base.b, blend.b)
                    );

                    return (blended * opacity + base * (1.0 - opacity));
                }
                `,main:`
                finalColor = vec4(blendOverlay(back.rgb, front.rgb,front.a), blendedAlpha) * uBlend;
                `},gpu:{functions:`
                fn overlay(base: f32, blend: f32) -> f32
                {
                    return select((1.0-2.0*(1.0-base)*(1.0-blend)), (2.0*base*blend), base < 0.5);
                }

                fn blendOverlay(base: vec3<f32>, blend: vec3<f32>, opacity: f32) -> vec3<f32>
                {
                    let blended = vec3<f32>(
                        overlay(base.r, blend.r),
                        overlay(base.g, blend.g),
                        overlay(base.b, blend.b)
                    );

                    return (blended * opacity + base * (1.0 - opacity));
                }
                `,main:`
                out = vec4<f32>(blendOverlay(back.rgb, front.rgb, front.a), blendedAlpha) * blendUniforms.uBlend;
                `}})}};He.extension={name:`overlay`,type:O.BlendMode};var Ue=class extends P{constructor(){super({gl:{functions:`
                float pinLight(float base, float blend)
                {
                    return (blend <= 0.5) ? min(base, 2.0 * blend) : max(base, 2.0 * (blend - 0.5));
                }

                vec3 blendPinLight(vec3 base, vec3 blend, float opacity)
                {
                    vec3 blended = vec3(
                        pinLight(base.r, blend.r),
                        pinLight(base.g, blend.g),
                        pinLight(base.b, blend.b)
                    );

                    return (blended * opacity + base * (1.0 - opacity));
                }
            `,main:`
                finalColor = vec4(blendPinLight(back.rgb, front.rgb, front.a), blendedAlpha) * uBlend;
                `},gpu:{functions:`
                fn pinLight(base: f32, blend: f32) -> f32
                {
                    return select(max(base,2.0*(blend-0.5)), min(base,2.0*blend), blend <= 0.5);
                }

                fn blendPinLight(base:vec3<f32>,  blend:vec3<f32>,  opacity:f32) -> vec3<f32>
                {
                    let blended = vec3<f32>(
                        pinLight(base.r, blend.r),
                        pinLight(base.g, blend.g),
                        pinLight(base.b, blend.b)
                    );

                    return (blended * opacity + base * (1.0 - opacity));
                }
                `,main:`
                out = vec4<f32>(blendPinLight(back.rgb, front.rgb, front.a), blendedAlpha) * blendUniforms.uBlend;
                `}})}};Ue.extension={name:`pin-light`,type:O.BlendMode};var We=class extends P{constructor(){super({gl:{functions:`
                ${Te}

                vec3 blendSaturation(vec3 base, vec3 blend,  float opacity)
                {
                    vec3 blendSaturation = setLuminosity(setSaturation(base, getSaturation(blend)), getLuminosity(base));
                    return (blendSaturation * opacity + base * (1.0 - opacity));
                }
            `,main:`
                finalColor = vec4(blendSaturation(back.rgb, front.rgb, front.a), blendedAlpha) * uBlend;
            `},gpu:{functions:`
                ${Ee}

                fn blendSaturation(base:vec3<f32>,  blend:vec3<f32>,  opacity:f32) -> vec3<f32>
                {
                    let blendSaturation = setLuminosity(setSaturation(base, getSaturation(blend)), getLuminosity(base));
                    return (blendSaturation * opacity + base * (1.0 - opacity));
                }
            `,main:`
                out = vec4<f32>(blendSaturation(back.rgb, front.rgb, front.a), blendedAlpha) * blendUniforms.uBlend;
            `}})}};We.extension={name:`saturation`,type:O.BlendMode};var Ge=class extends P{constructor(){super({gl:{functions:`
                float softLight(float base, float blend)
                {
                    return (blend < 0.5) ? (2.0 * base * blend + base * base * (1.0 - 2.0 * blend)) : (sqrt(base) * (2.0 * blend - 1.0) + 2.0 * base * (1.0 - blend));
                }

                vec3 blendSoftLight(vec3 base, vec3 blend, float opacity)
                {
                    vec3 blended = vec3(
                        softLight(base.r, blend.r),
                        softLight(base.g, blend.g),
                        softLight(base.b, blend.b)
                    );

                    return (blended * opacity + base * (1.0 - opacity));
                }
                `,main:`
                finalColor = vec4(blendSoftLight(back.rgb, front.rgb, front.a), blendedAlpha) * uBlend;
                `},gpu:{functions:`
                fn softLight(base: f32, blend: f32) -> f32
                {
                    return select(2.0 * base * blend + base * base * (1.0 - 2.0 * blend), sqrt(base) * (2.0 * blend - 1.0) + 2.0 * base * (1.0 - blend), blend < 0.5);
                }

                fn blendSoftLight(base:vec3<f32>,  blend:vec3<f32>,  opacity:f32) -> vec3<f32>
                {
                    let blended: vec3<f32> = vec3<f32>(
                        softLight(base.r, blend.r),
                        softLight(base.g, blend.g),
                        softLight(base.b, blend.b)
                    );

                    return (blended * opacity + base * (1.0 - opacity));
                }
                `,main:`
                out = vec4<f32>(blendSoftLight(back.rgb, front.rgb, front.a), blendedAlpha) * blendUniforms.uBlend;
                `}})}};Ge.extension={name:`soft-light`,type:O.BlendMode};var Ke=class extends P{constructor(){super({gl:{functions:`
                float subtract(float base, float blend)
                {
                    return max(0.0, base - blend);
                }

                vec3 blendSubtract(vec3 base, vec3 blend, float opacity)
                {
                    vec3 blended = vec3(
                        subtract(base.r, blend.r),
                        subtract(base.g, blend.g),
                        subtract(base.b, blend.b)
                    );

                    return (blended * opacity + base * (1.0 - opacity));
                }
                `,main:`
                finalColor = vec4(blendSubtract(back.rgb, front.rgb, front.a), blendedAlpha) * uBlend;
                `},gpu:{functions:`
                fn subtract(base: f32, blend: f32) -> f32
                {
                    return max(0, base - blend);
                }

                fn blendSubtract(base:vec3<f32>,  blend:vec3<f32>,  opacity:f32) -> vec3<f32>
                {
                    let blended = vec3<f32>(
                        subtract(base.r, blend.r),
                        subtract(base.g, blend.g),
                        subtract(base.b, blend.b)
                    );

                    return (blended * opacity + base * (1.0 - opacity));
                }
                `,main:`
                out = vec4<f32>(blendSubtract(back.rgb, front.rgb, front.a), blendedAlpha) * blendUniforms.uBlend;
                `}})}};Ke.extension={name:`subtract`,type:O.BlendMode};var qe=class extends P{constructor(){super({gl:{functions:`
                float colorBurn(float base, float blend)
                {
                    return max((1.0-((1.0-base)/blend)),0.0);
                }

                float colorDodge(float base, float blend)
                {
                    return min(1.0, base / (1.0-blend));
                }

                float vividLight(float base, float blend)
                {
                    return (blend < 0.5) ? colorBurn(base,(2.0*blend)) : colorDodge(base,(2.0*(blend-0.5)));
                }

                vec3 blendVividLight(vec3 base, vec3 blend, float opacity)
                {
                    vec3 blended = vec3(
                        vividLight(base.r, blend.r),
                        vividLight(base.g, blend.g),
                        vividLight(base.b, blend.b)
                    );

                    return (blended * opacity + base * (1.0 - opacity));
                }
            `,main:`
                finalColor = vec4(blendVividLight(back.rgb, front.rgb,front.a), blendedAlpha) * uBlend;
            `},gpu:{functions:`
                fn colorBurn(base:f32, blend:f32) -> f32
                {
                    return max((1.0-((1.0-base)/blend)),0.0);
                }

                fn colorDodge(base: f32, blend: f32) -> f32
                {
                    return min(1.0, base / (1.0-blend));
                }

                fn vividLight(base: f32, blend: f32) -> f32
                {
                    return select(colorDodge(base,(2.0*(blend-0.5))), colorBurn(base,(2.0*blend)), blend<0.5);
                }

                fn blendVividLight(base: vec3<f32>, blend: vec3<f32>, opacity: f32) -> vec3<f32>
                {
                    let blended: vec3<f32> = vec3<f32>(
                        vividLight(base.r, blend.r),
                        vividLight(base.g, blend.g),
                        vividLight(base.b, blend.b)
                    );

                    return (blended * opacity + base * (1.0 - opacity));
                }
                `,main:`
                out = vec4<f32>(blendVividLight(back.rgb, front.rgb, front.a), blendedAlpha) * blendUniforms.uBlend;
                `}})}};qe.extension={name:`vivid-light`,type:O.BlendMode};var Je;function Ye(e){return Je===void 0&&(Je=(()=>{let t={stencil:!0,failIfMajorPerformanceCaveat:e??le.defaultOptions.failIfMajorPerformanceCaveat};try{if(!w.get().getWebGLRenderingContext())return!1;let e=w.get().createCanvas().getContext(`webgl`,t),n=!!e?.getContextAttributes()?.stencil;if(e){let t=e.getExtension(`WEBGL_lose_context`);t&&t.loseContext()}return e=null,n}catch{return!1}})()),Je}var Xe;async function Ze(e={}){return Xe===void 0&&(Xe=await(async()=>{let t=w.get().getNavigator().gpu;if(!t)return!1;try{return await(await t.requestAdapter(e)).requestDevice(),!0}catch{return!1}})()),Xe}var Qe=[`webgl`,`webgpu`,`canvas`];async function $e(e){let t=[];e.preference?Array.isArray(e.preference)?t=e.preference.slice():(t.push(e.preference),Qe.forEach(n=>{n!==e.preference&&t.push(n)})):t=Qe.slice();let n,i={};for(let a=0;a<t.length;a++){let o=t[a];if(o===`webgpu`&&await Ze()){let{WebGPURenderer:t}=await r(async()=>{let{WebGPURenderer:e}=await import(`./DQe6OBLb.js`).then(e=>e.t);return{WebGPURenderer:e}},__vite__mapDeps([0,1,2,3,4,5,6]),import.meta.url);n=t,i={...e,...e.webgpu};break}if(o===`webgl`&&Ye(e.failIfMajorPerformanceCaveat??le.defaultOptions.failIfMajorPerformanceCaveat)){let{WebGLRenderer:t}=await r(async()=>{let{WebGLRenderer:e}=await import(`./BUxvIAkH.js`).then(e=>e.t);return{WebGLRenderer:e}},__vite__mapDeps([7,1,2,3,6]),import.meta.url);n=t,i={...e,...e.webgl};break}if(o===`canvas`){let{CanvasRenderer:t}=await r(async()=>{let{CanvasRenderer:e}=await import(`./DYNgdXPO.js`).then(e=>e.t);return{CanvasRenderer:e}},__vite__mapDeps([8,1,2,9,3,4]),import.meta.url);n=t,i={...e,...e.canvasOptions};break}}if(delete i.webgpu,delete i.webgl,delete i.canvasOptions,!n)throw Error(`No available renderer for the current environment`);let a=new n;return await a.init(i),a}var et=class{static init(e){Object.defineProperty(this,"resizeTo",{configurable:!0,set(e){globalThis.removeEventListener(`resize`,this.queueResize),this._resizeTo=e,e&&(globalThis.addEventListener(`resize`,this.queueResize),this.resize())},get(){return this._resizeTo}}),this.queueResize=()=>{this._resizeTo&&(this._cancelResize(),this._resizeId=requestAnimationFrame(()=>this.resize()))},this._cancelResize=()=>{this._resizeId&&=(cancelAnimationFrame(this._resizeId),null)},this.resize=()=>{if(!this._resizeTo)return;this._cancelResize();let e,t;if(this._resizeTo===globalThis.window)e=globalThis.innerWidth,t=globalThis.innerHeight;else{let{clientWidth:n,clientHeight:r}=this._resizeTo;e=n,t=r}this.renderer.resize(e,t),this.render()},this._resizeId=null,this._resizeTo=null,this.resizeTo=e.resizeTo||null}static destroy(){globalThis.removeEventListener(`resize`,this.queueResize),this._cancelResize(),this._cancelResize=null,this.queueResize=null,this.resizeTo=null,this.resize=null}};et.extension=O.Application;var tt=class{static init(e){e=Object.assign({autoStart:!0,sharedTicker:!1},e),Object.defineProperty(this,"ticker",{configurable:!0,set(e){this._ticker&&this._ticker.remove(this.render,this),this._ticker=e,e&&e.add(this.render,this,ie.LOW)},get(){return this._ticker}}),this.stop=()=>{this._ticker.stop()},this.start=()=>{this._ticker.start()},this._ticker=null,this.ticker=e.sharedTicker?S.shared:new S,e.autoStart&&this.start()}static destroy(){if(this._ticker){let e=this._ticker;this.ticker=null,e.destroy()}}};tt.extension=O.Application,C.add(et),C.add(tt);var nt=class e{constructor(...e){this.stage=new h,e[0]!==void 0&&g(x,`Application constructor options are deprecated, please use Application.init() instead.`)}async init(t){t={...t},this.stage||=new h,this.renderer=await $e(t),e._plugins.forEach(e=>{e.init.call(this,t)})}render(){this.renderer.render({container:this.stage})}get canvas(){return this.renderer.canvas}get view(){return g(x,`Application.view is deprecated, please use Application.canvas instead.`),this.renderer.canvas}get screen(){return this.renderer.screen}get domContainerRoot(){return this.renderer.renderPipes.dom?._domElement}destroy(t=!1,n=!1){let r=e._plugins.slice(0);r.reverse(),r.forEach(e=>{e.destroy.call(this)}),this.stage.destroy(n),this.stage=null,this.renderer.destroy(t),this.renderer=null}};nt._plugins=[];var rt=nt;C.handleByList(O.Application,rt._plugins),C.add(ce);var it={5:[.153388,.221461,.250301],7:[.071303,.131514,.189879,.214607],9:[.028532,.067234,.124009,.179044,.20236],11:[.0093,.028002,.065984,.121703,.175713,.198596],13:[.002406,.009255,.027867,.065666,.121117,.174868,.197641],15:[489e-6,.002403,.009246,.02784,.065602,.120999,.174697,.197448]},at=[`in vec2 vBlurTexCoords[%size%];`,`uniform sampler2D uTexture;`,`out vec4 finalColor;`,`void main(void)`,`{`,`    %blur%`,`}`].join(`
`);function ot(e){let t=it[e],n=t.length,r=``;for(let i=0;i<e;i++){let a=i===0?`finalColor = `:`    + `,o=i<n?i:e-i-1,s=`texture(uTexture, vBlurTexCoords[%index%]) * %value%`.replace(`%index%`,i.toString()).replace(`%value%`,t[o].toString());r+=`${a}${s}
`}return at.replace(`%blur%`,`${r};`).replace(`%size%`,e.toString())}var st=`
    in vec2 aPosition;

    uniform float uStrength;

    out vec2 vBlurTexCoords[%size%];

    uniform vec4 uInputSize;
    uniform vec4 uOutputFrame;
    uniform vec4 uOutputTexture;

    vec4 filterVertexPosition( void )
{
    vec2 position = aPosition * uOutputFrame.zw + uOutputFrame.xy;

    position.x = position.x * (2.0 / uOutputTexture.x) - 1.0;
    position.y = position.y * (2.0*uOutputTexture.z / uOutputTexture.y) - uOutputTexture.z;

    return vec4(position, 0.0, 1.0);
}

    vec2 filterTextureCoord( void )
    {
        return aPosition * (uOutputFrame.zw * uInputSize.zw);
    }

    void main(void)
    {
        gl_Position = filterVertexPosition();

        float pixelStrength = uInputSize.%dimension% * uStrength;

        vec2 textureCoord = filterTextureCoord();
        %blur%
    }`;function ct(e,t){let n=Math.ceil(e/2),r=st,i=``,a;a=t?`vBlurTexCoords[%index%] =  textureCoord + vec2(%sampleIndex% * pixelStrength, 0.0);`:`vBlurTexCoords[%index%] =  textureCoord + vec2(0.0, %sampleIndex% * pixelStrength);`;for(let t=0;t<e;t++){let e=a.replace(`%index%`,t.toString());e=e.replace(`%sampleIndex%`,`${t-(n-1)}.0`),i+=e,i+=`
`}return r=r.replace(`%blur%`,i),r=r.replace(`%size%`,e.toString()),r=r.replace(`%dimension%`,t?`z`:`w`),r}function lt(e,t){let n=ct(t,e),r=ot(t);return A.from({vertex:n,fragment:r,name:`blur-${e?`horizontal`:`vertical`}-pass-filter`})}var ut=`

struct GlobalFilterUniforms {
  uInputSize:vec4<f32>,
  uInputPixel:vec4<f32>,
  uInputClamp:vec4<f32>,
  uOutputFrame:vec4<f32>,
  uGlobalFrame:vec4<f32>,
  uOutputTexture:vec4<f32>,
};

struct BlurUniforms {
  uStrength:f32,
};

@group(0) @binding(0) var<uniform> gfu: GlobalFilterUniforms;
@group(0) @binding(1) var uTexture: texture_2d<f32>;
@group(0) @binding(2) var uSampler : sampler;

@group(1) @binding(0) var<uniform> blurUniforms : BlurUniforms;


struct VSOutput {
    @builtin(position) position: vec4<f32>,
    %blur-struct%
  };

fn filterVertexPosition(aPosition:vec2<f32>) -> vec4<f32>
{
    var position = aPosition * gfu.uOutputFrame.zw + gfu.uOutputFrame.xy;

    position.x = position.x * (2.0 / gfu.uOutputTexture.x) - 1.0;
    position.y = position.y * (2.0*gfu.uOutputTexture.z / gfu.uOutputTexture.y) - gfu.uOutputTexture.z;

    return vec4(position, 0.0, 1.0);
}

fn filterTextureCoord( aPosition:vec2<f32> ) -> vec2<f32>
{
    return aPosition * (gfu.uOutputFrame.zw * gfu.uInputSize.zw);
}

fn globalTextureCoord( aPosition:vec2<f32> ) -> vec2<f32>
{
  return  (aPosition.xy / gfu.uGlobalFrame.zw) + (gfu.uGlobalFrame.xy / gfu.uGlobalFrame.zw);
}

fn getSize() -> vec2<f32>
{
  return gfu.uGlobalFrame.zw;
}


@vertex
fn mainVertex(
  @location(0) aPosition : vec2<f32>,
) -> VSOutput {

  let filteredCord = filterTextureCoord(aPosition);

  let pixelStrength = gfu.uInputSize.%dimension% * blurUniforms.uStrength;

  return VSOutput(
   filterVertexPosition(aPosition),
    %blur-vertex-out%
  );
}

@fragment
fn mainFragment(
  @builtin(position) position: vec4<f32>,
  %blur-fragment-in%
) -> @location(0) vec4<f32> {

    var   finalColor = vec4(0.0);

    %blur-sampling%

    return finalColor;
}
`;function dt(e,t){let n=it[t],r=n.length,i=[],a=[],o=[];for(let s=0;s<t;s++){i[s]=`@location(${s}) offset${s}: vec2<f32>,`,e?a[s]=`filteredCord + vec2(${s-r+1} * pixelStrength, 0.0),`:a[s]=`filteredCord + vec2(0.0, ${s-r+1} * pixelStrength),`;let c=n[s<r?s:t-s-1].toString();o[s]=`finalColor += textureSample(uTexture, uSampler, offset${s}) * ${c};`}let s=i.join(`
`),c=a.join(`
`),l=o.join(`
`),u=ut.replace(`%blur-struct%`,s).replace(`%blur-vertex-out%`,c).replace(`%blur-fragment-in%`,s).replace(`%blur-sampling%`,l).replace(`%dimension%`,e?`z`:`w`);return ee.from({vertex:{source:u,entryPoint:`mainVertex`},fragment:{source:u,entryPoint:`mainFragment`}})}var ft=class e extends D{constructor(t){t={...e.defaultOptions,...t};let n=lt(t.horizontal,t.kernelSize),r=dt(t.horizontal,t.kernelSize);super({glProgram:n,gpuProgram:r,resources:{blurUniforms:{uStrength:{value:0,type:`f32`}}},...t}),this.horizontal=t.horizontal,this.legacy=t.legacy??!1,this._quality=0,this.quality=t.quality,this.blur=t.strength,this._blurUniforms=this.resources.blurUniforms,this._uniforms=this._blurUniforms.uniforms}apply(e,t,n,r){this.legacy?this._applyLegacy(e,t,n,r):this._applyOptimized(e,t,n,r)}_applyLegacy(e,t,n,r){if(this._uniforms.uStrength=this.strength/this.passes,this.passes===1)e.applyFilter(this,t,n,r);else{let i=y.getSameSizeTexture(t),a=t,o=i;this._state.blend=!1;let s=e.renderer.type===k.WEBGPU;for(let t=0;t<this.passes-1;t++){e.applyFilter(this,a,o,t===0||s);let n=o;o=a,a=n}this._state.blend=!0,e.applyFilter(this,a,n,r),y.returnTexture(i)}}_applyOptimized(e,t,n,r){if(this._uniforms.uStrength=this._calculateInitialStrength(),this.passes===1)e.applyFilter(this,t,n,r);else{let i=y.getSameSizeTexture(t),a=t,o=i;this._state.blend=!1;let s=e.renderer,c=s.type===k.WEBGPU,l=c?s.renderPipes.uniformBatch:null;for(let t=0;t<this.passes-1;t++){l&&this.groups[1].setResource(l.getUboResource(this._blurUniforms),0),e.applyFilter(this,a,o,c);let t=o;o=a,a=t,this._uniforms.uStrength*=.5}l&&this.groups[1].setResource(l.getUboResource(this._blurUniforms),0),this._state.blend=!0,e.applyFilter(this,a,n,r),y.returnTexture(i)}}_calculateInitialStrength(){let e=1,t=.5;for(let n=1;n<this.passes;n++)e+=t*t,t*=.5;return this.strength/Math.sqrt(e)}get blur(){return this.strength}set blur(e){this.padding=1+Math.abs(e)*2,this.strength=e}get quality(){return this._quality}set quality(e){this._quality=e,this.passes=e}};ft.defaultOptions={strength:8,quality:4,kernelSize:5,legacy:!1};var pt=ft,mt=class extends D{constructor(...e){let t=e[0]??{};typeof t==`number`&&(g(x,`BlurFilter constructor params are now options object. See params: { strength, quality, resolution, kernelSize }`),t={strength:t},e[1]!==void 0&&(t.quality=e[1]),e[2]!==void 0&&(t.resolution=e[2]||`inherit`),e[3]!==void 0&&(t.kernelSize=e[3])),t={...pt.defaultOptions,...t};let{strength:n,strengthX:r,strengthY:i,quality:a,...o}=t;super({...o,compatibleRenderers:k.BOTH,resources:{}}),this._repeatEdgePixels=!1,this.blurXFilter=new pt({horizontal:!0,...t}),this.blurYFilter=new pt({horizontal:!1,...t}),this.quality=a,this.strengthX=r??n,this.strengthY=i??n,this.repeatEdgePixels=!1}apply(e,t,n,r){let i=Math.abs(this.blurXFilter.strength),a=Math.abs(this.blurYFilter.strength);if(i&&a){let i=y.getSameSizeTexture(t);this.blurXFilter.blendMode=`normal`,this.blurXFilter.apply(e,t,i,!0),this.blurYFilter.blendMode=this.blendMode,this.blurYFilter.apply(e,i,n,r),y.returnTexture(i)}else a?(this.blurYFilter.blendMode=this.blendMode,this.blurYFilter.apply(e,t,n,r)):(this.blurXFilter.blendMode=this.blendMode,this.blurXFilter.apply(e,t,n,r))}updatePadding(){this.padding=this._repeatEdgePixels?0:Math.max(Math.abs(this.blurXFilter.blur),Math.abs(this.blurYFilter.blur))*2}get strength(){if(this.strengthX!==this.strengthY)throw Error(`BlurFilter's strengthX and strengthY are different`);return this.strengthX}set strength(e){this.blurXFilter.blur=this.blurYFilter.blur=e,this.updatePadding()}get quality(){return this.blurXFilter.quality}set quality(e){this.blurXFilter.quality=this.blurYFilter.quality=e}get strengthX(){return this.blurXFilter.blur}set strengthX(e){this.blurXFilter.blur=e,this.updatePadding()}get strengthY(){return this.blurYFilter.blur}set strengthY(e){this.blurYFilter.blur=e,this.updatePadding()}get blur(){return g(`8.3.0`,`BlurFilter.blur is deprecated, please use BlurFilter.strength instead.`),this.strength}set blur(e){g(`8.3.0`,`BlurFilter.blur is deprecated, please use BlurFilter.strength instead.`),this.strength=e}get blurX(){return g(`8.3.0`,`BlurFilter.blurX is deprecated, please use BlurFilter.strengthX instead.`),this.strengthX}set blurX(e){g(`8.3.0`,`BlurFilter.blurX is deprecated, please use BlurFilter.strengthX instead.`),this.strengthX=e}get blurY(){return g(`8.3.0`,`BlurFilter.blurY is deprecated, please use BlurFilter.strengthY instead.`),this.strengthY}set blurY(e){g(`8.3.0`,`BlurFilter.blurY is deprecated, please use BlurFilter.strengthY instead.`),this.strengthY=e}get repeatEdgePixels(){return this._repeatEdgePixels}set repeatEdgePixels(e){this._repeatEdgePixels=e,this.updatePadding()}};mt.defaultOptions={strength:8,quality:4,kernelSize:5,legacy:!1};var ht=`
in vec2 vTextureCoord;
in vec4 vColor;

out vec4 finalColor;

uniform float uColorMatrix[20];
uniform float uAlpha;

uniform sampler2D uTexture;

float rand(vec2 co)
{
    return fract(sin(dot(co.xy, vec2(12.9898, 78.233))) * 43758.5453);
}

void main()
{
    vec4 color = texture(uTexture, vTextureCoord);
    float randomValue = rand(gl_FragCoord.xy * 0.2);
    float diff = (randomValue - 0.5) *  0.5;

    if (uAlpha == 0.0) {
        finalColor = color;
        return;
    }

    if (color.a > 0.0) {
        color.rgb /= color.a;
    }

    vec4 result;

    result.r = (uColorMatrix[0] * color.r);
        result.r += (uColorMatrix[1] * color.g);
        result.r += (uColorMatrix[2] * color.b);
        result.r += (uColorMatrix[3] * color.a);
        result.r += uColorMatrix[4];

    result.g = (uColorMatrix[5] * color.r);
        result.g += (uColorMatrix[6] * color.g);
        result.g += (uColorMatrix[7] * color.b);
        result.g += (uColorMatrix[8] * color.a);
        result.g += uColorMatrix[9];

    result.b = (uColorMatrix[10] * color.r);
       result.b += (uColorMatrix[11] * color.g);
       result.b += (uColorMatrix[12] * color.b);
       result.b += (uColorMatrix[13] * color.a);
       result.b += uColorMatrix[14];

    result.a = (uColorMatrix[15] * color.r);
       result.a += (uColorMatrix[16] * color.g);
       result.a += (uColorMatrix[17] * color.b);
       result.a += (uColorMatrix[18] * color.a);
       result.a += uColorMatrix[19];

    vec3 rgb = mix(color.rgb, result.rgb, uAlpha);

    // Premultiply alpha again.
    rgb *= result.a;

    finalColor = vec4(rgb, result.a);
}
`,gt=`struct GlobalFilterUniforms {
  uInputSize:vec4<f32>,
  uInputPixel:vec4<f32>,
  uInputClamp:vec4<f32>,
  uOutputFrame:vec4<f32>,
  uGlobalFrame:vec4<f32>,
  uOutputTexture:vec4<f32>,
};

struct ColorMatrixUniforms {
  uColorMatrix:array<vec4<f32>, 5>,
  uAlpha:f32,
};


@group(0) @binding(0) var<uniform> gfu: GlobalFilterUniforms;
@group(0) @binding(1) var uTexture: texture_2d<f32>;
@group(0) @binding(2) var uSampler : sampler;
@group(1) @binding(0) var<uniform> colorMatrixUniforms : ColorMatrixUniforms;


struct VSOutput {
    @builtin(position) position: vec4<f32>,
    @location(0) uv : vec2<f32>,
  };
  
fn filterVertexPosition(aPosition:vec2<f32>) -> vec4<f32>
{
    var position = aPosition * gfu.uOutputFrame.zw + gfu.uOutputFrame.xy;

    position.x = position.x * (2.0 / gfu.uOutputTexture.x) - 1.0;
    position.y = position.y * (2.0*gfu.uOutputTexture.z / gfu.uOutputTexture.y) - gfu.uOutputTexture.z;

    return vec4(position, 0.0, 1.0);
}

fn filterTextureCoord( aPosition:vec2<f32> ) -> vec2<f32>
{
  return aPosition * (gfu.uOutputFrame.zw * gfu.uInputSize.zw);
}

@vertex
fn mainVertex(
  @location(0) aPosition : vec2<f32>, 
) -> VSOutput {
  return VSOutput(
   filterVertexPosition(aPosition),
   filterTextureCoord(aPosition),
  );
}


@fragment
fn mainFragment(
  @location(0) uv: vec2<f32>,
) -> @location(0) vec4<f32> {


  var c = textureSample(uTexture, uSampler, uv);
  
  if (colorMatrixUniforms.uAlpha == 0.0) {
    return c;
  }

 
    // Un-premultiply alpha before applying the color matrix. See issue #3539.
    if (c.a > 0.0) {
      c.r /= c.a;
      c.g /= c.a;
      c.b /= c.a;
    }

    var cm = colorMatrixUniforms.uColorMatrix;


    var result = vec4<f32>(0.);

    result.r = (cm[0][0] * c.r);
    result.r += (cm[0][1] * c.g);
    result.r += (cm[0][2] * c.b);
    result.r += (cm[0][3] * c.a);
    result.r += cm[1][0];

    result.g = (cm[1][1] * c.r);
    result.g += (cm[1][2] * c.g);
    result.g += (cm[1][3] * c.b);
    result.g += (cm[2][0] * c.a);
    result.g += cm[2][1];

    result.b = (cm[2][2] * c.r);
    result.b += (cm[2][3] * c.g);
    result.b += (cm[3][0] * c.b);
    result.b += (cm[3][1] * c.a);
    result.b += cm[3][2];

    result.a = (cm[3][3] * c.r);
    result.a += (cm[4][0] * c.g);
    result.a += (cm[4][1] * c.b);
    result.a += (cm[4][2] * c.a);
    result.a += cm[4][3];

    var rgb = mix(c.rgb, result.rgb, colorMatrixUniforms.uAlpha);

    rgb.r *= result.a;
    rgb.g *= result.a;
    rgb.b *= result.a;

    return vec4(rgb, result.a);
}`,F=class extends D{constructor(e={}){let t=new T({uColorMatrix:{value:[1,0,0,0,0,0,1,0,0,0,0,0,1,0,0,0,0,0,1,0],type:`f32`,size:20},uAlpha:{value:1,type:`f32`}}),n=ee.from({vertex:{source:gt,entryPoint:`mainVertex`},fragment:{source:gt,entryPoint:`mainFragment`}}),r=A.from({vertex:_e,fragment:ht,name:`color-matrix-filter`});super({...e,gpuProgram:n,glProgram:r,resources:{colorMatrixUniforms:t}}),this.alpha=1}_loadMatrix(e,t=!1){if(t){let t=[...e];this._multiply(t,this.matrix,e),this.resources.colorMatrixUniforms.uniforms.uColorMatrix=t}else this.resources.colorMatrixUniforms.uniforms.uColorMatrix=e;this.resources.colorMatrixUniforms.update()}_multiply(e,t,n){return e[0]=t[0]*n[0]+t[1]*n[5]+t[2]*n[10]+t[3]*n[15],e[1]=t[0]*n[1]+t[1]*n[6]+t[2]*n[11]+t[3]*n[16],e[2]=t[0]*n[2]+t[1]*n[7]+t[2]*n[12]+t[3]*n[17],e[3]=t[0]*n[3]+t[1]*n[8]+t[2]*n[13]+t[3]*n[18],e[4]=t[0]*n[4]+t[1]*n[9]+t[2]*n[14]+t[3]*n[19]+t[4],e[5]=t[5]*n[0]+t[6]*n[5]+t[7]*n[10]+t[8]*n[15],e[6]=t[5]*n[1]+t[6]*n[6]+t[7]*n[11]+t[8]*n[16],e[7]=t[5]*n[2]+t[6]*n[7]+t[7]*n[12]+t[8]*n[17],e[8]=t[5]*n[3]+t[6]*n[8]+t[7]*n[13]+t[8]*n[18],e[9]=t[5]*n[4]+t[6]*n[9]+t[7]*n[14]+t[8]*n[19]+t[9],e[10]=t[10]*n[0]+t[11]*n[5]+t[12]*n[10]+t[13]*n[15],e[11]=t[10]*n[1]+t[11]*n[6]+t[12]*n[11]+t[13]*n[16],e[12]=t[10]*n[2]+t[11]*n[7]+t[12]*n[12]+t[13]*n[17],e[13]=t[10]*n[3]+t[11]*n[8]+t[12]*n[13]+t[13]*n[18],e[14]=t[10]*n[4]+t[11]*n[9]+t[12]*n[14]+t[13]*n[19]+t[14],e[15]=t[15]*n[0]+t[16]*n[5]+t[17]*n[10]+t[18]*n[15],e[16]=t[15]*n[1]+t[16]*n[6]+t[17]*n[11]+t[18]*n[16],e[17]=t[15]*n[2]+t[16]*n[7]+t[17]*n[12]+t[18]*n[17],e[18]=t[15]*n[3]+t[16]*n[8]+t[17]*n[13]+t[18]*n[18],e[19]=t[15]*n[4]+t[16]*n[9]+t[17]*n[14]+t[18]*n[19]+t[19],e}brightness(e,t){let n=[e,0,0,0,0,0,e,0,0,0,0,0,e,0,0,0,0,0,1,0];this._loadMatrix(n,t)}tint(e,t){let[n,r,i]=ae.shared.setValue(e).toArray(),a=[n,0,0,0,0,0,r,0,0,0,0,0,i,0,0,0,0,0,1,0];this._loadMatrix(a,t)}greyscale(e,t){let n=[e,e,e,0,0,e,e,e,0,0,e,e,e,0,0,0,0,0,1,0];this._loadMatrix(n,t)}grayscale(e,t){this.greyscale(e,t)}blackAndWhite(e){this._loadMatrix([.3,.6,.1,0,0,.3,.6,.1,0,0,.3,.6,.1,0,0,0,0,0,1,0],e)}hue(e,t){e=(e||0)/180*Math.PI;let n=Math.cos(e),r=Math.sin(e),i=Math.sqrt,a=1/3,o=i(a),s=[n+(1-n)*a,a*(1-n)-o*r,a*(1-n)+o*r,0,0,a*(1-n)+o*r,n+a*(1-n),a*(1-n)-o*r,0,0,a*(1-n)-o*r,a*(1-n)+o*r,n+a*(1-n),0,0,0,0,0,1,0];this._loadMatrix(s,t)}contrast(e,t){let n=(e||0)+1,r=-.5*(n-1),i=[n,0,0,0,r,0,n,0,0,r,0,0,n,0,r,0,0,0,1,0];this._loadMatrix(i,t)}saturate(e=0,t){let n=e*2/3+1,r=(n-1)*-.5,i=[n,r,r,0,0,r,n,r,0,0,r,r,n,0,0,0,0,0,1,0];this._loadMatrix(i,t)}desaturate(){this.saturate(-1)}negative(e){this._loadMatrix([-1,0,0,1,0,0,-1,0,1,0,0,0,-1,1,0,0,0,0,1,0],e)}sepia(e){this._loadMatrix([.393,.7689999,.18899999,0,0,.349,.6859999,.16799999,0,0,.272,.5339999,.13099999,0,0,0,0,0,1,0],e)}technicolor(e){this._loadMatrix([1.9125277891456083,-.8545344976951645,-.09155508482755585,0,.046249425232852304,-.3087833385928097,1.7658908555458428,-.10601743074722245,0,-.2758903984886823,-.231103377548616,-.7501899197440212,1.847597816108189,0,.12137623870388682,0,0,0,1,0],e)}polaroid(e){this._loadMatrix([1.438,-.062,-.062,0,0,-.122,1.378,-.122,0,0,-.016,-.016,1.483,0,0,0,0,0,1,0],e)}toBGR(e){this._loadMatrix([0,0,1,0,0,0,1,0,0,0,1,0,0,0,0,0,0,0,1,0],e)}kodachrome(e){this._loadMatrix([1.1285582396593525,-.3967382283601348,-.03992559172921793,0,.24991995145868634,-.16404339962244616,1.0835251566291304,-.05498805115633132,0,.09698983488904393,-.16786010706155763,-.5603416277695248,1.6014850761964943,0,.13972481597886063,0,0,0,1,0],e)}browni(e){this._loadMatrix([.5997023498159715,.34553243048391263,-.2708298674538042,0,.1860075629647401,-.037703249837783157,.8609577587992641,.15059552388459913,0,-.14497417640467167,.24113635128153335,-.07441037908422492,.44972182064877153,0,-.029655197167024642,0,0,0,1,0],e)}vintage(e){this._loadMatrix([.6279345635605994,.3202183420819367,-.03965408211312453,0,.037848179746251466,.02578397704808868,.6441188644374771,.03259127616149294,0,.029265996770472907,.0466055556782719,-.0851232987247891,.5241648018700465,0,.020232119953863904,0,0,0,1,0],e)}colorTone(e,t,n,r,i){e||=.2,t||=.15,n||=16770432,r||=3375104;let a=ae.shared,[o,s,c]=a.setValue(n).toArray(),[l,u,d]=a.setValue(r).toArray(),f=[.3,.59,.11,0,0,o,s,c,e,0,l,u,d,t,0,o-l,s-u,c-d,0,0];this._loadMatrix(f,i)}night(e,t){e||=.1;let n=[e*-2,-e,0,0,0,-e,0,e,0,0,0,e,e*2,0,0,0,0,0,1,0];this._loadMatrix(n,t)}predator(e,t){let n=[11.224130630493164*e,-4.794486999511719*e,-2.8746118545532227*e,0*e,.40342438220977783*e,-3.6330697536468506*e,9.193157196044922*e,-2.951810836791992*e,0*e,-1.316135048866272*e,-3.2184197902679443*e,-4.2375030517578125*e,7.476448059082031*e,0*e,.8044459223747253*e,0,0,0,1,0];this._loadMatrix(n,t)}lsd(e){this._loadMatrix([2,-.4,.5,0,0,-.5,2,-.4,0,0,-.4,-.5,3,0,0,0,0,0,1,0],e)}reset(){this._loadMatrix([1,0,0,0,0,0,1,0,0,0,0,0,1,0,0,0,0,0,1,0],!1)}get matrix(){return this.resources.colorMatrixUniforms.uniforms.uColorMatrix}set matrix(e){this.resources.colorMatrixUniforms.uniforms.uColorMatrix=e}get alpha(){return this.resources.colorMatrixUniforms.uniforms.uAlpha}set alpha(e){this.resources.colorMatrixUniforms.uniforms.uAlpha=e}},_t=class{constructor({matrix:e,observer:t}={}){this.dirty=!0,this._matrix=e??new E,this.observer=t,this.position=new j(this,0,0),this.scale=new j(this,1,1),this.pivot=new j(this,0,0),this.skew=new j(this,0,0),this._rotation=0,this._cx=1,this._sx=0,this._cy=0,this._sy=1}get matrix(){let e=this._matrix;return this.dirty?(e.a=this._cx*this.scale.x,e.b=this._sx*this.scale.x,e.c=this._cy*this.scale.y,e.d=this._sy*this.scale.y,e.tx=this.position.x-(this.pivot.x*e.a+this.pivot.y*e.c),e.ty=this.position.y-(this.pivot.x*e.b+this.pivot.y*e.d),this.dirty=!1,e):e}_onUpdate(e){this.dirty=!0,e===this.skew&&this.updateSkew(),this.observer?._onUpdate(this)}updateSkew(){this._cx=Math.cos(this._rotation+this.skew.y),this._sx=Math.sin(this._rotation+this.skew.y),this._cy=-Math.sin(this._rotation-this.skew.x),this._sy=Math.cos(this._rotation-this.skew.x),this.dirty=!0}toString(){return`[pixi.js/math:Transform position=(${this.position.x}, ${this.position.y}) rotation=${this.rotation} scale=(${this.scale.x}, ${this.scale.y}) skew=(${this.skew.x}, ${this.skew.y}) ]`}setFromMatrix(e){e.decompose(this),this.dirty=!0}get rotation(){return this._rotation}set rotation(e){this._rotation!==e&&(this._rotation=e,this._onUpdate(this.skew))}},I=new E,L=new E,R=[new re,new re,new re,new re],vt=class{constructor(e){this._renderer=e}validateRenderable(e){return!1}addRenderable(e,t){this._renderer.renderPipes.batch.break(t),t.add(e)}updateRenderable(e){}execute(e){let t=this._renderer,n=t.canvasContext,r=n.activeContext;r.save(),n.setBlendMode(e.groupBlendMode);let i=t.globalUniforms.globalUniformData?.worldColor??4294967295,a=e.groupColorAlpha,o=(i>>>24&255)/255,s=(a>>>24&255)/255,c=t.filter?.alphaMultiplier??1,l=o*s*c;if(l<=0){r.restore();return}r.globalAlpha=l;let u=i&16777215,d=a&16777215,f=_(m(d,u)),p=e.texture,h=se.getTintedPattern(p,f),g=e.width,v=e.height,y=e.groupTransform,b=p.source._resolution??p.source.resolution??1;L.copyFrom(e._tileTransform.matrix),e.applyAnchorToTexture||L.translate(-e.anchor.x*g,-e.anchor.y*v);let x=L.tx,S=L.ty;L.scale(1/b,1/b),L.tx=x,L.ty=S,I.identity(),I.prepend(L),I.prepend(y);let C=t._roundPixels|e._roundPixels;n.setContextTransform(I,C===1),r.fillStyle=h;let w=e.anchor.x*-g,T=e.anchor.y*-v;R[0].set(w,T),R[1].set(w+g,T),R[2].set(w+g,T+v),R[3].set(w,T+v);for(let e=0;e<4;e++)L.applyInverse(R[e],R[e]);r.beginPath(),r.moveTo(R[0].x,R[0].y);for(let e=1;e<4;e++)r.lineTo(R[e].x,R[e].y);r.closePath(),r.fill(),r.restore()}destroy(){this._renderer=null}};vt.extension={type:[O.CanvasPipes],name:`tilingSprite`};var yt={name:`tiling-bit`,vertex:{header:`
            struct TilingUniforms {
                uMapCoord:mat3x3<f32>,
                uClampFrame:vec4<f32>,
                uClampOffset:vec2<f32>,
                uTextureTransform:mat3x3<f32>,
                uSizeAnchor:vec4<f32>
            };

            @group(2) @binding(0) var<uniform> tilingUniforms: TilingUniforms;
            @group(2) @binding(1) var uTexture: texture_2d<f32>;
            @group(2) @binding(2) var uSampler: sampler;
        `,main:`
            uv = (tilingUniforms.uTextureTransform * vec3(uv, 1.0)).xy;

            position = (position - tilingUniforms.uSizeAnchor.zw) * tilingUniforms.uSizeAnchor.xy;
        `},fragment:{header:`
            struct TilingUniforms {
                uMapCoord:mat3x3<f32>,
                uClampFrame:vec4<f32>,
                uClampOffset:vec2<f32>,
                uTextureTransform:mat3x3<f32>,
                uSizeAnchor:vec4<f32>
            };

            @group(2) @binding(0) var<uniform> tilingUniforms: TilingUniforms;
            @group(2) @binding(1) var uTexture: texture_2d<f32>;
            @group(2) @binding(2) var uSampler: sampler;
        `,main:`

            var coord = vUV + ceil(tilingUniforms.uClampOffset - vUV);
            coord = (tilingUniforms.uMapCoord * vec3(coord, 1.0)).xy;
            var unclamped = coord;
            coord = clamp(coord, tilingUniforms.uClampFrame.xy, tilingUniforms.uClampFrame.zw);

            var bias = 0.;

            if(unclamped.x == coord.x && unclamped.y == coord.y)
            {
                bias = -32.;
            }

            outColor = textureSampleBias(uTexture, uSampler, coord, bias);
        `}},bt={name:`tiling-bit`,vertex:{header:`
            uniform mat3 uTextureTransform;
            uniform vec4 uSizeAnchor;

        `,main:`
            uv = (uTextureTransform * vec3(aUV, 1.0)).xy;

            position = (position - uSizeAnchor.zw) * uSizeAnchor.xy;
        `},fragment:{header:`
            uniform sampler2D uTexture;
            uniform mat3 uMapCoord;
            uniform vec4 uClampFrame;
            uniform vec2 uClampOffset;
        `,main:`

        vec2 coord = vUV + ceil(uClampOffset - vUV);
        coord = (uMapCoord * vec3(coord, 1.0)).xy;
        vec2 unclamped = coord;
        coord = clamp(coord, uClampFrame.xy, uClampFrame.zw);

        outColor = texture(uTexture, coord, unclamped == coord ? 0.0 : -32.0);// lod-bias very negative to force lod 0

        `}},xt,St,Ct=class extends ne{constructor(){xt??=ue({name:`tiling-sprite-shader`,bits:[ye,yt,me]}),St??=ge({name:`tiling-sprite-shader`,bits:[be,bt,pe]});let e=new T({uMapCoord:{value:new E,type:`mat3x3<f32>`},uClampFrame:{value:new Float32Array([0,0,1,1]),type:`vec4<f32>`},uClampOffset:{value:new Float32Array([0,0]),type:`vec2<f32>`},uTextureTransform:{value:new E,type:`mat3x3<f32>`},uSizeAnchor:{value:new Float32Array([100,100,.5,.5]),type:`vec4<f32>`}});super({glProgram:St,gpuProgram:xt,resources:{localUniforms:new T({uTransformMatrix:{value:new E,type:`mat3x3<f32>`},uColor:{value:new Float32Array([1,1,1,1]),type:`vec4<f32>`},uRound:{value:0,type:`f32`}}),tilingUniforms:e,uTexture:b.EMPTY.source,uSampler:b.EMPTY.source.style}})}updateUniforms(e,t,n,r,i,a){let o=this.resources.tilingUniforms,s=a.width,c=a.height,l=a.textureMatrix,u=o.uniforms.uTextureTransform;u.set(n.a*s/e,n.b*s/t,n.c*c/e,n.d*c/t,n.tx/e,n.ty/t),u.invert(),o.uniforms.uMapCoord=l.mapCoord,o.uniforms.uClampFrame=l.uClampFrame,o.uniforms.uClampOffset=l.uClampOffset,o.uniforms.uTextureTransform=u,o.uniforms.uSizeAnchor[0]=e,o.uniforms.uSizeAnchor[1]=t,o.uniforms.uSizeAnchor[2]=r,o.uniforms.uSizeAnchor[3]=i,a&&(this.resources.uTexture=a.source,this.resources.uSampler=a.source.style)}},wt=class extends a{constructor(){super({positions:new Float32Array([0,0,1,0,1,1,0,1]),uvs:new Float32Array([0,0,1,0,1,1,0,1]),indices:new Uint32Array([0,1,2,0,2,3])})}};function Tt(e,t){let n=e.anchor.x,r=e.anchor.y;t[0]=-n*e.width,t[1]=-r*e.height,t[2]=(1-n)*e.width,t[3]=-r*e.height,t[4]=(1-n)*e.width,t[5]=(1-r)*e.height,t[6]=-n*e.width,t[7]=(1-r)*e.height}function Et(e,t,n,r){let i=0,a=e.length/(t||2),o=r.a,s=r.b,c=r.c,l=r.d,u=r.tx,d=r.ty;for(n*=t;i<a;){let r=e[n],a=e[n+1];e[n]=o*r+c*a+u,e[n+1]=s*r+l*a+d,n+=t,i++}}function Dt(e,t){let n=e.texture,r=n.frame.width,i=n.frame.height,a=0,o=0;e.applyAnchorToTexture&&(a=e.anchor.x,o=e.anchor.y),t[0]=t[6]=-a,t[2]=t[4]=1-a,t[1]=t[3]=-o,t[5]=t[7]=1-o;let s=e._tileTransform.matrix,c=E.shared;c.set(s.a*r/e.width,s.b*r/e.height,s.c*i/e.width,s.d*i/e.height,s.tx/e.width,s.ty/e.height),c.invert(),Et(t,2,0,c)}var z=new wt,Ot=class{constructor(){this.canBatch=!0,this.geometry=new a({indices:z.indices.slice(),positions:z.positions.slice(),uvs:z.uvs.slice()})}destroy(){this.geometry.destroy(),this.shader?.destroy()}},kt=class{constructor(e){this._state=te.default2d,this._renderer=e,this._managedTilingSprites=new fe({renderer:e,type:`renderable`,name:`tilingSprite`})}validateRenderable(e){let t=this._getTilingSpriteData(e),n=t.canBatch;this._updateCanBatch(e);let r=t.canBatch;if(r&&r===n){let{batchableMesh:n}=t;return!n._batcher.checkAndUpdateTexture(n,e.texture)}return n!==r}addRenderable(e,t){let n=this._renderer.renderPipes.batch;this._updateCanBatch(e);let r=this._getTilingSpriteData(e),{geometry:i,canBatch:a}=r;if(a){r.batchableMesh||=new s;let a=r.batchableMesh;e.didViewUpdate&&(this._updateBatchableMesh(e),a.geometry=i,a.renderable=e,a.transform=e.groupTransform,a.setTexture(e._texture)),a.roundPixels=this._renderer._roundPixels|e._roundPixels,n.addToBatch(a,t)}else n.break(t),r.shader||=new Ct,this.updateRenderable(e),t.add(e)}execute(e){let t=this._renderer,{shader:n}=this._getTilingSpriteData(e);n.groups[0]=t.globalUniforms.bindGroup;let r=n.resources.localUniforms.uniforms;r.uTransformMatrix=e.groupTransform,r.uRound=t._roundPixels|e._roundPixels,de(e.groupColorAlpha,r.uColor,0),this._state.blendMode=he(e.groupBlendMode,e.texture._source),t.encoder.draw({geometry:z,shader:n,state:this._state})}updateRenderable(e){let t=this._getTilingSpriteData(e),{canBatch:n}=t;if(n){let{batchableMesh:n}=t;e.didViewUpdate&&this._updateBatchableMesh(e),n._batcher.updateElement(n)}else if(e.didViewUpdate){let{shader:n}=t;n.updateUniforms(e.width,e.height,e._tileTransform.matrix,e.anchor.x,e.anchor.y,e.texture)}}_getTilingSpriteData(e){return e._gpuData[this._renderer.uid]||this._initTilingSpriteData(e)}_initTilingSpriteData(e){let t=new Ot;return t.renderable=e,e._gpuData[this._renderer.uid]=t,this._managedTilingSprites.add(e),t}_updateBatchableMesh(e){let{geometry:t}=this._getTilingSpriteData(e),n=e.texture.source.style;n.addressMode!==`repeat`&&(n.addressMode=`repeat`,n.update()),Dt(e,t.uvs),Tt(e,t.positions)}destroy(){this._managedTilingSprites.destroy(),this._renderer=null}_updateCanBatch(e){let t=this._getTilingSpriteData(e),n=e.texture,r=!0;return this._renderer.type===k.WEBGL&&(r=this._renderer.context.supports.nonPowOf2wrapping),t.canBatch=n.textureMatrix.isSimple&&(r||n.source.isPowerOfTwo),t.canBatch}};kt.extension={type:[O.WebGLPipes,O.WebGPUPipes],name:`tilingSprite`},C.add(vt),C.add(kt);var At=class e extends v{constructor(...t){let n=t[0]||{};n instanceof b&&(n={texture:n}),t.length>1&&(g(x,`use new TilingSprite({ texture, width:100, height:100 }) instead`),n.width=t[1],n.height=t[2]),n={...e.defaultOptions,...n};let{texture:r,anchor:i,tilePosition:a,tileScale:o,tileRotation:s,width:c,height:l,applyAnchorToTexture:u,roundPixels:d,...f}=n??{};super({label:`TilingSprite`,...f}),this.renderPipeId=`tilingSprite`,this.batched=!0,this.allowChildren=!1,this._anchor=new j({_onUpdate:()=>{this.onViewUpdate()}}),this.applyAnchorToTexture=u,this.texture=r,this._width=c??r.width,this._height=l??r.height,this._tileTransform=new _t({observer:{_onUpdate:()=>this.onViewUpdate()}}),i&&(this.anchor=i),this.tilePosition=a,this.tileScale=o,this.tileRotation=s,this.roundPixels=d??!1}static from(t,n={}){return typeof t==`string`?new e({texture:oe.get(t),...n}):new e({texture:t,...n})}get uvRespectAnchor(){return g(x,`uvRespectAnchor is deprecated, please use applyAnchorToTexture instead`),this.applyAnchorToTexture}set uvRespectAnchor(e){g(x,`uvRespectAnchor is deprecated, please use applyAnchorToTexture instead`),this.applyAnchorToTexture=e}get clampMargin(){return this._texture.textureMatrix.clampMargin}set clampMargin(e){this._texture.textureMatrix.clampMargin=e}get anchor(){return this._anchor}set anchor(e){typeof e==`number`?this._anchor.set(e):this._anchor.copyFrom(e)}get tilePosition(){return this._tileTransform.position}set tilePosition(e){this._tileTransform.position.copyFrom(e)}get tileScale(){return this._tileTransform.scale}set tileScale(e){typeof e==`number`?this._tileTransform.scale.set(e):this._tileTransform.scale.copyFrom(e)}set tileRotation(e){this._tileTransform.rotation=e}get tileRotation(){return this._tileTransform.rotation}get tileTransform(){return this._tileTransform}set texture(e){e||=b.EMPTY;let t=this._texture;t!==e&&(t&&t.dynamic&&t.off(`update`,this.onViewUpdate,this),e.dynamic&&e.on(`update`,this.onViewUpdate,this),this._texture=e,this.onViewUpdate())}get texture(){return this._texture}set width(e){this._width=e,this.onViewUpdate()}get width(){return this._width}set height(e){this._height=e,this.onViewUpdate()}get height(){return this._height}setSize(e,t){typeof e==`object`&&(t=e.height??e.width,e=e.width),this._width=e,this._height=t??e,this.onViewUpdate()}getSize(e){return e||={},e.width=this._width,e.height=this._height,e}updateBounds(){let e=this._bounds,t=this._anchor,n=this._width,r=this._height;e.minX=-t._x*n,e.maxX=e.minX+n,e.minY=-t._y*r,e.maxY=e.minY+r}containsPoint(e){let t=this._width,n=this._height,r=-t*this._anchor._x,i=0;return e.x>=r&&e.x<=r+t&&(i=-n*this._anchor._y,e.y>=i&&e.y<=i+n)}destroy(e=!1){if(super.destroy(e),this._anchor=null,this._tileTransform=null,this._bounds=null,typeof e==`boolean`?e:e?.texture){let t=typeof e==`boolean`?e:e?.textureSource;this._texture.destroy(t)}this._texture=null}};At.defaultOptions={texture:b.EMPTY,anchor:{x:0,y:0},tilePosition:{x:0,y:0},tileScale:{x:1,y:1},tileRotation:0,applyAnchorToTexture:!1};var jt=At,Mt=class e extends a{constructor(...e){super({});let t=e[0]??{};typeof t==`number`&&(g(x,`PlaneGeometry constructor changed please use { width, height, verticesX, verticesY } instead`),t={width:t,height:e[1],verticesX:e[2],verticesY:e[3]}),this.build(t)}build(t){t={...e.defaultOptions,...t},this.verticesX=this.verticesX??t.verticesX,this.verticesY=this.verticesY??t.verticesY,this.width=this.width??t.width,this.height=this.height??t.height;let n=this.verticesX*this.verticesY,r=[],i=[],a=[],o=this.verticesX-1,s=this.verticesY-1,c=this.width/o,l=this.height/s;for(let e=0;e<n;e++){let t=e%this.verticesX,n=e/this.verticesX|0;r.push(t*c,n*l),i.push(t/o,n/s)}let u=o*s;for(let e=0;e<u;e++){let t=e%o,n=e/o|0,r=n*this.verticesX+t,i=n*this.verticesX+t+1,s=(n+1)*this.verticesX+t,c=(n+1)*this.verticesX+t+1;a.push(r,i,s,i,c,s)}this.buffers[0].data=new Float32Array(r),this.buffers[1].data=new Float32Array(i),this.indexBuffer.data=new Uint32Array(a),this.buffers[0].update(),this.buffers[1].update(),this.indexBuffer.update()}};Mt.defaultOptions={width:100,height:100,verticesX:10,verticesY:10};var Nt=Mt;function Pt(e,t,n,r){let i=n.buffers[0],a=i.data,{verticesX:o,verticesY:s}=n,c=e/(o-1),l=t/(s-1),u=0,d=r[0],f=r[1],p=r[2],m=r[3],h=r[4],g=r[5],_=r[6],v=r[7],y=r[8];for(let e=0;e<a.length;e+=2){let t=u%o*c,n=(u/o|0)*l,r=d*t+f*n+p,i=m*t+h*n+g,s=_*t+v*n+y;a[e]=r/s,a[e+1]=i/s,u++}i.update()}function Ft(e,t){let n=t[0],r=t[1],i=t[2],a=t[3],o=t[4],s=t[5],c=t[6],l=t[7],u=t[8];return e[0]=o*u-s*l,e[1]=i*l-r*u,e[2]=r*s-i*o,e[3]=s*c-a*u,e[4]=n*u-i*c,e[5]=i*a-n*s,e[6]=a*l-o*c,e[7]=r*c-n*l,e[8]=n*o-r*a,e}function It(e,t,n){let r=t[0],i=t[1],a=t[2],o=t[3],s=t[4],c=t[5],l=t[6],u=t[7],d=t[8],f=n[0],p=n[1],m=n[2],h=n[3],g=n[4],_=n[5],v=n[6],y=n[7],b=n[8];return e[0]=f*r+p*o+m*l,e[1]=f*i+p*s+m*u,e[2]=f*a+p*c+m*d,e[3]=h*r+g*o+_*l,e[4]=h*i+g*s+_*u,e[5]=h*a+g*c+_*d,e[6]=v*r+y*o+b*l,e[7]=v*i+y*s+b*u,e[8]=v*a+y*c+b*d,e}function Lt(e,t,n){let r=n[0],i=n[1],a=n[2];return e[0]=t[0]*r+t[1]*i+t[2]*a,e[1]=t[3]*r+t[4]*i+t[5]*a,e[2]=t[6]*r+t[7]*i+t[8]*a,e}var Rt=[0,0,0,0,0,0,0,0,0],zt=[0,0,0],B=[0,0,0];function Bt(e,t,n,r,i,a,o,s,c){let l=Rt;l[0]=t,l[1]=r,l[2]=a,l[3]=n,l[4]=i,l[5]=o,l[6]=1,l[7]=1,l[8]=1;let u=Ft(e,l);B[0]=s,B[1]=c,B[2]=1;let d=Lt(zt,u,B),f=e;return e[0]=d[0],e[1]=0,e[2]=0,e[3]=0,e[4]=d[1],e[5]=0,e[6]=0,e[7]=0,e[8]=d[2],It(e,f,l)}var Vt=[0,0,0,0,0,0,0,0,0],Ht=[0,0,0,0,0,0,0,0,0];function Ut(e,t,n,r,i,a,o,s,c,l,u,d,f,p,m,h,g){let _=Bt(Vt,t,n,a,o,l,u,p,m),v=Bt(Ht,r,i,s,c,d,f,h,g);return It(e,Ft(_,_),v)}var Wt=class extends Nt{constructor(e){super(e),this._projectionMatrix=[0,0,0,0,0,0,0,0,0];let{width:t,height:n}=e;this.corners=[0,0,t,0,t,n,0,n]}setCorners(e,t,n,r,i,a,o,s){let c=this.corners;c[0]=e,c[1]=t,c[2]=n,c[3]=r,c[4]=i,c[5]=a,c[6]=o,c[7]=s,this.updateProjection()}updateProjection(){let{width:e,height:t}=this,n=this.corners,r=Ut(this._projectionMatrix,0,0,n[0],n[1],e,0,n[2],n[3],e,t,n[4],n[5],0,t,n[6],n[7]);Pt(e,t,this,r)}},Gt=new Map;function Kt(e=8,t=`bright`){let n=Gt.get(t);if(n)return n;let r=e*2,i=document.createElement(`canvas`);i.width=r,i.height=r;let a=i.getContext(`2d`),o=t===`dark`?`#241f21`:`#ffffff`,s=t===`dark`?`#000000`:`#d0d0d0`;a.fillStyle=o,a.fillRect(0,0,r,r),a.fillStyle=s,a.fillRect(0,0,e,e),a.fillRect(e,e,e,e);let c=b.from(i);return Gt.set(t,c),c}C.add(De,Oe,ke,Ae,je,Me,Ne,Pe,Fe,Ie,Le,ze,Re,Be,Ve,He,Ue,We,Ge,Ke,qe);var qt={overlay:0,darken:1,lighten:2,"color-dodge":3,"color-burn":4,"hard-light":5,"soft-light":6,difference:7,exclusion:8};function Jt(e){let t=qt[e];return typeof t==`number`?t:null}var Yt=`
	in vec2 vTextureCoord;
	out vec4 finalColor;

	uniform sampler2D uTexture;
	uniform sampler2D uBackdrop;
	uniform float uMode;

	float overlay(float base, float blend)
	{
		return (base < 0.5) ? (2.0 * base * blend) : (1.0 - 2.0 * (1.0 - base) * (1.0 - blend));
	}
	vec3 blendOverlay(vec3 base, vec3 blend, float opacity)
	{
		vec3 blended = vec3(
			overlay(base.r, blend.r),
			overlay(base.g, blend.g),
			overlay(base.b, blend.b)
		);
		return (blended * opacity + base * (1.0 - opacity));
	}

	vec3 blendDarken(vec3 base, vec3 blend, float opacity)
	{
		return (min(base, blend) * opacity + base * (1.0 - opacity));
	}

	vec3 blendLighten(vec3 base, vec3 blend, float opacity)
	{
		return (max(base, blend) * opacity + base * (1.0 - opacity));
	}

	float colorDodge(float base, float blend)
	{
		return base / (1.0 - blend);
	}
	vec3 blendColorDodge(vec3 base, vec3 blend, float opacity)
	{
		vec3 blended = vec3(
			colorDodge(base.r, blend.r),
			colorDodge(base.g, blend.g),
			colorDodge(base.b, blend.b)
		);
		return (blended * opacity + base * (1.0 - opacity));
	}

	float colorBurn(float base, float blend)
	{
		return max((1.0 - ((1.0 - base) / blend)), 0.0);
	}
	vec3 blendColorBurn(vec3 base, vec3 blend, float opacity)
	{
		vec3 blended = vec3(
			colorBurn(base.r, blend.r),
			colorBurn(base.g, blend.g),
			colorBurn(base.b, blend.b)
		);
		return (blended * opacity + base * (1.0 - opacity));
	}

	float hardLight(float base, float blend)
	{
		return (blend < 0.5) ? 2.0 * base * blend : 1.0 - 2.0 * (1.0 - base) * (1.0 - blend);
	}
	vec3 blendHardLight(vec3 base, vec3 blend, float opacity)
	{
		vec3 blended = vec3(
			hardLight(base.r, blend.r),
			hardLight(base.g, blend.g),
			hardLight(base.b, blend.b)
		);
		return (blended * opacity + base * (1.0 - opacity));
	}

	float softLight(float base, float blend)
	{
		return (blend < 0.5) ? (2.0 * base * blend + base * base * (1.0 - 2.0 * blend)) : (sqrt(base) * (2.0 * blend - 1.0) + 2.0 * base * (1.0 - blend));
	}
	vec3 blendSoftLight(vec3 base, vec3 blend, float opacity)
	{
		vec3 blended = vec3(
			softLight(base.r, blend.r),
			softLight(base.g, blend.g),
			softLight(base.b, blend.b)
		);
		return (blended * opacity + base * (1.0 - opacity));
	}

	vec3 blendDifference(vec3 base, vec3 blend, float opacity)
	{
		return (abs(blend - base) * opacity + base * (1.0 - opacity));
	}

	vec3 exclusion(vec3 base, vec3 blend)
	{
		return base + blend - 2.0 * base * blend;
	}
	vec3 blendExclusion(vec3 base, vec3 blend, float opacity)
	{
		return (exclusion(base, blend) * opacity + base * (1.0 - opacity));
	}

	void main()
	{
		vec4 back = texture(uBackdrop, vTextureCoord);
		vec4 front = texture(uTexture, vTextureCoord);
		float blendedAlpha = front.a + back.a * (1.0 - front.a);
		vec3 blended = back.rgb;
		if (uMode < 0.5) blended = blendOverlay(back.rgb, front.rgb, front.a);
		else if (uMode < 1.5) blended = blendDarken(back.rgb, front.rgb, front.a);
		else if (uMode < 2.5) blended = blendLighten(back.rgb, front.rgb, front.a);
		else if (uMode < 3.5) blended = blendColorDodge(back.rgb, front.rgb, front.a);
		else if (uMode < 4.5) blended = blendColorBurn(back.rgb, front.rgb, front.a);
		else if (uMode < 5.5) blended = blendHardLight(back.rgb, front.rgb, front.a);
		else if (uMode < 6.5) blended = blendSoftLight(back.rgb, front.rgb, front.a);
		else if (uMode < 7.5) blended = blendDifference(back.rgb, front.rgb, front.a);
		else blended = blendExclusion(back.rgb, front.rgb, front.a);
		finalColor = vec4(blended, blendedAlpha);
	}
`,Xt=class extends D{constructor(e,t){super({glProgram:A.from({vertex:_e,fragment:Yt,name:`layer-blend`}),resources:{blendStatics:new T({uMode:{value:e,type:`f32`}}),uBackdrop:t.source}})}};function V(e=``){let t;return t=typeof crypto<`u`&&typeof crypto.randomUUID==`function`?crypto.randomUUID():`${Date.now().toString(36)}-${Math.random().toString(36).slice(2,10)}`,e?`${e}-${t}`:t}var Zt={normal:`normal`,multiply:`multiply`,screen:`screen`,overlay:`overlay`,darken:`darken`,lighten:`lighten`,"color-dodge":`color-dodge`,"color-burn":`color-burn`,"hard-light":`hard-light`,"soft-light":`soft-light`,difference:`difference`,exclusion:`exclusion`,add:`add`},Qt=class{app=null;surfaces=new Map;attach(e){this.app=e}requireApp(){if(!this.app)throw Error(`SurfaceStore has no Application attached.`);return this.app}render(e,t,n){this.requireApp().renderer.render({container:e,target:t,clear:n})}create(e,t,n){let r=V(`sfc`),i=u(e,t);return this.surfaces.set(r,i),n!==void 0&&this.fill(r,n),r}clear(e){this.render(new h,this.getTexture(e),!0)}createFromBitmap(e){let t=b.from(e),n=t.width,r=t.height,i=V(`sfc`),a=u(n,r);this.surfaces.set(i,a);let o=new M(t);return this.render(o,a,!0),o.destroy(),t.destroy(),i}adopt(e){let t=V(`sfc`);return this.surfaces.set(t,e),t}release(e){this.surfaces.delete(e)}has(e){return this.surfaces.has(e)}getTexture(e){let t=this.surfaces.get(e);if(!t)throw Error(`Unknown surface: ${e}`);return t}fill(e,t){let n=this.getTexture(e),r=new N;r.rect(0,0,n.width,n.height).fill(t),this.render(r,n,!0),r.destroy()}copyRegion(e,t){let n=this.getTexture(e),r=u(t.width,t.height),i=V(`sfc`);this.surfaces.set(i,r);let a=new M(n),o=new h;return a.position.set(-t.x,-t.y),o.addChild(a),this.render(o,r,!0),o.destroy({children:!0}),i}blitRegion(e,t,n,r,i=`normal`,a=1){let o=this.getTexture(e),s=this.getTexture(t),c=new M(o);c.position.set(n,r),c.blendMode=i,c.alpha=a;let l=new h;l.addChild(c),this.render(l,s,!1),l.destroy({children:!0})}compositeLayer(e,t,n,r){this.compositeTexture(this.getTexture(e),t,n,r)}compositeTexture(e,t,n,r){let i=this.getTexture(t),a=Math.max(0,Math.min(1,n)),o=Jt(r);if(o===null){let t=new M(e);t.alpha=a,t.blendMode=Zt[r]??`normal`;let n=new h;n.addChild(t),this.render(n,i,!1),n.destroy({children:!0});return}let s=this.copyRegion(t,{x:0,y:0,width:i.width,height:i.height}),c=new M(e);c.alpha=a;let l=new Xt(o,this.getTexture(s));c.filters=[l];let u=new h;u.addChild(c),this.render(u,i,!1),u.destroy({children:!0}),l.destroy(),this.dispose(s)}blitPerspective(e,t,n,r=`normal`){let i=this.getTexture(e),a=this.getTexture(t),s=new Wt({width:i.width,height:i.height,verticesX:24,verticesY:24});s.setCorners(n[0].x,n[0].y,n[1].x,n[1].y,n[2].x,n[2].y,n[3].x,n[3].y);let c=new o({texture:i,geometry:s});c.blendMode=r;let l=new h;l.addChild(c),this.render(l,a,!1),l.destroy({children:!0}),s.destroy()}blitTransformed(e,t,n,r,i,a,o,s,c,l,u,d=`normal`,f=0,p=0){let m=new M(this.getTexture(e));m.anchor.set(n/m.texture.width,r/m.texture.height),m.position.set(i+o,a+s),m.scale.set(c,l),m.rotation=u,m.skew.set(f,p),m.blendMode=d;let g=new h;g.addChild(m),this.render(g,this.getTexture(t),!1),g.destroy({children:!0})}renderInto(e,t,n=!1){this.render(t,e,n)}dispose(e){let t=this.surfaces.get(e);t&&(t.destroy(!0),this.surfaces.delete(e))}disposeAll(){for(let e of this.surfaces.values())e.destroy(!0);this.surfaces.clear()}},$t=n({default:()=>rn}),en=null,H=null;function tn(){let e=d.active,t=e?.activeLayer;if(!e||!t||!Yo())return null;if(en===t.surfaceId&&H)return H;let n=Jo(),r=n.surfaces;if(!r.has(t.surfaceId))return null;let a=e.width,o=e.height,{pixels:s,width:c,height:l}=i(n,r.getTexture(t.surfaceId),a,o);if(c!==a||l!==o)return null;let u=255,f=255,p=255,m=0,h=0,g=0;for(let e=0;e<s.length;e+=4){if(s[e+3]===0)continue;let t=s[e],n=s[e+1],r=s[e+2];t<u&&(u=t),n<f&&(f=n),r<p&&(p=r),t>m&&(m=t),n>h&&(h=n),r>g&&(g=r)}return H=m<=u&&h<=f&&g<=p?{lo:[0,0,0],hi:[1,1,1]}:{lo:[u/255,f/255,p/255],hi:[Math.max(u+1,m)/255,Math.max(f+1,h)/255,Math.max(p+1,g)/255]},en=t.surfaceId,H}function nn(e){let[t,n,r]=e.lo,[i,a,o]=e.hi,s=1/Math.max(i-t,1e-4),c=1/Math.max(a-n,1e-4),l=1/Math.max(o-r,1e-4);return[s,0,0,0,-t*s,0,c,0,0,-n*c,0,0,l,0,-r*l,0,0,0,1,0]}var rn={label:`Auto-Level`,icon:`🎚️`,params:[],filter:e=>{let t=tn(),n=new F;return t&&(n.matrix=nn(t)),n},isNoop:()=>!1},an=n({default:()=>on}),on={label:`Black and White`,icon:`📰`,params:[],filter:()=>{let e=new F;return e.matrix=[.299,.587,.114,0,0,.299,.587,.114,0,0,.299,.587,.114,0,0,0,0,0,1,0],e},isNoop:()=>!1},sn=`
	float hash(vec2 p)
	{
		return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
	}

	float valueNoise(vec2 p)
	{
		vec2 i = floor(p);
		vec2 f = fract(p);
		vec2 u = f * f * (3.0 - 2.0 * f);
		float a = hash(i);
		float b = hash(i + vec2(1.0, 0.0));
		float c = hash(i + vec2(0.0, 1.0));
		float d = hash(i + vec2(1.0, 1.0));
		return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
	}

	float fbm(vec2 p)
	{
		float v = 0.0;
		float amp = 0.5;
		for (int i = 0; i < 4; i++)
		{
			v += amp * valueNoise(p);
			p *= 2.02;
			amp *= 0.5;
		}
		return v;
	}
`,U=`
	vec4 adjustSample(sampler2D tex, vec2 uv)
	{
		vec4 c = texture(tex, uv);
		return c.a > 0.0 ? vec4(c.rgb / c.a, c.a) : vec4(0.0, 0.0, 0.0, 0.0);
	}

	vec4 adjustOutput(vec3 rgb, float a)
	{
		return vec4(clamp(rgb, 0.0, 1.0) * a, a);
	}

	float luma(vec3 c)
	{
		return dot(c, vec3(0.299, 0.587, 0.114));
	}
`;function W(){let e=d.active;return!e||!e.height?1:e.width/e.height}function G(e,t,n=0){let r=new T(t),i=A.from({vertex:_e,fragment:e,name:`custom-effect`});return new D({glProgram:i,resources:{filterUniforms:r},padding:n})}var cn=n({default:()=>un}),ln=`
	in vec2 vTextureCoord;
	out vec4 finalColor;

	uniform sampler2D uTexture;
	uniform float uBrightness;
	uniform float uContrast;

${U}

	void main()
	{
		vec4 c = adjustSample(uTexture, vTextureCoord);
		if (c.a <= 0.0)
		{
			finalColor = vec4(0.0);
			return;
		}

		float B = uBrightness;
		float C = uContrast;
		float multiply = C < 0.0 ? C + 100.0 : (C > 0.0 ? 100.0 : 1.0);
		float divide = C < 0.0 ? 100.0 : (C > 0.0 ? 100.0 - C : 1.0);

		vec3 v = c.rgb * 255.0;
		float i = luma(v);
		vec3 outRgb;

		if (abs(divide) < 0.5)
		{
			// Maximum contrast: hard threshold against the shifted intensity.
			float t = (i + B) < 128.0 ? 0.0 : 255.0;
			outRgb = vec3(t);
		}
		else
		{
			float shift;
			if (abs(divide - 100.0) < 0.5)
				shift = (i - 127.0) * multiply / divide + 127.0 - i + B;
			else
				shift = (i - 127.0 + B) * multiply / divide + 127.0 - i;
			outRgb = v + shift;
		}

		finalColor = adjustOutput(outRgb / 255.0, c.a);
	}
`,un={label:`Brightness / Contrast`,icon:`☀️`,params:[{key:`brightness`,label:`Brightness`,min:-100,max:100,step:1,default:0,centerTick:!0,gradient:`linear-gradient(90deg, #000 0%, #fff 100%)`},{key:`contrast`,label:`Contrast`,min:-100,max:100,step:1,default:0,centerTick:!0,gradient:`linear-gradient(90deg, #808080 0%, #505050 15%, #b0b0b0 30%, #202020 45%, #e0e0e0 60%, #000000 70%, #000000 76%, #ffffff 76%, #ffffff 82%, #000000 82%, #000000 88%, #ffffff 88%, #ffffff 94%, #000000 94%, #000000 100%)`}],filter:e=>G(ln,{uBrightness:{value:e.brightness,type:`f32`},uContrast:{value:e.contrast,type:`f32`}}),isNoop:e=>e.brightness===0&&e.contrast===0},dn=n({clearCurvesCache:()=>vn,curvesFilter:()=>bn,default:()=>xn,defaultCurveSet:()=>fn,evalCurve:()=>pn}),fn={rgb:[{x:0,y:0},{x:1,y:1}],r:[{x:0,y:0},{x:1,y:1}],g:[{x:0,y:0},{x:1,y:1}],b:[{x:0,y:0},{x:1,y:1}]};function pn(e,t){let n=e.length;if(n===0)return t;if(t<=e[0].x)return e[0].y;if(t>=e[n-1].x)return e[n-1].y;let r=0;for(r=0;r<n-1&&!(t>=e[r].x&&t<=e[r+1].x);r++);let i=e[Math.max(0,r-1)],a=e[r],o=e[r+1],s=e[Math.min(n-1,r+2)],c=(t-a.x)/Math.max(o.x-a.x,1e-6),l=.5*(2*a.y+(-i.y+o.y)*c+(2*i.y-5*a.y+4*o.y-s.y)*c*c+(-i.y+3*a.y-3*o.y+s.y)*c*c*c);return Math.max(0,Math.min(1,l))}function K(e){let t=new Uint8Array(256);for(let n=0;n<256;n++){let r=pn(e,n/255);t[n]=Math.round(r*255)}return t}function mn(e){let t=K(e.rgb),n=K(e.r),r=K(e.g),i=K(e.b),a=new Uint8Array(256),o=new Uint8Array(256),s=new Uint8Array(256);for(let e=0;e<256;e++)a[e]=n[t[e]],o[e]=r[t[e]],s[e]=i[t[e]];return{r:a,g:o,b:s}}var q=new Map,hn=64;function gn(e){return JSON.stringify(e)}function _n(e){let t=gn(e),n=q.get(t);if(n)return n;let{r,g:i,b:a}=mn(e),o=document.createElement(`canvas`);o.width=256,o.height=1;let s=o.getContext(`2d`),c=s.createImageData(256,1);for(let e=0;e<256;e++)c.data[e*4]=r[e],c.data[e*4+1]=i[e],c.data[e*4+2]=a[e],c.data[e*4+3]=255;s.putImageData(c,0,0);let l=b.from(o);if(l.source&&(l.source.scaleMode=`linear`),q.size>=hn){let e=q.keys().next().value;if(e!==void 0){let t=q.get(e);t&&t.destroy(!0),q.delete(e)}}return q.set(t,l),l}function vn(){for(let e of q.values())e.destroy(!0);q.clear()}var yn=`
	in vec2 vTextureCoord;
	out vec4 finalColor;

	uniform sampler2D uTexture;
	uniform sampler2D uLut;

${U}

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
`;function bn(e){let t=A.from({vertex:_e,fragment:yn,name:`curves`});return new D({glProgram:t,resources:{uLut:_n(e).source}})}var xn={label:`Curves`,icon:`📈`,params:[],dialog:`curves`,filter:()=>bn(fn),isNoop:()=>!1},Sn=n({default:()=>wn}),Cn=`
	in vec2 vTextureCoord;
	out vec4 finalColor;

	uniform sampler2D uTexture;
	uniform float uExposure;

${U}

	void main()
	{
		vec4 c = adjustSample(uTexture, vTextureCoord);
		if (c.a <= 0.0)
		{
			finalColor = vec4(0.0);
			return;
		}
		finalColor = adjustOutput(c.rgb * exp2(uExposure), c.a);
	}
`,wn={label:`Exposure`,icon:`📷`,params:[{key:`exposure`,label:`Exposure`,min:-5,max:5,step:.1,default:0,centerTick:!0,gradient:`linear-gradient(90deg, #000 0%, #808080 50%, #fff 100%)`}],filter:e=>G(Cn,{uExposure:{value:e.exposure,type:`f32`}}),isNoop:e=>e.exposure===0},Tn=n({default:()=>Dn}),En=`
	in vec2 vTextureCoord;
	out vec4 finalColor;

	uniform sampler2D uTexture;
	uniform float uHighlights;
	uniform float uShadows;

${U}

	// Push rgb toward white (amount > 0) or toward black (amount < 0),
	// scaled by mask. Highlights and shadows are mirror images of each
	// other, so they share this one rule: the negative branch must move
	// toward black for BOTH. (It previously used minus-rgb for highlights,
	// which made a negative Highlights value brighten the image instead of
	// darkening it: rgb * (1 + mask * abs(h)) overshoots to white.)
	vec3 pushLuminance(vec3 rgb, float mask, float amount)
	{
		return rgb + mask * amount * (amount > 0.0 ? (1.0 - rgb) : rgb);
	}

	void main()
	{
		vec4 c = adjustSample(uTexture, vTextureCoord);
		if (c.a <= 0.0)
		{
			finalColor = vec4(0.0);
			return;
		}

		vec3 rgb = c.rgb;
		float l = luma(rgb);
		float shadowMask = pow(1.0 - l, 3.0);
		float highMask = pow(l, 3.0);

		// u* > 0 lifts toward white, u* < 0 pushes toward black.
		rgb = pushLuminance(rgb, shadowMask, uShadows);
		rgb = pushLuminance(rgb, highMask, uHighlights);

		finalColor = adjustOutput(rgb, c.a);
	}
`,Dn={label:`Highlights / Shadows`,icon:`🌗`,params:[{key:`highlights`,label:`Highlights`,min:-100,max:100,step:1,default:0,centerTick:!0,gradient:`linear-gradient(90deg, #404040 0%, #808080 50%, #fff 100%)`},{key:`shadows`,label:`Shadows`,min:-100,max:100,step:1,default:0,centerTick:!0,gradient:`linear-gradient(90deg, #000 0%, #606060 70%, #b0b0b0 100%)`}],filter:e=>G(En,{uHighlights:{value:e.highlights/100,type:`f32`},uShadows:{value:e.shadows/100,type:`f32`}}),isNoop:e=>e.highlights===0&&e.shadows===0},On=n({default:()=>kn}),kn={label:`Hue / Saturation`,icon:`🎨`,params:[{key:`hue`,label:`Hue`,min:-180,max:180,step:1,default:0,centerTick:!0,gradient:`linear-gradient(90deg, hsl(0,100%,50%) 0%, hsl(60,100%,50%) 16.6%, hsl(120,100%,50%) 33.3%, hsl(180,100%,50%) 50%, hsl(240,100%,50%) 66.6%, hsl(300,100%,50%) 83.3%, hsl(360,100%,50%) 100%)`},{key:`sat`,label:`Saturation`,min:0,max:200,step:1,default:100,centerTick:!0,gradient:`linear-gradient(90deg, hsl(0,0%,50%) 0%, hsl(60,17%,50%) 16.6%, hsl(120,33%,50%) 33.3%, hsl(180,50%,50%) 50%, hsl(240,67%,50%) 66.6%, hsl(300,83%,50%) 83.3%, hsl(360,100%,50%) 100%)`},{key:`light`,label:`Lightness`,min:0,max:200,step:1,default:100,centerTick:!0,gradient:`linear-gradient(90deg, #000 0%, #fff 100%)`}],filter:e=>{let t=new F;return t.saturate(Math.max(0,e.sat/100),!0),t.hue(e.hue,!0),t.brightness(Math.max(0,e.light/100),!0),t},isNoop:e=>e.hue===0&&e.sat===100&&e.light===100},An=n({default:()=>jn}),jn={label:`Invert Alpha`,icon:`🏁`,params:[],filter:()=>{let e=new F;return e.matrix=[1,0,0,0,0,0,1,0,0,0,0,0,1,0,0,0,0,0,-1,1],e},isNoop:()=>!1},Mn=n({default:()=>Pn}),Nn=`
	in vec2 vTextureCoord;
	out vec4 finalColor;

	uniform sampler2D uTexture;
	uniform vec3 uInLo;
	uniform vec3 uInHi;
	uniform vec3 uOutLo;
	uniform vec3 uOutHi;
	uniform float uGamma;
	uniform vec3 uMask;

${U}

	void main()
	{
		vec4 c = adjustSample(uTexture, vTextureCoord);
		if (c.a <= 0.0)
		{
			finalColor = vec4(0.0);
			return;
		}

		vec3 span = max(uInHi - uInLo, vec3(1.0 / 255.0));
		vec3 v = clamp((c.rgb - uInLo) / span, 0.0, 1.0);
		v = pow(v, vec3(1.0 / max(uGamma, 0.01)));
		vec3 mapped = uOutLo + v * (uOutHi - uOutLo);
		// Per-channel mask: unchecked channels pass through untouched.
		vec3 res = mix(c.rgb, mapped, uMask);

		finalColor = adjustOutput(res, c.a);
	}
`,Pn={label:`Levels`,icon:`📊`,dialog:`levels`,params:[{key:`inBlack`,label:`Input Black`,min:0,max:254,step:1,default:0},{key:`inWhite`,label:`Input White`,min:1,max:255,step:1,default:255},{key:`gamma`,label:`Gamma (×100)`,min:1,max:1e3,step:1,default:100},{key:`outBlack`,label:`Output Black`,min:0,max:255,step:1,default:0},{key:`outWhite`,label:`Output White`,min:0,max:255,step:1,default:255},{key:`chR`,label:`Red channel`,min:0,max:1,step:1,default:1,kind:`checkbox`},{key:`chG`,label:`Green channel`,min:0,max:1,step:1,default:1,kind:`checkbox`},{key:`chB`,label:`Blue channel`,min:0,max:1,step:1,default:1,kind:`checkbox`}],filter:e=>{let t=e.inBlack/255,n=e.inWhite/255;return G(Nn,{uInLo:{value:[t,t,t],type:`vec3<f32>`},uInHi:{value:[n,n,n],type:`vec3<f32>`},uOutLo:{value:[e.outBlack/255,e.outBlack/255,e.outBlack/255],type:`vec3<f32>`},uOutHi:{value:[e.outWhite/255,e.outWhite/255,e.outWhite/255],type:`vec3<f32>`},uGamma:{value:e.gamma/100,type:`f32`},uMask:{value:[e.chR??1,e.chG??1,e.chB??1],type:`vec3<f32>`}})},isNoop:e=>{let t=e.inBlack===0&&e.inWhite===255&&e.gamma===100&&e.outBlack===0&&e.outWhite===255,n=(e.chR??1)===0&&(e.chG??1)===0&&(e.chB??1)===0;return t||n}},Fn=n({default:()=>Ln}),In=`
	in vec2 vTextureCoord;
	out vec4 finalColor;

	uniform sampler2D uTexture;
	uniform float uLevels;

${U}

	void main()
	{
		vec4 c = adjustSample(uTexture, vTextureCoord);
		if (c.a <= 0.0)
		{
			finalColor = vec4(0.0);
			return;
		}

		float n = max(uLevels, 2.0);
		vec3 v = floor(c.rgb * (n - 1.0) + 0.5) / (n - 1.0);
		finalColor = adjustOutput(v, c.a);
	}
`,Ln={label:`Posterize`,icon:`🎚`,params:[{key:`levels`,label:`Colors per channel`,min:2,max:256,step:1,default:16}],filter:e=>G(In,{uLevels:{value:e.levels,type:`f32`}}),isNoop:e=>e.levels>=256},Rn=n({default:()=>zn}),zn={label:`Sepia`,icon:`📜`,params:[],filter:()=>{let e=new F;return e.matrix=[.393,.769,.189,0,0,.349,.686,.168,0,0,.272,.534,.131,0,0,0,0,0,1,0],e},isNoop:()=>!1},Bn=n({default:()=>Un}),Vn=3,Hn=`
    precision highp float;
    in vec2 vTextureCoord;
    uniform highp vec4 uInputSize;
    uniform sampler2D uTexture;
    out vec4 finalColor;

    uniform float uAmount;
    uniform float uPadding;

    float hash(vec2 p)
    {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
    }

    void main()
    {
        vec2 px = vTextureCoord * uInputSize.xy;
        
        // Generate independent random offsets for this specific pixel within [-uAmount, uAmount]
        vec2 seed1 = px + vec2(12.9898, 78.233);
        vec2 seed2 = px + vec2(39.346, 11.135);
        float r1 = hash(seed1);
        float r2 = hash(seed2);
        
        vec2 offset = (vec2(r1, r2) * 2.0 - 1.0) * uAmount;
        vec2 destPx = px + offset;
        
        // Clamp strictly to the inner sprite boundaries so padding pixels 
        // sample the valid edge pixels of the image instead of turning black.
        vec2 minBound = vec2(uPadding);
        vec2 maxBound = uInputSize.xy - vec2(uPadding) - 1.0;
        destPx = clamp(destPx, minBound, maxBound);
        
        vec2 destUv = destPx * uInputSize.zw;
        
        finalColor = texture(uTexture, destUv);
    }
`,Un={label:`Frosted Glass`,icon:`🧊`,params:[{key:`amount`,label:`Amount`,min:1,max:100,step:1,default:Vn}],filter:e=>{let t=e.amount??Vn,n=Math.ceil(t);return G(Hn,{uAmount:{value:t,type:`f32`},uPadding:{value:n,type:`f32`}},n)},isNoop:e=>(e.amount??Vn)<=0},Wn=n({default:()=>Gn}),Gn={label:`Gaussian Blur`,icon:`💧`,params:[{key:`strength`,label:`Blur strength`,min:0,max:50,step:1,default:8,gradient:`linear-gradient(90deg, #2A7B9B 0%, #2A7B9B 3%, #57C785 3%, #57C785 6%, #2A7B9B 6%, #2A7B9B 10%, #57C785 10%, #57C785 15%, #2A7B9B 18%, #57C785 28%, #2A7B9B 45%, #57C785 70%, #2A7B9B 100%)`}],filter:e=>new mt({strength:e.strength,resolution:1}),isNoop:e=>e.strength<=0},Kn=n({default:()=>Xn}),qn=25,Jn=10,Yn=`
    precision highp float;

    varying vec2 vTextureCoord;
    uniform vec4 uInputSize;
    uniform sampler2D uTexture;

    uniform float uAngle;
    uniform float uDistance;
    uniform float uCentered;
    uniform float uEdgeMode; // 0: Clamp, 1: Wrap, 2: Mirror, 3: Transparent

    vec2 getWrapUV(vec2 uv)
    {
        return fract(uv);
    }

    vec2 getMirrorUV(vec2 uv)
    {
        return 1.0 - abs(fract(uv * 0.5) * 2.0 - 1.0);
    }

    vec4 sampleTexture(vec2 uv)
    {
        if (uEdgeMode > 2.5) // Transparent
        {
            if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0)
            {
                return vec4(0.0);
            }
            return texture2D(uTexture, uv);
        }
        else if (uEdgeMode > 1.5) // Mirror
        {
            return texture2D(uTexture, getMirrorUV(uv));
        }
        else if (uEdgeMode > 0.5) // Wrap
        {
            return texture2D(uTexture, getWrapUV(uv));
        }
        else // Clamp
        {
            return texture2D(uTexture, clamp(uv, 0.0, 1.0));
        }
    }

    void main()
    {
        if (uDistance <= 0.0)
        {
            gl_FragColor = texture2D(uTexture, vTextureCoord);
            return;
        }

        vec2 texel = uInputSize.zw;
        
        // Paint.NET direction vector: end = (-dist * cos(theta), dist * sin(theta))
        vec2 endOffset = vec2(-uDistance * cos(uAngle), uDistance * sin(uAngle)) * texel;
        vec2 startOffset = uCentered > 0.5 ? -0.5 * endOffset : vec2(0.0);

        vec4 acc = vec4(0.0);
        const int SAMPLES = 32;

        for (int i = 0; i < SAMPLES; i++)
        {
            float t = float(i) / float(SAMPLES - 1);
            vec2 uv = vTextureCoord + startOffset + t * endOffset;
            acc += sampleTexture(uv);
        }

        gl_FragColor = acc / float(SAMPLES);
    }
`,Xn={label:`Motion Blur`,icon:`🎞️`,params:[{key:`angle`,label:`Angle`,kind:`angle`,min:0,max:360,step:1,default:qn},{key:`distance`,label:`Distance`,min:0,max:200,step:1,default:Jn},{key:`centered`,label:`Centered`,kind:`checkbox`,min:0,max:1,step:1,default:1},{key:`edgeBehavior`,label:`Edge Behavior`,kind:`select`,options:[{value:0,label:`Clamp`},{value:1,label:`Wrap`},{value:2,label:`Mirror`},{value:3,label:`Transparent`}],min:0,max:3,step:1,default:0}],filter:e=>G(Yn,{uAngle:{value:(90-e.angle)*Math.PI/180,type:`f32`},uDistance:{value:e.distance,type:`f32`},uCentered:{value:+!!e.centered,type:`f32`},uEdgeMode:{value:e.edgeBehavior??0,type:`f32`}},0),isNoop:e=>e.distance<=0},Zn=n({default:()=>tr}),Qn=2,$n=2,er=`
    precision highp float;

    varying vec2 vTextureCoord;
    uniform vec4 uInputSize;
    uniform sampler2D uTexture;

    uniform vec2 uCenter;
    uniform float uAngle;
    uniform float uQuality;

    void main()
    {
        if (uAngle <= 0.0)
        {
            gl_FragColor = texture2D(uTexture, vTextureCoord);
            return;
        }

        // Convert offset to pixel space to guarantee 1:1 circular rotation without aspect ratio distortion
        vec2 relPx = (vTextureCoord - uCenter) * uInputSize.xy;

        vec4 accum = vec4(0.0);
        float count = 0.0;

        // Dynamic sample count derived from quality setting (32 to 96 samples)
        int samples = int(16.0 + uQuality * 16.0);

        for (int i = 0; i < 96; i++)
        {
            if (i >= samples)
            {
                break;
            }

            // Map sample index across the full arc [-uAngle, +uAngle]
            float t = (float(i) / float(samples - 1) - 0.5) * 2.0;
            float currentAngle = t * uAngle;

            float c = cos(currentAngle);
            float s = sin(currentAngle);

            // Rotate pixel vector
            vec2 rotPx = vec2(relPx.x * c - relPx.y * s, relPx.x * s + relPx.y * c);
            vec2 sampleUV = uCenter + rotPx * uInputSize.zw;

            // Paint.NET boundary check
            if (sampleUV.x >= 0.0 && sampleUV.x <= 1.0 && sampleUV.y >= 0.0 && sampleUV.y <= 1.0)
            {
                accum += texture2D(uTexture, sampleUV);
                count += 1.0;
            }
        }

        if (count > 0.0)
        {
            gl_FragColor = accum / count;
        }
        else
        {
            gl_FragColor = vec4(0.0);
        }
    }
`,tr={label:`Radial Blur`,icon:`💫`,params:[{key:`angle`,label:`Angle`,kind:`angle`,min:0,max:360,step:1,default:Qn},{key:`center`,label:`Center`,kind:`xy`,minX:0,maxX:100,minY:0,maxY:100,step:1,default:50,defaultY:50,yDown:!0},{key:`quality`,label:`Quality`,min:1,max:5,step:1,default:$n}],filter:e=>G(er,{uCenter:{value:[e.centerX/100,e.centerY/100],type:`vec2<f32>`},uAngle:{value:e.angle*Math.PI/180,type:`f32`},uQuality:{value:e.quality,type:`f32`}},0),isNoop:e=>e.angle<=0},nr=n({default:()=>ar}),rr=10,ir=`
	in vec2 vTextureCoord;
	uniform sampler2D uTexture;
	out vec4 finalColor;

	uniform vec2 uCenter;
	uniform float uAngle;

	void main()
	{
		vec2 p = vTextureCoord - uCenter;
		float r = length(p);
		if (r < 1e-5)
		{
			finalColor = texture(uTexture, vTextureCoord);
			return;
		}
		float base = atan(p.y, p.x);

		vec4 acc = vec4(0.0);
		for (int i = 0; i < 24; i++)
		{
			float t = float(i) / 23.0 - 0.5;
			float a = base + uAngle * t;
			vec2 samplePix = uCenter + vec2(cos(a), sin(a)) * r;
			acc += texture(uTexture, samplePix);
		}
		finalColor = acc / 24.0;
	}
`,ar={label:`Rotary Blur`,icon:`🌀`,params:[{key:`angle`,label:`Angle`,kind:`angle`,min:-180,max:180,step:1,default:rr},{key:`center`,label:`Center`,kind:`xy`,minX:0,maxX:100,minY:0,maxY:100,step:1,default:50,defaultY:50,yDown:!0}],filter:e=>G(ir,{uCenter:{value:[e.centerX/100,e.centerY/100],type:`vec2<f32>`},uAngle:{value:e.angle*Math.PI/180,type:`f32`}},0),isNoop:e=>e.angle===0},or=n({default:()=>ur}),sr=5,cr=20,lr=`
	in vec2 vTextureCoord;
	uniform highp vec4 uInputSize;
	uniform sampler2D uTexture;
	out vec4 finalColor;

	uniform float uRadius;
	uniform float uThreshold;

	float lum(vec4 c)
	{
		return dot(c.rgb, vec3(0.2126, 0.7152, 0.0722));
	}

	void main()
	{
		vec2 texel = uInputSize.zw;
		vec4 center = texture(uTexture, vTextureCoord);
		float centerLum = lum(center);

		const int maxR = 10;
		vec4 acc = vec4(0.0);
		float wsum = 0.0;
		for (int x = -maxR; x <= maxR; x++)
		{
			if (abs(float(x)) > uRadius) continue;
			for (int y = -maxR; y <= maxR; y++)
			{
				if (abs(float(y)) > uRadius) continue;
				vec4 c = texture(uTexture, vTextureCoord + vec2(float(x), float(y)) * texel);
				float w = abs(lum(c) - centerLum) < uThreshold ? 1.0 : 0.0;
				acc += c * w;
				wsum += w;
			}
		}
		finalColor = wsum > 0.0 ? acc / wsum : center;
	}
`,ur={label:`Smart Blur`,icon:`🧠`,params:[{key:`radius`,label:`Radius`,min:1,max:10,step:1,default:sr},{key:`threshold`,label:`Threshold`,min:0,max:100,step:1,default:cr}],filter:e=>G(lr,{uRadius:{value:e.radius,type:`f32`},uThreshold:{value:e.threshold/100,type:`f32`}},Math.ceil(e.radius)),isNoop:e=>e.radius<=0||e.threshold<=0},dr=n({default:()=>hr}),fr=5,pr=20,mr=`
	in vec2 vTextureCoord;
	uniform highp vec4 uInputSize;
	uniform sampler2D uTexture;
	out vec4 finalColor;

	uniform float uRadius;
	uniform float uThreshold;

	void main()
	{
		vec2 texel = uInputSize.zw;
		vec4 center = texture(uTexture, vTextureCoord);
		vec3 c0 = center.rgb;

		const int maxR = 10;
		vec4 acc = vec4(0.0);
		float wsum = 0.0;
		for (int x = -maxR; x <= maxR; x++)
		{
			if (abs(float(x)) > uRadius) continue;
			for (int y = -maxR; y <= maxR; y++)
			{
				if (abs(float(y)) > uRadius) continue;
				vec4 c = texture(uTexture, vTextureCoord + vec2(float(x), float(y)) * texel);
				float d = max(abs(c.r - c0.r), max(abs(c.g - c0.g), abs(c.b - c0.b)));
				float w = clamp(1.0 - d / uThreshold, 0.0, 1.0);
				acc += c * w;
				wsum += w;
			}
		}
		finalColor = wsum > 0.0 ? acc / wsum : center;
	}
`,hr={label:`Surface Blur`,icon:`🌊`,params:[{key:`radius`,label:`Radius`,min:1,max:10,step:1,default:fr},{key:`threshold`,label:`Threshold`,min:1,max:100,step:1,default:pr}],filter:e=>G(mr,{uRadius:{value:e.radius,type:`f32`},uThreshold:{value:e.threshold/100,type:`f32`}},Math.ceil(e.radius)),isNoop:e=>e.radius<=0},gr=n({default:()=>br}),_r=10,J=24,vr=[];for(let e=0;e<J;e++){let t=e/J*Math.PI*2,n=.5*Math.sqrt((e+.5)/J);vr.push(`vec2(${n*Math.cos(t)},${n*Math.sin(t)})`)}var yr=`
	in vec2 vTextureCoord;
	uniform highp vec4 uInputSize;
	uniform sampler2D uTexture;
	out vec4 finalColor;

	uniform float uRadius;

	void main()
	{
		vec2 texel = uInputSize.zw;
		vec4 acc = vec4(0.0);
		${vr.map(e=>`acc += texture(uTexture, vTextureCoord + ${e} * uRadius * texel);`).join(`
		`)}
		finalColor = acc / ${J}.0;
	}
`,br={label:`Unfocus`,icon:`🔮`,params:[{key:`radius`,label:`Radius`,min:0,max:1e3,step:1,default:_r}],filter:e=>G(yr,{uRadius:{value:e.radius,type:`f32`}},Math.ceil(e.radius)),isNoop:e=>e.radius<=0},xr=n({default:()=>wr}),Sr=10,Cr=`
    precision highp float;

    varying vec2 vTextureCoord;
    uniform sampler2D uTexture;

    uniform vec2 uCenter;
    uniform float uAmount;

    void main()
    {
        vec2 rel = vTextureCoord - uCenter;

        // Paint.NET bit-shift decay conversion: (fx >> 4) * fZ >> 10  =>  fx * (uAmount / 16384.0)
        float decay = 1.0 - (uAmount / 16384.0);

        vec4 accum = vec4(0.0);
        float count = 0.0;

        // Exact Paint.NET loop count (64 iterations)
        for (int i = 0; i < 64; i++)
        {
            vec2 sampleUV = uCenter + rel;

            // Bounds check (sourceBounds.Contains)
            if (sampleUV.x >= 0.0 && sampleUV.x <= 1.0 && sampleUV.y >= 0.0 && sampleUV.y <= 1.0)
            {
                accum += texture2D(uTexture, sampleUV);
                count += 1.0;
            }

            rel *= decay;
        }

        if (count > 0.0)
        {
            gl_FragColor = accum / count;
        }
        else
        {
            gl_FragColor = vec4(0.0);
        }
    }
`,wr={label:`Zoom Blur`,icon:`🎯`,params:[{key:`amount`,label:`Amount`,min:0,max:100,step:1,default:Sr},{key:`center`,label:`Center`,kind:`xy`,minX:0,maxX:100,minY:0,maxY:100,step:1,default:50,defaultY:50,yDown:!0}],filter:e=>G(Cr,{uCenter:{value:[e.centerX/100,e.centerY/100],type:`vec2<f32>`},uAmount:{value:e.amount,type:`f32`}},0),isNoop:e=>e.amount<=0},Tr=n({default:()=>Or}),Er=30,Dr=`
	in vec2 vTextureCoord;
	uniform sampler2D uTexture;
	out vec4 finalColor;

	uniform vec2 uCenter;
	uniform float uAmount;
	uniform float uAspect;

	void main()
	{
		vec2 d = (vTextureCoord - uCenter) * vec2(uAspect, 1.0);
		float r2 = dot(d, d);
		float f = 1.0 - uAmount * (1.0 - r2);
		vec2 s = uCenter + d * f / vec2(uAspect, 1.0);
		finalColor = texture(uTexture, s);
	}
`,Or={label:`Bulge`,icon:`🔍`,params:[{key:`amount`,label:`Bulge`,min:0,max:100,step:1,default:Er},{key:`center`,label:`Center`,kind:`xy`,minX:0,maxX:100,minY:0,maxY:100,step:1,default:50,defaultY:50,yDown:!0}],filter:e=>G(Dr,{uCenter:{value:[e.centerX/100,e.centerY/100],type:`vec2<f32>`},uAmount:{value:e.amount*.002,type:`f32`},uAspect:{value:W(),type:`f32`}},0),isNoop:e=>e.amount<=0},kr=n({default:()=>Mr}),Ar=12,jr=`
	in vec2 vTextureCoord;
	uniform highp vec4 uInputSize;
	uniform sampler2D uTexture;
	out vec4 finalColor;

	uniform float uCellSize;

	float hash(vec2 p)
	{
		return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
	}

	vec2 seed(vec2 cell)
	{
		return cell + vec2(hash(cell), hash(cell + 13.7));
	}

	void main()
	{
		vec2 px = vTextureCoord * uInputSize.xy;
		vec2 cell = floor(px / uCellSize);
		float bestD = 1e9;
		vec2 bestSeed = vec2(0.0);
		for (int x = -1; x <= 1; x++)
		{
			for (int y = -1; y <= 1; y++)
			{
				vec2 c = cell + vec2(float(x), float(y));
				vec2 s = seed(c);
				float d = length(px - s * uCellSize);
				if (d < bestD)
				{
					bestD = d;
					bestSeed = s;
				}
			}
		}
		vec2 uv = bestSeed * uCellSize * uInputSize.zw;
		finalColor = texture(uTexture, uv);
	}
`,Mr={label:`Crystalize`,icon:`💎`,params:[{key:`cellSize`,label:`Cell size`,min:2,max:60,step:1,default:Ar}],filter:e=>G(jr,{uCellSize:{value:e.cellSize,type:`f32`}},Math.ceil(e.cellSize*1.5)),isNoop:e=>e.cellSize<=1},Nr=n({default:()=>Ir}),Pr=10,Fr=`
	in vec2 vTextureCoord;
	uniform highp vec4 uInputSize;
	uniform sampler2D uTexture;
	out vec4 finalColor;

	uniform float uCellSize;

	void main()
	{
		vec2 texel = uInputSize.zw;
		vec2 px = vTextureCoord * uInputSize.xy;
		vec2 cellOrigin = floor(px / uCellSize) * uCellSize;

		const int N = 4;
		vec4 acc = vec4(0.0);
		for (int i = 0; i < N; i++)
		{
			for (int j = 0; j < N; j++)
			{
				vec2 off = vec2(float(i), float(j)) * (uCellSize / float(N - 1));
				acc += texture(uTexture, (cellOrigin + off) * texel);
			}
		}
		finalColor = acc / float(N * N);
	}
`,Ir={label:`Pixelate`,icon:`🔲`,params:[{key:`cellSize`,label:`Cell size`,min:2,max:60,step:1,default:Pr}],filter:e=>G(Fr,{uCellSize:{value:e.cellSize,type:`f32`}},Math.ceil(e.cellSize)),isNoop:e=>e.cellSize<=1},Lr=n({default:()=>zr}),Rr=`
	in vec2 vTextureCoord;
	uniform sampler2D uTexture;
	out vec4 finalColor;

	uniform float uAspect;
	uniform vec2 uCenter;

	void main()
	{
		vec2 p = (vTextureCoord - uCenter) * vec2(uAspect, 1.0);
		float r = length(p);
		if (r < 1e-5)
		{
			finalColor = texture(uTexture, vTextureCoord);
			return;
		}
		// Half-diagonal of the frame: a scale, not a strict bound (r2 is clamped
		// below), so it stays sensible when the centre is moved off the middle.
		float maxR = length(vec2(0.5 * uAspect, 0.5));
		float a = atan(p.y, p.x);
		float r2 = clamp(maxR - r, 0.0, maxR);
		vec2 q = vec2(cos(a), sin(a)) * r2 / vec2(uAspect, 1.0) + uCenter;
		finalColor = texture(uTexture, clamp(q, 0.0, 1.0));
	}
`,zr={label:`Polar Inversion`,icon:`🌐`,params:[{key:`center`,label:`Center`,kind:`xy`,minX:0,maxX:100,minY:0,maxY:100,step:1,default:50,defaultY:50,yDown:!0}],filter:e=>G(Rr,{uAspect:{value:W(),type:`f32`},uCenter:{value:[e.centerX/100,e.centerY/100],type:`vec2<f32>`}},0),isNoop:()=>!1},Br=n({default:()=>Ur}),Vr=40,Hr=`
	in vec2 vTextureCoord;
	uniform sampler2D uTexture;
	out vec4 finalColor;

	uniform vec2 uCenter;
	uniform float uStrength;
	uniform float uAspect;

	void main()
	{
		vec2 p = (vTextureCoord - uCenter) * vec2(uAspect, 1.0);
		float r = length(p);
		float f = 1.0 + uStrength * exp(-r * 2.0);
		vec2 s = uCenter + f * p / vec2(uAspect, 1.0);
		finalColor = texture(uTexture, s);
	}
`,Ur={label:`Smudge`,icon:`🖱`,params:[{key:`strength`,label:`Strength`,min:-100,max:100,step:1,default:Vr,centerTick:!0},{key:`center`,label:`Center`,kind:`xy`,minX:0,maxX:100,minY:0,maxY:100,step:1,default:50,defaultY:50,yDown:!0}],filter:e=>G(Hr,{uCenter:{value:[e.centerX/100,e.centerY/100],type:`vec2<f32>`},uStrength:{value:e.strength*.02,type:`f32`},uAspect:{value:W(),type:`f32`}},0),isNoop:e=>e.strength===0},Wr=n({default:()=>qr}),Gr=4,Kr=`
	in vec2 vTextureCoord;
	uniform sampler2D uTexture;
	out vec4 finalColor;

	uniform float uTileCount;

	float core(float x, float count)
	{
		float t = x * count;
		t = fract(t);
		return 1.0 - abs(2.0 * t - 1.0);
	}

	void main()
	{
		vec2 s = vTextureCoord;
		s.x = core(s.x, uTileCount);
		s.y = core(s.y, uTileCount);
		finalColor = texture(uTexture, s);
	}
`,qr={label:`Tile Reflection`,icon:`🪞`,params:[{key:`tileCount`,label:`Tiles`,min:1,max:12,step:1,default:Gr}],filter:e=>G(Kr,{uTileCount:{value:e.tileCount,type:`f32`}},0),isNoop:e=>e.tileCount<=1},Jr=n({default:()=>ei}),Yr=30,Xr=100,Zr=50,Qr=50,$r=`
    in vec2 vTextureCoord;
    uniform highp vec4 uInputSize;
    uniform sampler2D uTexture;
    out vec4 finalColor;

    uniform vec2 uCenter;
    uniform float uAmount;
    uniform float uRadiusPercentage;

    void main()
    {
        vec2 px = vTextureCoord * uInputSize.xy;
        vec2 center = uCenter * uInputSize.xy;

        float halfWidth = uInputSize.x * 0.5;
        float halfHeight = uInputSize.y * 0.5;
        float radiusBasis = min(halfWidth, halfHeight);
        float maxRadius = radiusBasis * (uRadiusPercentage / 100.0);

        vec2 p = px - center;
        float rSq = dot(p, p);

        // If sample falls outside twist circle, return original pixel
        if (rSq > maxRadius * maxRadius || maxRadius <= 0.0) {
            finalColor = texture(uTexture, vTextureCoord);
            return;
        }

        float r = sqrt(rSq);
        float radialFactor = 1.0 - (r / maxRadius);
        float twistAmount = radialFactor * radialFactor * radialFactor; // Cubic falloff

        float preliminaryTwist = -uAmount;
        float twistSetting = (preliminaryTwist * abs(preliminaryTwist)) / 100.0;
        float localTwist = twistAmount * twistSetting;

        float c = cos(localTwist);
        float s = sin(localTwist);
        mat2 rot = mat2(c, -s, s, c);
        vec2 rotatedP = rot * p;

        vec2 sourcePx = center + rotatedP;
        vec2 sourceUv = sourcePx * uInputSize.zw;

        finalColor = texture(uTexture, sourceUv);
    }
`,ei={label:`Twist`,icon:`🌀`,params:[{key:`amount`,label:`Amount`,min:-100,max:100,step:1,default:Yr,centerTick:!0},{key:`radiusPercentage`,label:`Radius Percentage`,min:0,max:100,step:1,default:Xr},{key:`center`,label:`Center`,kind:`xy`,minX:0,maxX:100,minY:0,maxY:100,step:1,default:Zr,defaultY:Qr,yDown:!0}],filter:e=>G($r,{uCenter:{value:[e.centerX/100,e.centerY/100],type:`vec2<f32>`},uAmount:{value:e.amount,type:`f32`},uRadiusPercentage:{value:e.radiusPercentage,type:`f32`}},0),isNoop:e=>e.amount===0},ti=n({default:()=>ii}),ni=40,ri=`
	in vec2 vTextureCoord;
	uniform sampler2D uTexture;
	out vec4 finalColor;

	uniform vec2 uCenter;
	uniform float uStrength;
	uniform float uAspect;

	void main()
	{
		vec2 p = (vTextureCoord - uCenter) * vec2(uAspect, 1.0);
		float r2 = dot(p, p);
		float f = 1.0 + uStrength * r2;
		vec2 s = uCenter + f * p / vec2(uAspect, 1.0);
		finalColor = texture(uTexture, s);
	}
`,ii={label:`Warp`,icon:`🌊`,params:[{key:`strength`,label:`Strength`,min:-100,max:100,step:1,default:ni,centerTick:!0},{key:`center`,label:`Center`,kind:`xy`,minX:0,maxX:100,minY:0,maxY:100,step:1,default:50,defaultY:50,yDown:!0}],filter:e=>G(ri,{uCenter:{value:[e.centerX/100,e.centerY/100],type:`vec2<f32>`},uStrength:{value:e.strength*.004,type:`f32`},uAspect:{value:W(),type:`f32`}},0),isNoop:e=>e.strength===0},ai=n({default:()=>ci}),oi=25,si=`
    precision highp float;

    varying vec2 vTextureCoord;
    uniform vec4 uInputSize;
    uniform sampler2D uTexture;

    uniform float uAmount;
    uniform float uMonochrome;
    uniform float uSeed;
    uniform float uLinkAlpha;

    // Dave Hoskins "Hash without Sine" (GLSL ES 100 compatible)
    vec3 hash33(vec2 p)
    {
        vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
        p3 += dot(p3, p3.yxz + 33.33);
        return fract((p3.xxy + p3.yzz) * p3.zyx);
    }

    void main()
    {
        vec4 c = texture2D(uTexture, vTextureCoord);
        vec2 px = floor(vTextureCoord * uInputSize.xy);

        // Sample independent noise per pixel in range [-0.5, 0.5]
        vec3 rnd = hash33(px + vec2(uSeed, uSeed * 1.37)) - 0.5;
        vec3 noise = mix(rnd, vec3(rnd.x), uMonochrome);

        if (uLinkAlpha > 0.5)
        {
            // --- LINKED TO ALPHA ---
            // Only apply noise to pixels that already have non-zero alpha
            if (c.a <= 0.0)
            {
                gl_FragColor = vec4(0.0);
                return;
            }

            vec3 straight = c.rgb / c.a;
            float gray = dot(straight, vec3(0.299, 0.587, 0.114));
            vec3 baseColor = mix(straight, vec3(gray), uMonochrome);

            vec3 noisyColor = clamp(baseColor + noise * uAmount, 0.0, 1.0);
            gl_FragColor = vec4(noisyColor * c.a, c.a);
        }
        else
        {
            // --- UNLINKED ---
            // Apply noise everywhere, including transparent areas
            if (c.a <= 0.0)
            {
                // On transparent pixels, generate standalone noise grain scaled by uAmount
                vec3 grainColor = clamp(vec3(0.5) + noise, 0.0, 1.0);
                float grainAlpha = uAmount;
                gl_FragColor = vec4(grainColor * grainAlpha, grainAlpha);
            }
            else
            {
                // On existing artwork pixels, apply noise normally
                vec3 straight = c.rgb / c.a;
                float gray = dot(straight, vec3(0.299, 0.587, 0.114));
                vec3 baseColor = mix(straight, vec3(gray), uMonochrome);

                vec3 noisyColor = clamp(baseColor + noise * uAmount, 0.0, 1.0);
                float outAlpha = max(c.a, uAmount);
                gl_FragColor = vec4(noisyColor * outAlpha, outAlpha);
            }
        }
    }
`,ci={label:`Add Noise`,icon:`🌫`,params:[{key:`amount`,label:`Amount`,min:0,max:100,step:1,default:oi},{key:`monochrome`,label:`Monochrome`,min:0,max:100,step:1,default:0},{key:`seed`,label:`Seed`,min:0,max:1e3,step:1,default:123},{key:`linkAlpha`,label:`Link to alpha`,min:0,max:1,step:1,default:1,kind:`checkbox`}],filter:e=>G(si,{uAmount:{value:e.amount*.01,type:`f32`},uMonochrome:{value:e.monochrome/100,type:`f32`},uSeed:{value:e.seed,type:`f32`},uLinkAlpha:{value:+!!e.linkAlpha,type:`f32`}},0),isNoop:e=>e.amount<=0},li=n({default:()=>hi}),ui=10,di=50,fi=3,Y=6,pi=120,mi=`#version 300 es
precision highp float;

in vec2 vTextureCoord;
out vec4 fragColor;

uniform sampler2D uTexture;
uniform vec4 uInputSize;
uniform float uRadius;
uniform float uPercentile;

void main()
{
    vec2 texel = uInputSize.zw;

    // Exact half-pixel offsets anchoring bounds to outer pixel centers
    vec2 minUV = 0.5 * texel;
    vec2 maxUV = vec2(1.0) - 0.5 * texel;

    vec2 uv = clamp(vTextureCoord, minUV, maxUV);

    if (uRadius <= 0.0)
    {
        fragColor = texture(uTexture, uv);
        return;
    }

    int r = int(clamp(floor(uRadius + 0.5), 1.0, float(${Y})));
    int rSq = r * r;

    vec4 samples[${pi}];
    int totalSamples = 0;

    // Isotropic circular sampling window
    for (int dy = -${Y}; dy <= ${Y}; dy++)
    {
        if (dy < -r || dy > r) continue;

        for (int dx = -${Y}; dx <= ${Y}; dx++)
        {
            if (dx < -r || dx > r) continue;

            if ((dx * dx + dy * dy) > rSq) continue;

            // Clamping out-of-bounds coordinates duplicates the outermost image edge pixels
            vec2 sampleUV = clamp(uv + vec2(float(dx), float(dy)) * texel, minUV, maxUV);
            samples[totalSamples] = texture(uTexture, sampleUV);
            totalSamples++;
        }
    }

    if (totalSamples == 0)
    {
        fragColor = texture(uTexture, uv);
        return;
    }

    // Hi-Lo (Binary Search) median over cached samples
    float targetIndex = floor(clamp(uPercentile, 0.0, 1.0) * float(totalSamples - 1));
    float targetThreshold = targetIndex + 0.5;

    vec4 lo = vec4(0.0);
    vec4 hi = vec4(1.0);

    for (int stepIdx = 0; stepIdx < 8; stepIdx++)
    {
        vec4 mid = (lo + hi) * 0.5;
        vec4 count = vec4(0.0);

        for (int i = 0; i < ${pi}; i++)
        {
            if (i >= totalSamples) break;
            count += step(samples[i], mid);
        }

        vec4 ge = step(vec4(targetThreshold), count);
        hi = mix(hi, mid, ge);
        lo = mix(mid, lo, ge);
    }

    fragColor = (lo + hi) * 0.5;
}
`,hi={label:`Median`,icon:`🧂`,params:[{key:`radius`,label:`Radius`,min:1,max:100,step:1,default:ui},{key:`percentile`,label:`Percentile`,min:0,max:100,step:1,default:di},{key:`quality`,label:`Quality`,min:1,max:5,step:1,default:fi}],filter:e=>{let t=Math.max(0,Math.round(e.radius)),n=(e.percentile??di)/100,r=Math.max(1,Math.min(5,e.quality??fi));if(t<=0)return[];let i=Math.min(Y,1+r);if(t<=i)return G(mi,{uRadius:{value:t,type:`f32`},uPercentile:{value:n,type:`f32`}},0);let a=Math.max(r,Math.ceil(t/i)),o=Math.min(i,Math.max(1,Math.round(t/a))),s=t>20?.5:1,c=[];for(let e=0;e<a;e++){let e=G(mi,{uRadius:{value:o,type:`f32`},uPercentile:{value:n,type:`f32`}},0);s<1&&(e.resolution=s),c.push(e)}return c},isNoop:e=>e.radius<=0},gi=n({default:()=>bi}),_i=40,vi=12,yi=`
	in vec2 vTextureCoord;
	uniform highp vec4 uInputSize;
	uniform sampler2D uTexture;
	out vec4 finalColor;

	uniform float uAmount;
	uniform float uThreshold;

	float lum(vec4 c)
	{
		return dot(c.rgb, vec3(0.299, 0.587, 0.114));
	}

	void main()
	{
		vec2 texel = uInputSize.zw;
		vec4 center = texture(uTexture, vTextureCoord);
		float cl = lum(center);

		float w = 0.0;
		vec4 acc = vec4(0.0);
		for (int gy = -1; gy <= 1; gy++)
		{
			for (int gx = -1; gx <= 1; gx++)
			{
				if (gx == 0 && gy == 0) continue;
				vec2 off = vec2(float(gx), float(gy)) * texel;
				vec4 c = texture(uTexture, clamp(vTextureCoord + off, 0.0, 1.0));
				float d = abs(lum(c) - cl);
				if (d < uThreshold)
				{
					acc += c;
					w += 1.0;
				}
			}
		}
		vec4 smooth = (center + acc) / (1.0 + w);
		finalColor = mix(center, smooth, uAmount);
	}
`,bi={label:`Reduce Noise`,icon:`🧹`,params:[{key:`amount`,label:`Amount`,min:0,max:100,step:1,default:_i},{key:`threshold`,label:`Threshold`,min:0,max:100,step:1,default:vi}],filter:e=>G(yi,{uAmount:{value:e.amount/100,type:`f32`},uThreshold:{value:e.threshold*.004,type:`f32`}},1),isNoop:e=>e.amount<=0},xi=n({default:()=>wi}),Si=45,Ci=`
	in vec2 vTextureCoord;
	out vec4 finalColor;

	uniform sampler2D uTexture;
	uniform highp vec4 uInputSize;
	uniform float uDepth;
	uniform float uAngle;

	void main()
	{
		vec4 c = texture(uTexture, vTextureCoord);
		if (c.a < 0.01)
		{
			finalColor = c;
			return;
		}

		vec2 px = uInputSize.zw;
		float aR = texture(uTexture, vTextureCoord + vec2(px.x, 0.0)).a;
		float aL = texture(uTexture, vTextureCoord - vec2(px.x, 0.0)).a;
		float aU = texture(uTexture, vTextureCoord + vec2(0.0, px.y)).a;
		float aD = texture(uTexture, vTextureCoord - vec2(0.0, px.y)).a;

		float dx = aR - aL;
		float dy = aU - aD;

		// Light direction in radians.
		float rad = radians(uAngle);
		float lx = cos(rad);
		float ly = sin(rad);

		float lighting = (dx * lx + dy * ly) * uDepth;

		if (lighting > 0.0)
			c.rgb = clamp(c.rgb + lighting * vec3(1.0), 0.0, 1.0);
		else
			c.rgb = clamp(c.rgb + lighting * vec3(0.3, 0.3, 0.4), 0.0, 1.0);

		finalColor = c;
	}
`,wi={label:`Bevel`,icon:`🔲`,params:[{key:`depth`,label:`Depth`,min:0,max:100,step:1,default:20},{key:`angle`,label:`Light Angle`,min:0,max:360,step:1,default:Si,kind:`angle`}],filter:e=>G(Ci,{uDepth:{value:e.depth/100,type:`f32`},uAngle:{value:90+e.angle,type:`f32`}}),isNoop:e=>e.depth<=0},Ti=n({default:()=>Oi}),Ei=`
    precision highp float;
    in vec2 vTextureCoord;
    out vec4 finalColor;

    uniform sampler2D uTexture;
    uniform highp vec4 uInputSize;
    uniform highp vec4 uInputClamp;
    uniform vec3 uMatchColor;
    uniform float uTolerance;
    uniform float uDiagonal;

    const float EMPTY = 0.5 / 255.0;

    bool isEmpty(vec2 offset)
    {
        vec2 uv = vTextureCoord + offset * uInputSize.zw;
        // Outside the layer/canvas does not count as an edge.
        if (uv.x < uInputClamp.x || uv.y < uInputClamp.y ||
            uv.x > uInputClamp.z || uv.y > uInputClamp.w) return false;
        return texture(uTexture, uv).a <= EMPTY;
    }

    void main()
    {
        vec4 original = texture(uTexture, vTextureCoord);
        if (original.a <= EMPTY)
        {
            finalColor = original;
            return;
        }

        // Texture is premultiplied; compare straight colour like the bucket does.
        vec3 straight = original.rgb / original.a;
        vec3 diff = abs(straight - uMatchColor);
        bool matches = max(diff.r, max(diff.g, diff.b)) <= uTolerance + 0.0001;

        if (matches)
        {
            bool touchesEdge =
                isEmpty(vec2(1.0, 0.0)) || isEmpty(vec2(-1.0, 0.0)) ||
                isEmpty(vec2(0.0, 1.0)) || isEmpty(vec2(0.0, -1.0));
            if (!touchesEdge && uDiagonal > 0.5)
            {
                touchesEdge =
                    isEmpty(vec2(1.0, 1.0)) || isEmpty(vec2(-1.0, 1.0)) ||
                    isEmpty(vec2(1.0, -1.0)) || isEmpty(vec2(-1.0, -1.0));
            }
            if (touchesEdge)
            {
                finalColor = vec4(0.0);
                return;
            }
        }

        finalColor = original;
    }
`,Di=`
    precision highp float;
    in vec2 vTextureCoord;
    out vec4 finalColor;

    uniform sampler2D uTexture;
    uniform highp vec4 uInputSize;
    uniform highp vec4 uInputClamp;
    uniform float uRadius;
    uniform float uOffset;

    const int MAX_R = 51;
    const float EMPTY = 0.5 / 255.0;

    void main()
    {
        vec4 original = texture(uTexture, vTextureCoord);
        float radius = clamp(uRadius, 0.0, 25.0);
        float offset = clamp(uOffset, 0.0, 25.0);

        if ((radius < 0.5 && offset < 0.5) || original.a <= EMPTY)
        {
            finalColor = original;
            return;
        }

        vec2 px = uInputSize.zw;
        // Search out to offset + radius + 1: anything further from the edge is untouched.
        float limit = offset + radius + 1.0;
        float minDist = limit;

        for (int y = -MAX_R; y <= MAX_R; y++)
        {
            float fy = float(y);
            if (abs(fy) >= minDist) continue;

            for (int x = -MAX_R; x <= MAX_R; x++)
            {
                float fx = float(x);
                if (abs(fx) >= minDist) continue;

                float d = length(vec2(fx, fy));
                if (d >= minDist) continue;

                vec2 uv = vTextureCoord + vec2(fx, fy) * px;
                // Outside the layer/canvas does not count as an edge (like paint.net).
                if (uv.x < uInputClamp.x || uv.y < uInputClamp.y ||
                    uv.x > uInputClamp.z || uv.y > uInputClamp.w) continue;

                if (texture(uTexture, uv).a <= EMPTY)
                {
                    minDist = d;
                }
            }
        }

        // Inward offset: pixels within 'offset' of the edge are removed, which
        // moves the edge inward. Then a linear ramp over 'radius': the first kept
        // pixel gets 1/(r+1), pixels r+1 or more past the new edge keep full alpha.
        float factor = clamp((minDist - offset) / (radius + 1.0), 0.0, 1.0);

        // Texture is premultiplied, so scale colour and alpha together.
        finalColor = original * factor;
    }
`,Oi={label:`Feather`,icon:`🪶`,params:[{key:`radius`,label:`Feather Radius`,min:0,max:25,step:1,default:2},{key:`offset`,label:`Inward Offset`,min:0,max:25,step:1,default:0},{key:`colorMatch`,label:`Offset Only Matching Color`,kind:`checkbox`,default:0},{key:`matchColor`,label:`Match Color`,min:0,max:16777215,step:1,default:16777215,kind:`color`},{key:`tolerance`,label:`Tolerance (%)`,min:0,max:100,step:1,default:20}],filter:e=>{let t=e.radius??2,n=Math.round(e.offset??0);if(!(e.colorMatch??0)||n<=0)return G(Di,{uRadius:{value:t,type:`f32`},uOffset:{value:n,type:`f32`}});let r=Math.max(0,Math.floor(e.matchColor??16777215))&16777215,i=[(r>>16&255)/255,(r>>8&255)/255,(r&255)/255],a=Math.max(0,Math.min(100,e.tolerance??20))/100,o=[];for(let e=0;e<n;e++)o.push(G(Ei,{uMatchColor:{value:[i[0],i[1],i[2]],type:`vec3<f32>`},uTolerance:{value:a,type:`f32`},uDiagonal:{value:+(e%2==0),type:`f32`}}));return t>0&&o.push(G(Di,{uRadius:{value:t,type:`f32`},uOffset:{value:0,type:`f32`}})),o},isNoop:e=>(e.radius??2)<=0&&(e.offset??0)<=0},ki=n({default:()=>ji}),Ai=`
    in vec2 vTextureCoord;
    out vec4 finalColor;

    uniform sampler2D uTexture;
    uniform highp vec4 uInputSize;
    uniform float uWidth;
    uniform float uBlurRadius;
    uniform vec3 uColor;

    void main()
    {
        vec4 original = texture(uTexture, vTextureCoord);
        vec2 px = uInputSize.zw;
        
        float width = min(max(uWidth, 0.0), 20.0);
        float blur = min(max(uBlurRadius, 0.0), 20.0);
        float maxRadius = width + blur;

        float minDist = 1000.0;

        if (original.a > 0.05)
        {
            minDist = 0.0;
        }
        else if (maxRadius > 0.0)
        {
            int limit = int(ceil(maxRadius));

            // Erweiterter Suchbereich auf -40 bis 40, um Clipping bei maximalem Blur zu verhindern
            for (int x = -40; x <= 40; x++)
            {
                float fx = float(x);
                if (abs(fx) > float(limit)) continue;

                for (int y = -40; y <= 40; y++)
                {
                    float fy = float(y);
                    if (abs(fy) > float(limit)) continue;

                    vec2 off = vec2(fx, fy) * px;
                    vec2 sampleCoord = vTextureCoord + off;

                    if (sampleCoord.x >= 0.0 && sampleCoord.x <= 1.0 && sampleCoord.y >= 0.0 && sampleCoord.y <= 1.0)
                    {
                        float neighborAlpha = texture(uTexture, sampleCoord).a;
                        if (neighborAlpha > 0.05)
                        {
                            float dist = length(vec2(fx, fy));
                            minDist = min(minDist, dist);
                        }
                    }
                }
            }
        }

        // Hintergrund-Füllung und Blur-Halo
        vec4 background = vec4(0.0);
        if (minDist <= maxRadius)
        {
            float alpha = 1.0;
            
            if (minDist > width && blur > 0.0)
            {
                float t = (minDist - width) / blur;
                alpha = 1.0 - smoothstep(0.0, 1.0, t);
            }

            background = vec4(uColor * alpha, alpha);
        }

        // Saubere Komposition: Original im Vordergrund, Outline im Hintergrund
        finalColor = original + background * (1.0 - original.a);
    }
`,ji={label:`Outline`,icon:`⬜`,params:[{key:`width`,label:`Width`,min:1,max:20,step:1,default:3},{key:`color`,label:`Color`,min:0,max:16777215,step:1,default:0,kind:`color`},{key:`blurRadius`,label:`Blur radius`,min:0,max:20,step:1,default:0}],filter:e=>{let t=e.width??3,n=e.blurRadius??0,r=Math.max(0,Math.floor(e.color??0))&16777215,i=Math.ceil(t+n);return G(Ai,{uWidth:{value:t,type:`f32`},uBlurRadius:{value:n,type:`f32`},uColor:{value:[(r>>16&255)/255,(r>>8&255)/255,(r&255)/255],type:`vec3<f32>`}},i)},isNoop:e=>(e.width??0)<=0&&(e.blurRadius??0)<=0},Mi=n({default:()=>Pi}),Ni=`
    precision highp float;
    in vec2 vTextureCoord;
    out vec4 finalColor;

    uniform sampler2D uTexture;
    uniform highp vec4 uInputSize;
    uniform float uOffsetX;
    uniform float uOffsetY;
    uniform float uBlur;
    uniform vec3 uColor;
    uniform float uIntensity;

    void main()
    {
        vec4 original = texture(uTexture, vTextureCoord);
        vec2 px = uInputSize.zw;

        // Versatz für den Schatten anwenden
        vec2 samplePos = vTextureCoord - vec2(uOffsetX, uOffsetY) * px;
        
        float blurredA = 0.0;
        float count = 0.0;
        float r = min(uBlur, 20.0);
        int limitR = int(ceil(r));

        // Erwiterter Loop für sauberen Blur bis zu 20px
        for (int y = -20; y <= 20; y++)
        {
            if (abs(float(y)) > float(limitR)) continue;
            for (int x = -20; x <= 20; x++)
            {
                if (abs(float(x)) > float(limitR)) continue;

                vec2 off = vec2(float(x), float(y)) * px;
                blurredA += texture(uTexture, samplePos + off).a;
                count += 1.0;
            }
        }
        blurredA /= max(count, 1.0);

        float shadowA = blurredA * uIntensity;
        vec4 shadow = vec4(uColor * shadowA, shadowA);

        // Saubere Alpha-Komposition: Original im Vordergrund, Schatten im Hintergrund
        finalColor = original + shadow * (1.0 - original.a);
    }
`,Pi={label:`Drop Shadow`,icon:`⬛`,params:[{key:`offset`,label:`Offset`,kind:`xy`,minX:-50,maxX:50,minY:-50,maxY:50,step:1,default:4,defaultY:4,yDown:!0},{key:`blur`,label:`Blur Radius`,min:0,max:20,step:1,default:4},{key:`color`,label:`Color`,min:0,max:16777215,step:1,default:0,kind:`color`},{key:`intensity`,label:`Opacity`,min:0,max:255,step:1,default:128}],filter:e=>{let t=e.offsetX??4,n=e.offsetY??4,r=e.blur??4,i=Math.max(0,Math.floor(e.color??0))&16777215,a=Math.ceil(Math.max(Math.abs(t),Math.abs(n))+r);return G(Ni,{uOffsetX:{value:t,type:`f32`},uOffsetY:{value:n,type:`f32`},uBlur:{value:r,type:`f32`},uColor:{value:[(i>>16&255)/255,(i>>8&255)/255,(i&255)/255],type:`vec3<f32>`},uIntensity:{value:(e.intensity??128)/255,type:`f32`}},a)},isNoop:e=>(e.intensity??128)<=0},Fi=n({default:()=>Bi}),Ii=6,Li=10,Ri=10,zi=`
    precision highp float;

    varying vec2 vTextureCoord;
    uniform vec4 uInputSize;
    uniform sampler2D uTexture;

    uniform float uRadius;
    uniform float uBrightness;
    uniform float uContrast;

    // Multi-ring Gaussian sample disk
    vec4 getBlurred(vec2 uv, vec2 texel, float radius)
    {
        vec4 accum = texture2D(uTexture, uv);
        float total = 1.0;
        float rStep = max(radius * 0.4, 0.5);

        for (int i = 0; i < 8; i++)
        {
            float angle = float(i) * 0.78539816339; // PI / 4
            vec2 dir = vec2(cos(angle), sin(angle));

            // Inner Ring
            accum += texture2D(uTexture, uv + dir * rStep * texel) * 0.6;
            total += 0.6;

            // Outer Ring
            accum += texture2D(uTexture, uv + dir * rStep * 2.0 * texel) * 0.3;
            total += 0.3;
        }

        return accum / total;
    }

    void main()
    {
        vec4 src = texture2D(uTexture, vTextureCoord);

        if (src.a <= 0.0)
        {
            gl_FragColor = vec4(0.0);
            return;
        }

        // 1. Gaussian Blur Pass
        vec4 blurred = getBlurred(vTextureCoord, uInputSize.zw, uRadius);

        // Safely un-premultiply straight color
        vec3 srcRGB = src.rgb / src.a;
        vec3 blurRGB = blurred.a > 0.0 ? blurred.rgb / blurred.a : vec3(0.0);

        // 2. Brightness & Contrast Adjustment
        float cFactor = uContrast >= 0.0 ? (1.0 + uContrast * 2.0) : (1.0 + uContrast);
        vec3 adjustedGlow = clamp((blurRGB - 0.5) * cFactor + 0.5 + uBrightness, 0.0, 1.0);

        // 3. Screen Blend Op: 1.0 - (1.0 - Src) * (1.0 - Glow)
        vec3 screenRGB = 1.0 - (1.0 - srcRGB) * (1.0 - adjustedGlow);

        // Re-premultiply by original alpha
        gl_FragColor = vec4(screenRGB * src.a, src.a);
    }
`,Bi={label:`Glow`,icon:`💡`,params:[{key:`radius`,label:`Radius`,min:1,max:20,step:1,default:Ii},{key:`brightness`,label:`Brightness`,min:-100,max:100,step:1,default:Li,centerTick:!0},{key:`contrast`,label:`Contrast`,min:-100,max:100,step:1,default:Ri,centerTick:!0}],filter:e=>G(zi,{uRadius:{value:e.radius,type:`f32`},uBrightness:{value:e.brightness/100,type:`f32`},uContrast:{value:e.contrast/100,type:`f32`}},Math.ceil(e.radius)),isNoop:e=>e.radius<=0||e.brightness===0&&e.contrast===0},Vi=n({default:()=>Wi}),Hi=80,Ui=`
	in vec2 vTextureCoord;
	uniform sampler2D uTexture;
	out vec4 finalColor;

	uniform float uStrength;

	float redness(vec3 c)
	{
		return c.r - max(c.g, c.b);
	}

	void main()
	{
		vec4 c = texture(uTexture, vTextureCoord);
		float r = redness(c.rgb);
		float isRed = step(0.25, r) * step(c.r, 0.65);
		if (isRed > 0.5)
		{
			vec3 corrected = vec3(0.45, 0.40, 0.38) * c.r;
			vec3 target = mix(c.rgb, corrected, isRed * uStrength);
			float bright = dot(target, vec3(0.299, 0.587, 0.114));
			target *= mix(1.0, 0.55, uStrength);
			target = max(target, 0.0);
			finalColor = vec4(mix(c.rgb, target, uStrength), c.a);
		}
		else
		{
			finalColor = c;
		}
	}
`,Wi={label:`Red Eye Removal`,icon:`👁`,params:[{key:`strength`,label:`Strength`,min:0,max:100,step:1,default:Hi}],filter:e=>G(Ui,{uStrength:{value:e.strength/100,type:`f32`}},0),isNoop:e=>e.strength<=0},Gi=n({default:()=>Ji}),Ki=50,qi=`
	in vec2 vTextureCoord;
	uniform highp vec4 uInputSize;
	uniform sampler2D uTexture;
	out vec4 finalColor;

	uniform float uAmount;

	void main()
	{
		vec2 texel = uInputSize.zw;
		vec4 c = texture(uTexture, vTextureCoord);

		vec4 acc = vec4(0.0);
		acc += texture(uTexture, vTextureCoord + texel * vec2(-1.0, -1.0));
		acc += texture(uTexture, vTextureCoord + texel * vec2(0.0, -1.0));
		acc += texture(uTexture, vTextureCoord + texel * vec2(1.0, -1.0));
		acc += texture(uTexture, vTextureCoord + texel * vec2(-1.0, 0.0));
		acc += texture(uTexture, vTextureCoord + texel * vec2(1.0, 0.0));
		acc += texture(uTexture, vTextureCoord + texel * vec2(-1.0, 1.0));
		acc += texture(uTexture, vTextureCoord + texel * vec2(0.0, 1.0));
		acc += texture(uTexture, vTextureCoord + texel * vec2(1.0, 1.0));

		vec4 blurred = acc / 8.0;
		finalColor = max(c + (c - blurred) * uAmount, 0.0);
	}
`,Ji={label:`Sharpen`,icon:`💠`,params:[{key:`amount`,label:`Amount`,min:0,max:200,step:1,default:Ki}],filter:e=>G(qi,{uAmount:{value:e.amount*.02,type:`f32`}},1),isNoop:e=>e.amount<=0},Yi=n({default:()=>Qi}),Xi=40,Zi=`
	in vec2 vTextureCoord;
	uniform highp vec4 uInputSize;
	uniform sampler2D uTexture;
	out vec4 finalColor;

	uniform float uStrength;

	void main()
	{
		vec2 texel = uInputSize.zw;
		float r = 1.0 + uStrength * 2.0;
		vec4 c = texture(uTexture, vTextureCoord);

		vec4 acc = vec4(0.0);
		float total = 0.0;
		for (int y = -2; y <= 2; y++)
		{
			for (int x = -2; x <= 2; x++)
			{
				vec2 off = vec2(float(x), float(y)) * texel * r;
				float d = float(x * x + y * y);
				float w = exp(-d * 0.8);
				acc += texture(uTexture, clamp(vTextureCoord + off, 0.0, 1.0)) * w;
				total += w;
			}
		}
		vec4 smooth = acc / max(total, 1e-5);
		vec4 outC = mix(smooth, c, 0.35);
		float sl = dot(smooth.rgb, vec3(0.299, 0.587, 0.114));
		float cl = dot(c.rgb, vec3(0.299, 0.587, 0.114));
		outC.a = c.a;
		finalColor = mix(c, outC, uStrength);
	}
`,Qi={label:`Soften Portrait`,icon:`🛁`,params:[{key:`strength`,label:`Strength`,min:0,max:100,step:1,default:Xi}],filter:e=>G(Zi,{uStrength:{value:e.strength/100,type:`f32`}},3),isNoop:e=>e.strength<=0},$i=n({default:()=>ta}),ea=`
	in vec2 vTextureCoord;
	uniform sampler2D uTexture;
	out vec4 finalColor;

	uniform vec2 uCenter;
	uniform float uAspect;
	uniform float uAmount;
	uniform float uStart;
	uniform float uFalloff;

	void main()
	{
		vec4 c = texture(uTexture, vTextureCoord);
		if (c.a <= 0.0001)
		{
			finalColor = c;
			return;
		}

		// Circular distance in image-height units; corners of a centred
		// image are at r = 1.
		vec2 d = (vTextureCoord - uCenter) * vec2(uAspect, 1.0);
		float halfDiag = 0.5 * sqrt(uAspect * uAspect + 1.0);
		float r = length(d) / halfDiag;

		float ramp = clamp((r - uStart) / max(1.0 - uStart, 0.0001), 0.0, 1.0);
		float gain = 1.0 + uAmount * pow(ramp, uFalloff);

		// Premultiplied → straight → linear, apply gain, and back.
		vec3 straight = c.rgb / c.a;
		vec3 lin = pow(straight, vec3(2.2)) * gain;
		vec3 outRgb = pow(clamp(lin, 0.0, 1.0), vec3(1.0 / 2.2));
		finalColor = vec4(outRgb * c.a, c.a);
	}
`,ta={label:`Vignette Removal`,icon:`🔆`,params:[{key:`amount`,label:`Amount`,min:0,max:100,step:1,default:40},{key:`start`,label:`Start Radius (%)`,min:0,max:90,step:1,default:25},{key:`falloff`,label:`Falloff`,min:.5,max:4,step:.1,default:2},{key:`center`,label:`Center`,kind:`xy`,minX:0,maxX:100,minY:0,maxY:100,step:1,default:50,defaultY:50,yDown:!0}],filter:e=>G(ea,{uCenter:{value:[(e.centerX??50)/100,(e.centerY??50)/100],type:`vec2<f32>`},uAspect:{value:W(),type:`f32`},uAmount:{value:(e.amount??40)/100*2,type:`f32`},uStart:{value:(e.start??25)/100,type:`f32`},uFalloff:{value:e.falloff??2,type:`f32`}},0),isNoop:e=>(e.amount??40)<=0},na=n({default:()=>sa}),ra=250,ia=50,aa=0,oa=`
    precision highp float;

    varying vec2 vTextureCoord;
    uniform vec4 uInputSize;

    uniform float uScale;
    uniform float uPower;
    uniform float uSeed;

    // Quintic interpolation curve (Paint.NET standard)
    vec2 fade(vec2 t)
    {
        return t * t * t * (t * (t * 6.0 - 15.0) + 10.0);
    }

    // 8 discrete gradient directions matching Paint.NET's permutation table
    vec2 getGradient(vec2 p, float octaveSeed)
    {
        // Safe integer wrapping (mod 256) without float precision loss
        vec2 ip = mod(mod(p, 256.0) + 256.0, 256.0);
        float h = fract(sin(dot(ip, vec2(127.1, 311.7)) + octaveSeed) * 43758.5453123);
        
        // Snap to 8 exact directional angles (PI / 4 steps)
        float angle = floor(h * 8.0) * 0.78539816339;
        return vec2(cos(angle), sin(angle));
    }

    // Classic 2D Perlin noise without edge artifacts
    float perlinNoise(vec2 p, float octaveSeed)
    {
        vec2 i = floor(p);
        vec2 f = fract(p);

        vec2 g00 = getGradient(i + vec2(0.0, 0.0), octaveSeed);
        vec2 g10 = getGradient(i + vec2(1.0, 0.0), octaveSeed);
        vec2 g01 = getGradient(i + vec2(0.0, 1.0), octaveSeed);
        vec2 g11 = getGradient(i + vec2(1.0, 1.0), octaveSeed);

        float n00 = dot(g00, f - vec2(0.0, 0.0));
        float n10 = dot(g10, f - vec2(1.0, 0.0));
        float n01 = dot(g01, f - vec2(0.0, 1.0));
        float n11 = dot(g11, f - vec2(1.0, 1.0));

        vec2 u = fade(f);

        return mix(mix(n00, n10, u.x), mix(n01, n11, u.x), u.y);
    }

    void main()
    {
        // Centered coordinate space: dx = 2*X - Width, dy = 2*Y - Height
        vec2 canvasPos = vTextureCoord * uInputSize.xy;
        vec2 d = 2.0 * canvasPos - uInputSize.xy;

        float val = 0.0;
        float mult = 1.0;
        float div = max(uScale, 1.0);

        for (int i = 0; i < 12; i++)
        {
            if (mult <= 0.03 || div <= 0.0)
            {
                break;
            }

            // High-precision division without 65536.0 offset
            vec2 dr = d / div;

            // Seed per octave (matches Pinta byte-xor variation)
            float octaveSeed = uSeed + float(i) * 17.13;

            float noise = perlinNoise(dr, octaveSeed);

            val += noise * mult;
            div /= 2.0;
            mult *= uPower;
        }

        // Map noise range [-1, 1] -> [0, 1]
        float t = clamp((val + 1.0) * 0.5, 0.0, 1.0);

        // Sky Blue / White cloud gradient mapping
        vec3 colBg = vec3(1.0, 1.0, 1.0);
        vec3 colFg = vec3(0.0, 0.4, 0.8);
        vec3 finalCol = mix(colBg, colFg, t);

        gl_FragColor = vec4(finalCol, 1.0);
    }
`,sa={label:`Clouds`,icon:`☁️`,params:[{key:`scale`,label:`Scale`,min:2,max:1e3,step:1,default:ra},{key:`power`,label:`Power`,min:0,max:100,step:1,default:ia},{key:`seed`,label:`Seed`,min:0,max:255,step:1,default:aa}],filter:e=>G(oa,{uScale:{value:e.scale,type:`f32`},uPower:{value:e.power/100,type:`f32`},uSeed:{value:e.seed,type:`f32`}},0),isNoop:()=>!1},ca=n({default:()=>fa}),la=8,ua=123,da=`
	in vec2 vTextureCoord;
	out vec4 finalColor;
${sn}

	uniform float uScale;
	uniform float uSeed;

	vec3 ramp(float t)
	{
		vec3 blue = vec3(0.05, 0.05, 0.45);
		vec3 mid = vec3(0.9, 0.45, 0.05);
		vec3 yellow = vec3(1.0, 0.95, 0.6);
		vec3 c = mix(blue, mid, smoothstep(0.0, 0.5, t));
		c = mix(c, yellow, smoothstep(0.5, 1.0, t));
		return c;
	}

	void main()
	{
		vec2 p = vTextureCoord * uScale + vec2(uSeed * 0.03, 0.0);
		vec2 q = p + vec2(fbm(p), fbm(p + vec2(5.2, 1.3)));
		float n = fbm(q);
		float rise = 1.0 - vTextureCoord.y;
		float t = clamp(n * 1.2 + rise * 0.55 - 0.15, 0.0, 1.0);
		finalColor = vec4(ramp(t), 1.0);
	}
`,fa={label:`Flames`,icon:`🔥`,params:[{key:`scale`,label:`Scale`,min:1,max:40,step:1,default:la},{key:`seed`,label:`Seed`,min:0,max:1e3,step:1,default:ua}],filter:e=>G(da,{uScale:{value:e.scale,type:`f32`},uSeed:{value:e.seed,type:`f32`}},0),isNoop:()=>!1},pa=n({default:()=>ya}),ma=64,ha=1,ga=50,_a=50,va=`
	in vec2 vTextureCoord;
	out vec4 finalColor;

	uniform float uIterations;
	uniform float uZoom;
	uniform vec2 uCenter;
	uniform float uAspect;

	void main()
	{
		vec2 p = (vTextureCoord - vec2(0.5)) * vec2(uAspect, 1.0) / uZoom + uCenter;
		vec2 z = p;
		const vec2 c = vec2(-0.8, 0.156);
		int iters = 0;
		for (int i = 0; i < 150; i++)
		{
			if (dot(z, z) > 4.0) break;
			z = vec2(z.x * z.x - z.y * z.y, 2.0 * z.x * z.y) + c;
			iters = i + 1;
		}
		float t = clamp(float(iters) / uIterations, 0.0, 1.0);
		vec3 col = mix(vec3(0.02, 0.02, 0.08), vec3(0.95, 0.55, 0.15), sqrt(t));
		col = mix(col, vec3(0.2, 0.0, 0.55), t * t);
		finalColor = vec4(col, 1.0);
	}
`,ya={label:`Julia Fractal`,icon:`🌀`,params:[{key:`iterations`,label:`Iterations`,min:1,max:150,step:1,default:ma},{key:`zoom`,label:`Zoom`,min:1,max:200,step:1,default:ha},{key:`center`,label:`Center`,kind:`xy`,minX:-100,maxX:100,minY:-100,maxY:100,step:1,default:ga,defaultY:_a}],filter:e=>G(va,{uIterations:{value:e.iterations,type:`f32`},uZoom:{value:e.zoom,type:`f32`},uCenter:{value:[e.centerX/100,e.centerY/100],type:`vec2<f32>`},uAspect:{value:W(),type:`f32`}},0),isNoop:e=>e.iterations<=1},ba=n({default:()=>Ea}),xa=1,Sa=2,Ca=10,wa=0,Ta=`
    precision highp float;

    varying vec2 vTextureCoord;
    uniform vec4 uInputSize;

    uniform float uFactor;
    uniform float uQuality;
    uniform float uZoom;
    uniform float uAngle;
    uniform vec2 uOffset;
    uniform float uInvert;

    // Smooth escape-time calculation with bailout radius 100,000 (Paint.NET standard)
    float calcMandelbrot(vec2 c)
    {
        vec2 z = vec2(0.0);
        float iter = 0.0;
        
        for (int i = 0; i < 256; i++)
        {
            if (dot(z, z) > 100000.0)
            {
                break;
            }
            z = vec2(z.x * z.x - z.y * z.y, 2.0 * z.x * z.y) + c;
            iter += 1.0;
        }

        if (iter >= 256.0)
        {
            return -1.0; // Inside set
        }

        // Renormalized continuous potential (eliminates color banding)
        float log_zn = log(dot(z, z)) / 2.0;
        float nu = log(log_zn / 0.69314718056) / 0.69314718056;
        return iter + 1.0 - nu;
    }

    // Paint.NET "Electric" preset color mapping
    vec3 getColor(float m, float factor)
    {
        if (m < 0.0)
        {
            return vec3(0.0); // Interior pure black
        }

        float c = clamp(64.0 + factor * m * 8.0, 0.0, 1023.0) / 1023.0;
        
        // Multi-stop electric gradient cyclic map
        vec3 col = 0.5 + 0.5 * cos(6.28318 * (vec3(1.0, 1.0, 1.0) * c + vec3(0.0, 0.33, 0.67)));
        return col;
    }

    void main()
    {
        // Paint.NET coordinate setup: (2*X - Width) / Height
        vec2 canvasPos = vTextureCoord * uInputSize.xy;
        vec2 baseUV = (2.0 * canvasPos - uInputSize.xy) / uInputSize.y;

        // Rotation matrix
        float rad = uAngle * 0.01745329251; // Degrees to radians
        mat2 rot = mat2(cos(rad), sin(rad), -sin(rad), cos(rad));

        float effectiveZoom = 1.0 + 20.0 * (uZoom / 100.0);
        vec2 offsetBasis = vec2(-0.7, -0.29) + uOffset;

        vec3 colorAcc = vec3(0.0);
        float samples = uQuality > 1.0 ? 4.0 : 1.0;

        // 2x2 Sub-pixel Anti-Aliasing grid if Quality > 1
        for (int sx = 0; sx < 2; sx++)
        {
            for (int sy = 0; sy < 2; sy++)
            {
                if (samples == 1.0 && (sx > 0 || sy > 0)) continue;

                vec2 subOffset = samples > 1.0 
                    ? (vec2(float(sx), float(sy)) - 0.5) * (1.0 / uInputSize.y) 
                    : vec2(0.0);

                vec2 rel = baseUV + subOffset;
                vec2 rotatedRel = rot * rel;
                vec2 c = (rotatedRel / effectiveZoom) + offsetBasis;

                float m = calcMandelbrot(c);
                colorAcc += getColor(m, uFactor);
            }
        }

        vec3 finalCol = colorAcc / samples;

        // Apply color inversion if enabled
        if (uInvert > 0.5)
        {
            finalCol = vec3(1.0) - finalCol;
        }

        gl_FragColor = vec4(finalCol, 1.0);
    }
`,Ea={label:`Mandelbrot Fractal`,icon:`🪸`,params:[{key:`offset`,label:`Offset`,kind:`xy`,minX:-2,maxX:2,minY:-2,maxY:2,step:.01,default:0,defaultY:0},{key:`zoom`,label:`Zoom`,min:0,max:100,step:.5,default:Ca},{key:`angle`,label:`Angle`,min:0,max:360,step:1,default:wa,kind:`angle`},{key:`factor`,label:`Factor`,min:1,max:10,step:1,default:xa},{key:`quality`,label:`Quality`,min:1,max:2,step:1,default:Sa},{key:`invertColors`,label:`Invert Colors`,kind:`checkbox`,min:0,max:1,step:1,default:0}],filter:e=>G(Ta,{uFactor:{value:e.factor,type:`f32`},uQuality:{value:e.quality,type:`f32`},uZoom:{value:e.zoom,type:`f32`},uAngle:{value:e.angle,type:`f32`},uOffset:{value:[e.offsetX??0,e.offsetY??0],type:`vec2<f32>`},uInvert:{value:+!!e.invertColors,type:`f32`}},0),isNoop:()=>!1},Da=n({default:()=>ja}),Oa=4,ka=123,Aa=`
	in vec2 vTextureCoord;
	out vec4 finalColor;
${sn}

	uniform float uScale;
	uniform float uSeed;

	void main()
	{
		vec2 warp = vTextureCoord * (uScale * 3.0) + vec2(uSeed * 0.05, 0.0);
		vec2 off = vec2(fbm(warp), fbm(warp + vec2(6.3, 4.1))) - 0.5;
		vec2 q = vTextureCoord + off * (0.35 / uScale);
		float n = fbm(q * uScale + vec2(uSeed * 0.05, 0.0));
		vec3 col = vec3(0.45) + n * vec3(0.0, 0.15, 0.3);
		finalColor = vec4(col * (0.6 + 0.4 * n), 1.0);
	}
`,ja={label:`Turbulence`,icon:`🌪`,params:[{key:`scale`,label:`Scale`,min:1,max:40,step:1,default:Oa},{key:`seed`,label:`Seed`,min:0,max:1e3,step:1,default:ka}],filter:e=>G(Aa,{uScale:{value:e.scale,type:`f32`},uSeed:{value:e.seed,type:`f32`}},0),isNoop:e=>e.scale<=1},Ma=n({default:()=>Ia}),Na=`
	in vec2 vTextureCoord;
	uniform sampler2D uTexture;
	uniform vec3 uLumWeights;
	out vec4 finalColor;

	void main()
	{
		vec4 c = texture(uTexture, vTextureCoord);
		vec3 rgb = c.a > 0.0001 ? c.rgb / c.a : vec3(1.0);
		float lum = dot(rgb, uLumWeights);
		finalColor = vec4(lum, lum, 0.0, c.a);
	}
`,Pa=`
	in vec2 vTextureCoord;
	uniform sampler2D uTexture;
	uniform highp vec4 uInputSize;
	uniform highp vec4 uInputClamp;
	uniform vec2 uDir;
	uniform float uRadius;
	out vec4 finalColor;

	const int MAX_R = 96;

	void main()
	{
		vec4 center = texture(uTexture, vTextureCoord);
		float sigma = max(uRadius * 0.5, 0.5);
		float sum = 0.0;
		float wsum = 0.0;
		for (int i = -MAX_R; i <= MAX_R; i++)
		{
			float fi = float(i);
			if (abs(fi) > uRadius) continue;
			// Clamp to the layer so the border does not pull the mean down.
			vec2 uv = clamp(vTextureCoord + uDir * fi * uInputSize.zw, uInputClamp.xy, uInputClamp.zw);
			float w = exp(-(fi * fi) / (2.0 * sigma * sigma));
			sum += texture(uTexture, uv).g * w;
			wsum += w;
		}
		finalColor = vec4(center.r, sum / wsum, 0.0, center.a);
	}
`,Fa=`
	in vec2 vTextureCoord;
	uniform sampler2D uTexture;
	uniform float uOffset;
	uniform float uContrast;
	uniform float uHardness;
	uniform float uInvert;
	out vec4 finalColor;

	void main()
	{
		vec4 c = texture(uTexture, vTextureCoord);
		float lum = c.r;
		float mean = c.g;
		// Below the (slightly lowered) local mean = ink.
		float d = lum - mean * (1.0 - uOffset);
		float v = clamp(0.5 + d * uContrast, 0.0, 1.0);
		// Hardness 1 → 1-bit; lower values keep a soft transition.
		float edge = mix(0.5, 0.002, uHardness);
		v = smoothstep(0.5 - edge, 0.5 + edge, v);
		if (uInvert > 0.5) v = 1.0 - v;
		finalColor = vec4(vec3(v) * c.a, c.a);
	}
`,Ia={label:`Adaptive Black & White`,icon:`◐`,params:[{key:`radius`,label:`Neighbourhood Radius`,min:2,max:96,step:1,default:20},{key:`offset`,label:`Threshold Offset (%)`,min:-30,max:50,step:1,default:8},{key:`contrast`,label:`Contrast`,min:1,max:100,step:1,default:25},{key:`hardness`,label:`Hardness (%)`,min:0,max:100,step:1,default:100},{key:`invert`,label:`Invert (white on black)`,kind:`checkbox`,default:0}],filter:e=>{let t=Math.max(1,Math.round(e.radius??20));return[G(Na,{uLumWeights:{value:[.2126,.7152,.0722],type:`vec3<f32>`}}),G(Pa,{uDir:{value:[1,0],type:`vec2<f32>`},uRadius:{value:t,type:`f32`}}),G(Pa,{uDir:{value:[0,1],type:`vec2<f32>`},uRadius:{value:t,type:`f32`}}),G(Fa,{uOffset:{value:(e.offset??8)/100,type:`f32`},uContrast:{value:(e.contrast??25)*.4,type:`f32`},uHardness:{value:(e.hardness??100)/100,type:`f32`},uInvert:{value:+!!e.invert,type:`f32`}})]},isNoop:()=>!1},X=null,La=1,Z=new Map;function Ra(){if(X)return X;let e=new Worker(new URL(``+new URL(`../workers/segment.worker-DdDa3xsd.js`,import.meta.url).href,``+import.meta.url),{type:`module`});return e.onmessage=e=>{let t=Z.get(e.data.id);t&&(Z.delete(e.data.id),e.data.error===void 0?t.resolve(new Uint8ClampedArray(e.data.pixels)):t.reject(Error(e.data.error)))},e.onerror=t=>{let n=Error(t.message||`Worker failed`);for(let e of Z.values())e.reject(n);Z.clear(),e.terminate(),X===e&&(X=null)},X=e,e}function za(){return new DOMException(`Aborted`,`AbortError`)}function Ba(e,t,n,r){return r.aborted?Promise.reject(za()):new Promise((i,a)=>{let o=La++,s=Ra(),c=()=>{if(Z.has(o)){Z.delete(o);for(let e of Z.values())e.reject(za());Z.clear(),s.terminate(),X===s&&(X=null),a(za())}};r.addEventListener(`abort`,c,{once:!0}),Z.set(o,{resolve:e=>{r.removeEventListener(`abort`,c),i(e)},reject:e=>{r.removeEventListener(`abort`,c),a(e)}});let l=t.pixels.slice().buffer,u={id:o,algorithm:e,pixels:l,width:t.width,height:t.height,settings:{...n}};s.postMessage(u,[l])})}var Va=n({default:()=>Ha}),Ha={label:`Document Shadow Removal`,icon:`📃`,params:[{key:`dilateRadius`,label:`Text Erase Radius (dilate)`,min:0,max:15,step:1,default:3},{key:`medianRadius`,label:`Background Radius (median)`,min:1,max:40,step:1,default:10},{key:`normalize`,label:`Normalize contrast`,kind:`checkbox`,default:1}],filter:()=>[],isNoop:()=>!1,compute:(e,t,n)=>Ba(`docShadow`,e,t,n)},Ua=n({default:()=>Wa}),Wa={label:`Graph Segmentation (Felzenszwalb)`,icon:`🧩`,params:[{key:`k`,label:`Scale (k)`,min:10,max:3e3,step:10,default:300},{key:`sigma`,label:`Smoothing (σ)`,min:0,max:3,step:.1,default:.8},{key:`minSize`,label:`Min Segment Size (px)`,min:0,max:5e3,step:10,default:50},{key:`mergeThin`,label:`Merge thin edge slivers`,kind:`checkbox`,default:1},{key:`output`,label:`Output`,kind:`select`,default:0,options:[{value:0,label:`Mean colour`},{value:1,label:`Random colours`},{value:2,label:`Mean colour + outlines`},{value:3,label:`Outlines on image`}]},{key:`boundaryColor`,label:`Outline Colour`,kind:`color`,default:16726832}],filter:()=>[],isNoop:()=>!1,compute:(e,t,n)=>Ba(`felzenszwalb`,e,t,n)},Ga=n({default:()=>Ka}),Ka={label:`Fuzzy C-Means Segmentation`,icon:`◑`,params:[{key:`clusters`,label:`Clusters`,min:2,max:8,step:1,default:2},{key:`noise`,label:`Noise Suppression`,min:0,max:100,step:1,default:50},{key:`smoothing`,label:`Markov Smoothing`,min:0,max:100,step:1,default:40},{key:`fuzziness`,label:`Fuzziness (m)`,min:1.1,max:4,step:.1,default:2},{key:`output`,label:`Output`,kind:`select`,default:0,options:[{value:0,label:`Even steps (black → white)`},{value:1,label:`Cluster brightness`},{value:2,label:`Mean colour`}]}],filter:()=>[],isNoop:()=>!1,compute:(e,t,n)=>Ba(`fuzzyCMeans`,e,t,n)},qa=n({default:()=>Ya}),Ja=`
	in vec2 vTextureCoord;
	out vec4 finalColor;

	uniform sampler2D uTexture;
	uniform float uThreshold;

${U}

	void main()
	{
		vec4 c = adjustSample(uTexture, vTextureCoord);
		if (c.a <= 0.0)
		{
			finalColor = vec4(0.0);
			return;
		}

		float i = luma(c.rgb) * 255.0;
		float v = i >= uThreshold ? 1.0 : 0.0;
		finalColor = adjustOutput(vec3(v), c.a);
	}
`,Ya={label:`Threshold`,icon:`◾`,params:[{key:`threshold`,label:`Threshold`,min:0,max:255,step:1,default:128,gradient:`linear-gradient(90deg, #000 0%, #fff 100%)`}],filter:e=>G(Ja,{uThreshold:{value:e.threshold,type:`f32`}}),isNoop:()=>!1},Xa=n({default:()=>$a}),Za=`#version 300 es
    precision highp float;

    in vec2 vTextureCoord;
    uniform sampler2D uTexture;
    uniform vec4 uInputSize;
    uniform float uBlurRadius;

    out vec4 finalColor;

    void main() {
        vec2 texel = uInputSize.zw;
        vec2 minUV = 0.5 * texel;
        vec2 maxUV = vec2(1.0) - 0.5 * texel;
        vec2 uv = clamp(vTextureCoord, minUV, maxUV);

        float r = max(0.0, uBlurRadius);
        if (r <= 0.0) {
            finalColor = texture(uTexture, uv);
            return;
        }

        vec4 acc = vec4(0.0);
        float totalWeight = 0.0;
        int ir = int(ceil(r));

        // Gaußscher Abtastkern für weiche, korrekte Übergänge
        for (int dy = -12; dy <= 12; dy++) {
            if (abs(dy) > ir) continue;
            for (int dx = -12; dx <= 12; dx++) {
                if (abs(dx) > ir) continue;

                float dist = sqrt(float(dx * dx + dy * dy));
                if (dist > r) continue;

                // Gauß-Formel für natürliche Weichzeichnung
                float sigma = max(0.5, r * 0.5);
                float weight = exp(-(dist * dist) / (2.0 * sigma * sigma));

                vec2 sampleUV = clamp(uv + vec2(float(dx), float(dy)) * texel, minUV, maxUV);
                acc += texture(uTexture, sampleUV) * weight;
                totalWeight += weight;
            }
        }

        finalColor = totalWeight > 0.0 ? acc / totalWeight : texture(uTexture, uv);
    }
`,Qa=`#version 300 es
    precision highp float;
    in vec2 vTextureCoord;
    uniform sampler2D uTexture;
    uniform vec4 uInputSize;
    
    uniform float uMode;     // 0 = Cosine (Paint.NET), 1 = Sobel
    uniform float uAngle;    // Nur für Cosine Mode
    uniform float uBlackBg;  // 1.0 = Schwarzer Hintergrund
    uniform float uBwOnly;   // 1.0 = Nur Schwarz-Weiß
    uniform float uRadius;   // Kanten-Radius

    out vec4 finalColor;

    float lum(vec3 c)
    {
        return dot(c, vec3(0.299, 0.587, 0.114));
    }

    void main()
    {
        vec2 texel = uInputSize.zw;

        vec2 minUV = 0.5 * texel;
        vec2 maxUV = vec2(1.0) - 0.5 * texel;
        vec2 uv = clamp(vTextureCoord, minUV, maxUV);

        vec4 src = texture(uTexture, uv);
        if (src.a <= 0.0001)
        {
            finalColor = vec4(0.0);
            return;
        }

        float r = max(1.0, floor(uRadius + 0.5));

        vec2 uv00 = clamp(uv + vec2(-r, -r) * texel, minUV, maxUV);
        vec2 uv01 = clamp(uv + vec2( 0.0, -r) * texel, minUV, maxUV);
        vec2 uv02 = clamp(uv + vec2( r, -r) * texel, minUV, maxUV);

        vec2 uv10 = clamp(uv + vec2(-r,  0.0) * texel, minUV, maxUV);
        vec2 uv12 = clamp(uv + vec2( r,  0.0) * texel, minUV, maxUV);

        vec2 uv20 = clamp(uv + vec2(-r,  r) * texel, minUV, maxUV);
        vec2 uv21 = clamp(uv + vec2( 0.0,  r) * texel, minUV, maxUV);
        vec2 uv22 = clamp(uv + vec2( r,  r) * texel, minUV, maxUV);

        vec3 c00 = texture(uTexture, uv00).rgb;
        vec3 c01 = texture(uTexture, uv01).rgb;
        vec3 c02 = texture(uTexture, uv02).rgb;
        vec3 c10 = texture(uTexture, uv10).rgb;
        vec3 c12 = texture(uTexture, uv12).rgb;
        vec3 c20 = texture(uTexture, uv20).rgb;
        vec3 c21 = texture(uTexture, uv21).rgb;
        vec3 c22 = texture(uTexture, uv22).rgb;

        vec3 result = vec3(0.5);

        if (uMode < 0.5)
        {
            float angleRad = uAngle * 0.017453292519943295;
            const float DELTA = 0.7853981633974483;

            float w00 = cos(angleRad + DELTA);
            float w01 = cos(angleRad + 2.0 * DELTA);
            float w02 = cos(angleRad + 3.0 * DELTA);
            float w10 = cos(angleRad);
            float w12 = cos(angleRad + 4.0 * DELTA);
            float w20 = cos(angleRad - DELTA);
            float w21 = cos(angleRad - 2.0 * DELTA);
            float w22 = cos(angleRad - 3.0 * DELTA);

            vec3 acc = vec3(0.0);
            acc += c00 * w00 + c01 * w01 + c02 * w02;
            acc += c10 * w10             + c12 * w12;
            acc += c20 * w20 + c21 * w21 + c22 * w22;

            if (uBlackBg > 0.5)
            {
                result = abs(acc);
            }
            else
            {
                result = vec3(0.5) + acc;
            }
        }
        else
        {
            vec3 gx = -c00 - 2.0 * c10 - c20 + c02 + 2.0 * c12 + c22;
            vec3 gy = -c00 - 2.0 * c01 - c02 + c20 + 2.0 * c21 + c22;
            vec3 mag = sqrt(gx * gx + gy * gy);

            if (uBlackBg > 0.5)
            {
                result = mag;
            }
            else
            {
                result = vec3(0.5) + mag * 0.5;
            }
        }

        result = clamp(result, 0.0, 1.0);

        if (uBwOnly > 0.5)
        {
            if (uBlackBg > 0.5)
            {
                float l = lum(result);
                result = vec3(l);
            }
            else
            {
                float mono = lum(result - vec3(0.5)) + 0.5;
                result = vec3(mono);
            }
        }

        finalColor = vec4(result * src.a, src.a);
    }
`,$a={label:`Edge Detect`,icon:`🔲`,params:[{key:`mode`,label:`Algorithm`,kind:`select`,options:[{label:`Cosine (Paint.NET)`,value:0},{label:`Sobel`,value:1}],default:0},{key:`angle`,label:`Angle`,kind:`angle`,min:0,max:360,step:1,default:45},{key:`radius`,label:`Edge Radius`,min:1,max:10,step:1,default:1},{key:`blur`,label:`Pre-Blur`,min:0,max:10,step:1,default:0},{key:`blackBg`,label:`Black Background`,kind:`checkbox`,default:0},{key:`bwOnly`,label:`Black & White Only`,kind:`checkbox`,default:0}],filter:e=>{let t=e.radius??1,n=e.blur??0,r=[];return n>0&&r.push(G(Za,{uBlurRadius:{value:n,type:`f32`}},0)),r.push(G(Qa,{uMode:{value:e.mode??0,type:`f32`},uAngle:{value:e.angle??45,type:`f32`},uBlackBg:{value:+!!e.blackBg,type:`f32`},uBwOnly:{value:+!!e.bwOnly,type:`f32`},uRadius:{value:t,type:`f32`}},0)),r},isNoop:e=>(e.radius??1)<=0&&(e.blur??0)<=0},eo=n({default:()=>io}),to=315,no=70,ro=`
	in vec2 vTextureCoord;
	uniform highp vec4 uInputSize;
	uniform sampler2D uTexture;
	out vec4 finalColor;

	uniform float uAngle;
	uniform float uStrength;

	float lum(vec4 c)
	{
		return dot(c.rgb, vec3(0.299, 0.587, 0.114));
	}

	void main()
	{
		vec2 t = uInputSize.zw;
		vec2 d = vec2(cos(uAngle), sin(uAngle));
		float hi = lum(texture(uTexture, vTextureCoord + d * t));
		float lo = lum(texture(uTexture, vTextureCoord - d * t));
		float e = (hi - lo) * uStrength + 0.5;
		finalColor = vec4(vec3(clamp(e, 0.0, 1.0)), 1.0);
	}
`,io={label:`Emboss`,icon:`🏔`,params:[{key:`angle`,label:`Angle`,kind:`angle`,min:0,max:360,step:1,default:to},{key:`strength`,label:`Strength`,min:0,max:100,step:1,default:no}],filter:e=>G(ro,{uAngle:{value:(90+e.angle)*Math.PI/180,type:`f32`},uStrength:{value:1.5*(e.strength/100)+.1,type:`f32`}},1),isNoop:e=>e.strength<=0},ao=n({default:()=>lo}),oo=30,so=2,co=`
    precision highp float;
    in vec2 vTextureCoord;
    uniform highp vec4 uInputSize;
    uniform sampler2D uTexture;
    out vec4 finalColor;

    uniform float uThreshold;
    uniform float uThickness;

    float lum(vec4 c)
    {
        return dot(c.rgb, vec3(0.299, 0.587, 0.114));
    }

    float edgeAt(vec2 uv)
    {
        vec2 t = uInputSize.zw;
        vec4 sCenter = texture(uTexture, uv);
        
        // Ignore fully transparent background pixels
        if (sCenter.a <= 0.001) return 0.0;

        vec4 sa = texture(uTexture, uv + vec2(-t.x, -t.y));
        vec4 sb = texture(uTexture, uv + vec2(t.x, -t.y));
        vec4 sc = texture(uTexture, uv + vec2(-t.x, t.y));
        vec4 sd = texture(uTexture, uv + vec2(t.x, t.y));

        // Luminance gradients (internal details)
        float gx = lum(sa) - lum(sd);
        float gy = lum(sc) - lum(sb);
        float grad = length(vec2(gx, gy)) * 2.0;

        // Alpha gradients (silhouette edges)
        float ax = sa.a - sd.a;
        float ay = sc.a - sb.a;
        float alphaGrad = length(vec2(ax, ay));

        return max(grad, alphaGrad);
    }

    void main()
    {
        vec2 texel = uInputSize.zw;
        vec4 src = texture(uTexture, vTextureCoord);
        
        float thick = clamp(uThickness, 1.0, 8.0);
        int limit = int(ceil(thick));

        float isEdge = 0.0;

        for (int y = -8; y <= 8; y++)
        {
            if (abs(float(y)) > thick) continue;
            for (int x = -8; x <= 8; x++)
            {
                if (abs(float(x)) > thick) continue;

                vec2 off = vec2(float(x), float(y));
                if (length(off) > thick) continue;

                if (edgeAt(vTextureCoord + off * texel) > uThreshold * 0.01)
                {
                    isEdge = 1.0;
                    break;
                }
            }
            if (isEdge > 0.5) break;
        }

        // Dark charcoal ink color
        vec3 inkRgb = vec3(0.04, 0.03, 0.03);

        if (isEdge > 0.5)
        {
            // Clean premultiplied alpha output for the outline
            float outAlpha = max(src.a, 0.9);
            finalColor = vec4(inkRgb * outAlpha, outAlpha);
        }
        else
        {
            finalColor = src;
        }
    }
`,lo={label:`Ink Outline`,icon:`✒️`,params:[{key:`threshold`,label:`Threshold`,min:0,max:100,step:1,default:oo},{key:`thickness`,label:`Thickness`,min:1,max:8,step:1,default:so}],filter:e=>G(co,{uThreshold:{value:e.threshold??oo,type:`f32`},uThickness:{value:e.thickness??so,type:`f32`}},Math.ceil(e.thickness??so)),isNoop:e=>(e.threshold??oo)<=0},uo=n({}),fo=n({default:()=>go}),po=135,mo=80,ho=`
	in vec2 vTextureCoord;
	uniform highp vec4 uInputSize;
	uniform sampler2D uTexture;
	out vec4 finalColor;

	uniform float uAngle;
	uniform float uStrength;

	float lum(vec4 c)
	{
		return dot(c.rgb, vec3(0.299, 0.587, 0.114));
	}

	void main()
	{
		vec2 t = uInputSize.zw;
		float l00 = lum(texture(uTexture, vTextureCoord + vec2(-t.x, -t.y)));
		float l10 = lum(texture(uTexture, vTextureCoord + vec2(t.x, -t.y)));
		float l01 = lum(texture(uTexture, vTextureCoord + vec2(-t.x, t.y)));
		float l11 = lum(texture(uTexture, vTextureCoord + vec2(t.x, t.y)));
		float dlx = (l10 + l11 - l00 - l01) * 0.5;
		float dly = (l01 + l11 - l00 - l10) * 0.5;

		vec3 n = normalize(vec3(-dlx * uStrength, -dly * uStrength, 1.0));
		vec3 lightDir = normalize(vec3(cos(uAngle), sin(uAngle), 0.6));
		float shade = dot(n, lightDir) * 0.5 + 0.5;
		float base = clamp(0.55 + shade * 0.45, 0.0, 1.0);
		finalColor = vec4(vec3(base * 0.72, base * 0.70, base * 0.66), 1.0);
	}
`,go={label:`Relief`,icon:`🗿`,params:[{key:`angle`,label:`Angle`,kind:`angle`,min:0,max:360,step:1,default:po},{key:`strength`,label:`Strength`,min:0,max:100,step:1,default:mo}],filter:e=>G(ho,{uAngle:{value:(e.angle-90)*Math.PI/180,type:`f32`},uStrength:{value:.08+2.6*(e.strength/100),type:`f32`}},1),isNoop:e=>e.strength<=0},_o=[`blurs`,`distort`,`noise`,`photo`,`render`,`stylize`];function vo(e){return e.charAt(0).toUpperCase()+e.slice(1)}function yo(e){if(!e||typeof e!=`object`)return!1;let t=e;return typeof t.label==`string`&&Array.isArray(t.params)&&typeof t.filter==`function`}var bo=Object.assign({"./adjustments/autoLevel.ts":$t,"./adjustments/blackAndWhite.ts":an,"./adjustments/brightCont.ts":cn,"./adjustments/curves.ts":dn,"./adjustments/exposure.ts":Sn,"./adjustments/highlightsShadows.ts":Tn,"./adjustments/hueSat.ts":On,"./adjustments/invertAlpha.ts":An,"./adjustments/levels.ts":Mn,"./adjustments/posterize.ts":Fn,"./adjustments/sepia.ts":Rn,"./blurs/frostedGlass.ts":Bn,"./blurs/gaussianBlur.ts":Wn,"./blurs/motionBlur.ts":Kn,"./blurs/radialBlur.ts":Zn,"./blurs/rotaryBlur.ts":nr,"./blurs/smartBlur.ts":or,"./blurs/surfaceBlur.ts":dr,"./blurs/unfocus.ts":gr,"./blurs/zoomBlur.ts":xr,"./distort/bulge.ts":Tr,"./distort/crystalize.ts":kr,"./distort/pixelate.ts":Nr,"./distort/polarInversion.ts":Lr,"./distort/smudge.ts":Br,"./distort/tileReflection.ts":Wr,"./distort/twist.ts":Jr,"./distort/warp.ts":ti,"./noise/addNoise.ts":ai,"./noise/median.ts":li,"./noise/reduceNoise.ts":gi,"./object/bevel.ts":xi,"./object/feather.ts":Ti,"./object/outline.ts":ki,"./object/shadow.ts":Mi,"./photo/glow.ts":Fi,"./photo/redEyeRemoval.ts":Vi,"./photo/sharpen.ts":Gi,"./photo/softenPortrait.ts":Yi,"./photo/vignetteRemoval.ts":$i,"./render/clouds.ts":na,"./render/flames.ts":ca,"./render/juliaFractal.ts":pa,"./render/mandelbrotFractal.ts":ba,"./render/turbulence.ts":Da,"./segmentation/adaptiveBlackWhite.ts":Ma,"./segmentation/documentShadowRemoval.ts":Va,"./segmentation/felzenszwalb.ts":Ua,"./segmentation/fuzzyCMeans.ts":Ga,"./segmentation/threshold.ts":qa,"./stylize/edgeDetect.ts":Xa,"./stylize/emboss.ts":eo,"./stylize/inkOutline.ts":ao,"./stylize/outline.ts":uo,"./stylize/relief.ts":fo}),xo=[];for(let[e,t]of Object.entries(bo)){let n=t?.default;if(!yo(n))continue;let r=e.replace(/^\.\//,``).replace(/\.ts$/,``).split(`/`),i=r[r.length-1];if(!i)continue;let a=r.length>1?r.slice(0,-1).join(`/`):``,o=i;xo.push({...n,id:o,menu:n.menu??(a?vo(a.split(`/`).pop()):`Effects`),defaults:Object.fromEntries(n.params.flatMap(e=>e.kind===`xy`?[[`${e.key}X`,e.default],[`${e.key}Y`,e.defaultY??e.default]]:[[e.key,e.default]]))})}var Q=[...xo].sort((e,t)=>e.label.localeCompare(t.label)),So=`Adjustments`,Co=Q.filter(e=>e.menu===So),wo=`Segmentation`,To=Q.filter(e=>e.menu===wo),Eo=new Set([So,wo]);_o.filter(e=>Q.some(t=>t.menu.toLowerCase().replace(/[^a-z]/g,``)===e)).map(vo);var Do=[...Q.filter(e=>!Eo.has(e.menu)).reduce((e,t)=>{let n=e.get(t.menu)??[];return n.push(t),e.set(t.menu,n),e},new Map)].sort((e,t)=>{let n=e=>_o.indexOf(e.toLowerCase().replace(/[^a-z]/g,``)),r=n(e[0]),i=n(t[0]);return(r===-1?_o.length:r)-(i===-1?_o.length:i)||e[0].localeCompare(t[0])}).map(([e,t])=>({label:e,effects:t}));function Oo(e){return Q.find(t=>t.id===e)}var ko=8,Ao=16,jo=2.6,Mo=1.2,No=6,Po=4,Fo=.15;function Io(e,t){if(!(t.length<2)){e.moveTo(t[0].x,t[0].y);for(let n=1;n<t.length;n++)e.lineTo(t[n].x,t[n].y);e.lineTo(t[0].x,t[0].y)}}function Lo(e,t,n,r,i=0){let a=t.length;if(a<2||!(n>0))return;let o=n+r,s=(i%o+o)%o;for(let i=0;i<a;i++){let c=t[i],l=t[(i+1)%a],u=Math.hypot(l.x-c.x,l.y-c.y);if(!(u>0))continue;let d=-s,f=s<n,p=f?n-s:o-s;for(;d<u;){if(d>=0){let t=d/u;e.moveTo(c.x+(l.x-c.x)*t,c.y+(l.y-c.y)*t)}if(d+=p,d>=u){f&&e.lineTo(c.x+(l.x-c.x)*1,c.y+(l.y-c.y)*1);break}let t=d/u;f&&e.lineTo(c.x+(l.x-c.x)*t,c.y+(l.y-c.y)*t),f=!f,p=f?n:r}}}var Ro=class{doc;root=new h;checker;layerSprites=[];strokeBuffer=null;strokeOverlay=null;crisp=!1;top=new h;ants=new N;transformHandles=new N;veil=new h;tintSprite=null;tintShape=new N;floating=null;floatingMesh=null;floatingMeshGeometry=null;floatingTexture=null;floatingQuad=null;outlineLoops=null;outlineDashed=!0;zoom=1;strokeClipTexture=null;strokeClipSprite=null;surfaces;layerEffectTextures=new Map;antsOffset=0;antsTick=e=>{this.antsOffset+=Fo*e,this.outlineLoops&&this.outlineDashed&&this.strokeOutline(),this.updateTextBox()};textBox=new N;textBoxSuppressed=!0;textBoxKey=``;antsTickerBound=!1;constructor(e,t,n=!1){this.doc=e,this.surfaces=t,this.checker=new jt({texture:Kt(ko,n?`dark`:`bright`),width:e.width,height:e.height}),this.checker.roundPixels=!1,this.root.addChild(this.checker),this.rebuildLayers(t),this.veil.addChild(this.tintShape),this.top.addChild(this.veil),this.top.addChild(this.textBox),this.top.addChild(this.ants),this.top.addChild(this.transformHandles),this.root.addChild(this.top),this.raiseTop(),this.applyView(e.view.zoom,e.view.panX,e.view.panY),S.shared.add(this.antsTick),this.antsTickerBound=!0}raiseTop(){this.top.parent!==this.root&&this.root.addChild(this.top),this.root.removeChild(this.top),this.root.addChild(this.top)}addUnderVeil(e){this.top.addChildAt(e,this.top.getChildIndex(this.veil))}rebuildLayers(e){for(let e of this.layerSprites)this.root.removeChild(e),e.destroy();this.clearLayerEffectTextures(),this.layerSprites=this.doc.layers.map(e=>{let t=this.resolveLayerTexture(e),n=new M(t);return n.alpha=e.opacity,n.visible=e.visible,n.blendMode=Zt[e.blendMode]??`normal`,this.root.addChild(n),n}),this.restorePreview(),this.setStrokeOverlayPosition(),this.raiseTop()}layerEffectTexture(e){let t=e.effects?.filter(e=>e.enabled)??[];if(!t.length)return null;let n=this.layerEffectTextures.get(e.id);if(n)return n;try{let n=this.renderEffectChain(e.surfaceId,t);return n&&this.layerEffectTextures.set(e.id,n),n}catch(e){return typeof console<`u`&&console.error(`[DocScene] layer-effect chain failed; showing base surface:`,e),null}}resolveLayerTexture(e){let t=this.layerEffectTexture(e);if(t)return t;if(this.surfaces.has(e.surfaceId))return this.surfaces.getTexture(e.surfaceId);typeof console<`u`&&console.error(`[DocScene] layer "${e.name}" references unknown surface ${e.surfaceId}; using placeholder.`);let n=this.surfaces.create(this.doc.width,this.doc.height);return e.surfaceId=n,this.surfaces.getTexture(n)}exportTextureFor(e){return this.layerEffectTexture(e)??this.surfaces.getTexture(e.surfaceId)}renderEffectChain(e,t){let n=this.doc.width,r=this.doc.height,i=this.surfaces.getTexture(e),a=u(n,r),o=u(n,r),s=i,l=[];for(let e of t){let t=Oo(e.id);if(!t)continue;let n=c(t.filter(e.settings));if(!n.length)continue;l.push(...n);let r=new M(s);r.filters=n,this.surfaces.renderInto(a,r,!0),r.destroy(),s=a;let i=a;a=o,o=i}for(let e of l)e.destroy();return s===i?(a.destroy(!0),o.destroy(!0),null):((s===a?o:a).destroy(!0),s)}clearLayerEffectTextures(){for(let e of this.layerEffectTextures.values())e.destroy(!0);this.layerEffectTextures.clear()}refreshLayerEffects(e){let t=this.doc.layers.findIndex(t=>t.id===e);if(t<0)return;let n=this.doc.layers[t],r=this.layerSprites[t];if(!r)return;let i=this.layerEffectTextures.get(e);i&&(i.destroy(!0),this.layerEffectTextures.delete(e)),r.texture=this.layerEffectTexture(n)??this.surfaces.getTexture(n.surfaceId),this.applySampling()}restorePreview(){if(!this.previewTexture)return;let[e,t]=this.previewTarget(),n=this.previewWidth===this.doc.width&&this.previewHeight===this.doc.height;if(e&&t&&n&&t.surfaceId===this.previewSurfaceId){e.texture=this.previewTexture,this.applySampling();return}this.previewTexture=null,this.previewLayerId=null,this.previewSurfaceId=null,this.destroyPreviewTargets()}setStrokeOverlayPosition(){let e=this.strokeOverlay;if(!e)return;e.parent!==this.root&&this.root.addChild(e);let t=this.doc.layers.findIndex(e=>e.id===this.doc.activeLayerId),n=t>=0?this.layerSprites[t]:null;if(!n||n.parent!==this.root)return;this.root.removeChild(e);let r=this.root.children[this.root.getChildIndex(n)+1];r?this.root.addChildAt(e,this.root.getChildIndex(r)):this.root.addChild(e)}resync(e){this.rebuildLayers(e),this.resyncSize(),this.setCrisp(this.crisp)}resyncSize(){this.checker.width=this.doc.width,this.checker.height=this.doc.height,this.strokeBuffer&&=(this.strokeBuffer.destroy(!0),null),this.strokeOverlay&&=(this.strokeOverlay.parent&&this.strokeOverlay.parent.removeChild(this.strokeOverlay),this.strokeOverlay.destroy(),null),this.strokeClipSprite&&=(this.strokeClipSprite.destroy(),null),this.strokeClipTexture=null,this.raiseTop()}setActiveLayerPreview(e,t=null){let n=this.doc.layers.findIndex(e=>e.id===this.doc.activeLayerId),r=n>=0?this.layerSprites[n]:null;r&&(e?r.texture=e:t&&(r.texture=t))}setCheckerTheme(e){this.checker.texture=Kt(ko,e?`dark`:`bright`)}ensureStroke(){return(!this.strokeBuffer||!this.strokeOverlay)&&(this.strokeBuffer=u(this.doc.width,this.doc.height),this.strokeOverlay=new M(this.strokeBuffer),this.strokeOverlay.visible=!1,this.strokeBuffer.source&&(this.strokeBuffer.source.scaleMode=this.crisp?`nearest`:`linear`,this.strokeBuffer.source.style.update()),this.root.addChild(this.strokeOverlay),this.setStrokeOverlayPosition(),this.strokeClipTexture&&this.applyStrokeClip(this.strokeClipTexture),this.raiseTop()),{target:this.strokeBuffer,overlay:this.strokeOverlay}}get strokeActive(){return!!this.strokeOverlay?.visible}previewFiltered=null;previewComposed=null;previewWidth=0;previewHeight=0;previewTexture=null;previewLayerId=null;previewSurfaceId=null;activeLayerSprite(){let e=this.doc.layers.findIndex(e=>e.id===this.doc.activeLayerId);return e>=0?this.layerSprites[e]??null:null}previewTarget(){if(!this.previewLayerId)return[null,null];let e=this.doc.layers.findIndex(e=>e.id===this.previewLayerId);return e<0?[null,null]:[this.layerSprites[e]??null,this.doc.layers[e]??null]}ensurePreviewTargets(e,t){this.previewFiltered&&this.previewComposed&&this.previewWidth===e&&this.previewHeight===t||(this.destroyPreviewTargets(),this.previewFiltered=u(e,t),this.previewComposed=u(e,t),this.previewWidth=e,this.previewHeight=t)}destroyPreviewTargets(){this.previewFiltered?.destroy(!0),this.previewComposed?.destroy(!0),this.previewFiltered=null,this.previewComposed=null,this.previewWidth=0,this.previewHeight=0}setActiveLayerFilter(e,t){this.clearActiveLayerFilter();let n=e?c(e):[];if(!n.length&&!t)return;let r=this.doc.activeLayer,i=this.activeLayerSprite();if(!r||!i||!this.surfaces.has(r.surfaceId)){for(let e of n)e.destroy();return}let a=this.surfaces,o=this.doc.width,s=this.doc.height;this.ensurePreviewTargets(o,s);let l=this.previewFiltered,u=a.getTexture(r.surfaceId);this.previewLayerId=r.id,this.previewSurfaceId=r.surfaceId;let d=new M(t??u);n.length&&(d.filters=n),a.renderInto(l,d,!0),d.destroy();for(let e of n)e.destroy();let f=this.doc.selection,p=f.active&&f.maskId&&a.has(f.maskId)?a.getTexture(f.maskId):null;if(!p)this.previewTexture=l,i.texture=l;else{let e=this.previewComposed,t=new h;t.addChild(new M(u)),a.renderInto(e,t,!0),t.destroy({children:!0});let n=new h,r=new M(p);n.addChild(new M(l)),n.addChild(r),n.mask=r,a.renderInto(e,n,!1),n.destroy({children:!0}),this.previewTexture=e,i.texture=e}this.applySampling()}hasActiveLayerFilter(){return this.previewTexture!==null}clearActiveLayerFilter(){if(this.previewTexture){let[e,t]=this.previewTarget();this.previewTexture=null,e&&t&&this.surfaces.has(t.surfaceId)&&(e.texture=this.surfaces.getTexture(t.surfaceId))}this.previewLayerId=null,this.previewSurfaceId=null,this.destroyPreviewTargets(),this.applySampling()}applyView(e,t,n){this.zoom=e,this.root.scale.set(e,e),this.root.position.set(t,n),this.checker.tileScale.set(Ao/(Ao*e),Ao/(Ao*e)),this.setCrisp(e>=1),this.outlineLoops&&this.strokeOutline()}setCrisp(e){this.crisp=e,this.applySampling()}applySampling(){let e=this.crisp?`nearest`:`linear`;for(let t of this.layerSprites){let n=t.texture?.source;n&&n.scaleMode!==e&&(n.scaleMode=e,n.style.update())}let t=this.strokeBuffer?.source;t&&t.scaleMode!==e&&(t.scaleMode=e,t.style.update())}showSelectionOutline(e,t){this.outlineLoops=e&&e.length?e:null,this.outlineDashed=t,this.strokeOutline()}clearSelectionOutline(){this.showSelectionOutline(null,!0)}strokeOutline(){this.ants.clear();let e=this.outlineLoops;if(!e)return;let t=Math.max(this.zoom,1e-4),n=(n,r)=>{for(let n of e)!n||n.length<2||(this.outlineDashed?Lo(this.ants,n,No/t,Po/t):Io(this.ants,n));this.ants.stroke({width:r/t,color:n,alpha:1,cap:`butt`,join:`miter`})};n(16777215,jo),n(1118481,Mo)}setTextBoxSuppressed(e){this.textBoxSuppressed=e,this.updateTextBox()}updateTextBox(){let e=this.doc.layers.find(e=>e.id===this.doc.activeLayerId),t=!this.textBoxSuppressed&&e?.kind===`text`&&e.visible?e.text:void 0,n=``,r=0,i=0,a=0,o=0;if(t){let e=Math.ceil(t.size*.5);r=t.x,i=t.y,a=Math.max(1,t.width-e*2),o=Math.max(1,t.height-e*2),n=`${r},${i},${a},${o},${this.zoom}`}if(n===this.textBoxKey||(this.textBoxKey=n,this.textBox.clear(),!t))return;let s=Math.max(this.zoom,1e-4),c=3/s,l=[{x:r-c,y:i-c},{x:r+a+c,y:i-c},{x:r+a+c,y:i+o+c},{x:r-c,y:i+o+c}];Io(this.textBox,l),this.textBox.stroke({width:jo/s,color:16777215,alpha:.9,join:`miter`}),Lo(this.textBox,l,No/s,Po/s),this.textBox.stroke({width:Mo/s,color:3900150,alpha:1,cap:`butt`,join:`miter`})}showTransformHandles(e){if(this.transformHandles.clear(),this.transformHandles.visible=!!e,!e)return;let t=8/this.zoom,n=t/2,r=[[e.x,e.y],[e.x+e.width/2,e.y],[e.x+e.width,e.y],[e.x+e.width,e.y+e.height/2],[e.x+e.width,e.y+e.height],[e.x+e.width/2,e.y+e.height],[e.x,e.y+e.height],[e.x,e.y+e.height/2]];for(let[e,i]of r)this.transformHandles.rect(e-n,i-n,t,t).fill(3900150).stroke({color:16777215,width:1/this.zoom});this.transformHandles.circle(e.x+e.width/2,e.y+e.height/2,t*.7).fill(3900150).stroke({color:16777215,width:1/this.zoom})}setSelectionTint(e){if(this.tintShape.clear(),!e){this.tintSprite&&(this.veil.removeChild(this.tintSprite),this.tintSprite.destroy(),this.tintSprite=null,this.raiseTop());return}this.tintSprite?this.tintSprite.texture=e:(this.tintSprite=new M(e),this.tintSprite.tint=9422847,this.tintSprite.alpha=.32,this.veil.addChildAt(this.tintSprite,0),this.raiseTop()),this.tintSprite.anchor.set(0,0),this.tintSprite.position.set(0,0),this.tintSprite.scale.set(1,1),this.tintSprite.rotation=0}setSelectionTintFromLoops(e){if(this.tintSprite&&=(this.veil.removeChild(this.tintSprite),this.tintSprite.destroy(),null),this.tintShape.clear(),!e?.length)return;let t=!1;for(let n of e)!n||n.length<3||(this.tintShape.poly(n,!0),t=!0);t&&this.tintShape.fill({color:9422847,alpha:.32})}setSelectionTintOffset(e,t){this.tintSprite&&this.tintSprite.position.set(e,t)}setSelectionTintTransform(e,t,n,r,i,a,o,s=0,c=0){this.tintSprite&&(this.tintSprite.anchor.set(e/this.doc.width,t/this.doc.height),this.tintSprite.position.set(e+n,t+r),this.tintSprite.scale.set(i,a),this.tintSprite.rotation=o,this.tintSprite.skew.set(s,c))}setFloatingTexture(e,t=0,n=0){if(!e){this.floatingTexture=null,this.floatingQuad=null,this.syncFloatingMesh(),this.floating&&=(this.top.removeChild(this.floating),this.floating.destroy(),null);return}this.floating||(this.floating=new M(e),this.addUnderVeil(this.floating),this.raiseTop()),this.floating.texture=e,this.floating.position.set(t,n),this.floatingTexture=e,this.syncFloatingMesh()}setFloatingQuad(e){this.floatingQuad=e?[{...e[0]},{...e[1]},{...e[2]},{...e[3]}]:null,this.syncFloatingMesh()}syncFloatingMesh(){let e=this.floatingTexture;if(!this.floatingQuad||!e){this.floatingMesh&&=(this.top.removeChild(this.floatingMesh),this.floatingMesh.destroy(),null),this.floatingMeshGeometry&&=(this.floatingMeshGeometry.destroy(),null),this.floating&&(this.floating.visible=!0);return}if(!this.floatingMesh||this.floatingMesh.texture!==e){this.floatingMesh&&(this.top.removeChild(this.floatingMesh),this.floatingMesh.destroy()),this.floatingMeshGeometry&&this.floatingMeshGeometry.destroy(),this.floatingMeshGeometry=new Wt({width:e.width,height:e.height,verticesX:24,verticesY:24});let t=new o({texture:e,geometry:this.floatingMeshGeometry});this.addUnderVeil(t),this.floatingMesh=t,this.raiseTop()}let t=this.floatingQuad;this.floatingMeshGeometry.setCorners(t[0].x,t[0].y,t[1].x,t[1].y,t[2].x,t[2].y,t[3].x,t[3].y),this.floatingMesh.position.set(0,0),this.floating&&(this.floating.visible=!1)}setFloatingTransform(e,t,n,r,i,a,o,s,c,l=0,u=0){this.floating&&(this.floating.anchor.set(e/this.floating.texture.width,t/this.floating.texture.height),this.floating.position.set(n+i,r+a),this.floating.scale.set(o,s),this.floating.rotation=c,this.floating.skew.set(l,u))}setStrokeClipTexture(e){this.strokeClipTexture=e,!(e&&!this.strokeOverlay)&&this.applyStrokeClip(e)}applyStrokeClip(e){if(this.strokeClipSprite&&=(this.strokeOverlay&&(this.strokeOverlay.mask=null),this.strokeClipSprite.destroy(),null),!e||!this.strokeOverlay)return;let t=new M(e);t.position.set(0,0),this.root.addChild(t),this.strokeOverlay.mask=t,this.strokeClipSprite=t}dispose(){this.destroyPreviewTargets(),this.clearLayerEffectTextures(),this.floatingMeshGeometry&&=(this.floatingMeshGeometry.destroy(),null),this.floatingMesh=null,this.root.destroy({children:!0}),this.strokeBuffer&&=(this.strokeBuffer.destroy(!0),null),this.strokeOverlay=null,this.strokeClipSprite=null,this.strokeClipTexture=null,this.outlineLoops=null}},zo=!1;function Bo(){if(zo)return;zo=!0,Object.defineProperty(P.prototype,"resolution",{configurable:!0,get:()=>`inherit`,set:()=>{}});let e=ve.prototype;e.getBackTexture=function(e,t,n){let r=e.colorTexture.source._resolution,i=y.getOptimalTexture(t.width,t.height,r,!1),a=t.minX,o=t.minY;return n&&(a-=n.minX,o-=n.minY),this.renderer.renderTarget.copyToTexture(e,i,{x:Math.round(a*r),y:Math.round(o*r)},{width:Math.round(t.width*r),height:Math.round(t.height*r)},{x:0,y:0}),i}}function Vo(e,t){let n=t.x-e.pivot.x,r=t.y-e.pivot.y,i=Math.cos(e.rotation+e.skewY)*e.scaleX,a=Math.sin(e.rotation+e.skewY)*e.scaleX,o=-Math.sin(e.rotation-e.skewX)*e.scaleY,s=Math.cos(e.rotation-e.skewX)*e.scaleY;return{x:e.pivot.x+e.offset.x+i*n+o*r,y:e.pivot.y+e.offset.y+a*n+s*r}}var Ho=t(`dark`),Uo=`paint.svelte.viewSettings.v2`;if(typeof window<`u`){try{let e=localStorage.getItem(Uo);if(e){let t=JSON.parse(e);(t.checker===`bright`||t.checker===`dark`)&&Ho.set(t.checker)}}catch{}Ho.subscribe(e=>{try{let t={checker:e};localStorage.setItem(Uo,JSON.stringify(t))}catch{}})}var Wo=class{app;surfaces=new Qt;checkerDark=!1;scenes=new Map;activeScene=null;transformHandlesVisible=!1;cssWidth=0;cssHeight=0;disposed=!1;unsubs=[];get viewWidth(){return this.cssWidth}get viewHeight(){return this.cssHeight}get ready(){return!!this.app}async init(t){Bo();let n=new rt;await n.init({canvas:t,preference:`webgl`,backgroundAlpha:0,antialias:!1,autoDensity:!0,useBackBuffer:!0,resolution:Math.max(window.devicePixelRatio||1,1)}),this.app=n,this.checkerDark=e(Ho)===`dark`,this.surfaces.attach(n),this.wireRegistry();for(let e of d.all)this.addDoc(e);this.attachActive()}wireRegistry(){this.unsubs.push(d.events.on(l.opened,e=>this.addDoc(e))),this.unsubs.push(d.events.on(l.active,e=>this.attachActive(e.id??null))),this.unsubs.push(d.events.on(l.closed,e=>{let{id:t}=e;this.removeDoc(t)}))}addDoc(e){if(!this.scenes.has(e.id))try{let t=new Ro(e,this.surfaces,this.checkerDark);t.setTextBoxSuppressed(this.textBoxSuppressed),this.scenes.set(e.id,t)}catch(t){typeof console<`u`&&console.error(`[EditorRenderer] could not build scene for doc "${e.name}":`,t)}}setCheckerTheme(e){this.checkerDark=e;for(let t of this.scenes.values())t.setCheckerTheme(e)}removeDoc(e){let t=this.scenes.get(e);if(t){this.activeScene===t&&(this.activeScene=null),t.dispose(),this.scenes.delete(e),this.disposeSelectionMask(t.doc);for(let e of t.doc.layers)this.surfaces.dispose(e.surfaceId)}}ensureSelectionMask(e){let t=e.selection.maskId;if(t&&this.surfaces.has(t))return t;let n=this.surfaces.create(e.width,e.height);return e.selection.maskId=n,n}disposeSelectionMask(e){let t=e.selection.maskId;t&&(this.surfaces.has(t)&&this.surfaces.dispose(t),e.selection.maskId=null)}attachActive(e=d.activeId){if(this.disposed||!this.app||(this.activeScene&&=(this.app.stage.removeChild(this.activeScene.root),null),e===null))return;let t=this.scenes.get(e);t&&(this.activeScene=t,this.app.stage.addChild(t.root),this.refreshActiveView(),this.refreshActiveSelection())}refreshActiveView(){let e=d.active;if(!e)return;let t=this.activeScene;t&&t.applyView(e.view.zoom,e.view.panX,e.view.panY)}getActiveStroke(){return!this.activeScene||!d.active?null:this.activeScene.ensureStroke()}setStrokeOverlayPosition(){this.activeScene?.setStrokeOverlayPosition()}textBoxSuppressed=!0;setTextBoxSuppressed(e){this.textBoxSuppressed=e;for(let t of this.scenes.values())t.setTextBoxSuppressed(e)}rebuildActiveLayers(){this.activeScene&&this.activeScene.resync(this.surfaces)}refreshLayerEffects(e){this.activeScene?.refreshLayerEffects(e)}exportTextureFor(e){return this.activeScene?.exportTextureFor(e)??null}setActiveLayerPreview(e,t=null){this.activeScene?.setActiveLayerPreview(e,t)}refreshActiveSelection(){if(!this.app)return;let e=d.active,t=this.activeScene;if(!e||!t)return;let n=e.selection;if(!n.active){t.showSelectionOutline(null,!0),t.showTransformHandles(null),t.setStrokeClipTexture(null),t.setSelectionTint(null);return}let r=this.selectionOutlineLoops(e);t.showSelectionOutline(r,!0),n.bounds??n.rect??(r?.length&&(()=>{let e=r.flat(),t=e.map(e=>e.x),n=e.map(e=>e.y);return{x:Math.min(...t),y:Math.min(...n),width:Math.max(...t)-Math.min(...t),height:Math.max(...n)-Math.min(...n)}})()),t.showTransformHandles(null);let i=n.maskId&&this.surfaces.has(n.maskId)?this.surfaces.getTexture(n.maskId):null;t.setStrokeClipTexture(i),this.usesGeometryTint(n)?t.setSelectionTintFromLoops(r):t.setSelectionTint(i)}getActiveSelectionBounds(){let e=d.active;if(!e?.selection.active)return null;let t=e.selection.bounds??e.selection.rect;if(t)return t;let n=this.selectionOutlineLoops(e);if(!n?.length)return null;let r=n.flat(),i=r.map(e=>e.x),a=r.map(e=>e.y);return{x:Math.min(...i),y:Math.min(...a),width:Math.max(...i)-Math.min(...i),height:Math.max(...a)-Math.min(...a)}}previewSelectionOutline(e,t=!1){this.activeScene&&this.activeScene.showSelectionOutline(e,t)}setActiveFloating(e,t=0,n=0){this.activeScene?.setFloatingTexture(e,t,n)}setActiveFloatingQuad(e){this.activeScene?.setFloatingQuad(e)}setActiveFloatingTransform(e,t,n,r,i,a,o,s=0,c=0){let l=d.active?.selection.bounds;l&&this.activeScene?.setFloatingTransform(e-l.x,t-l.y,e,t,n,r,i,a,o,s,c)}setTransformHandlesVisible(e){this.transformHandlesVisible=e,this.activeScene?.showTransformHandles(null)}setActiveTintOffset(e,t){this.activeScene?.setSelectionTintOffset(e,t)}setActiveTintTransform(e,t,n,r,i,a,o,s=0,c=0){this.activeScene?.setSelectionTintTransform(e,t,n,r,i,a,o,s,c)}setSelectionPreviewMask(e){!this.activeScene||!this.surfaces.has(e)||this.activeScene.setSelectionTint(this.surfaces.getTexture(e))}previewMovedSelectionOutline(e,t){let n=d.active;if(!n||!this.activeScene)return;let r=this.selectionOutlineLoops(n);if(!r)return;let i=r.map(n=>n.map(n=>({x:n.x+e,y:n.y+t})));this.activeScene.showSelectionOutline(i,!0),this.usesGeometryTint(n.selection)&&this.activeScene.setSelectionTintFromLoops(i)}previewTransformedSelectionOutline(e,t,n,r,i,a=0,o=0){let s=d.active;if(!s||!this.activeScene)return;let c=this.selectionOutlineLoops(s);if(!c)return;let l={pivot:e,offset:t,scaleX:n,scaleY:r,rotation:i,skewX:a,skewY:o},u=c.map(e=>e.map(e=>Vo(l,e)));this.activeScene.showSelectionOutline(u,!0),this.usesGeometryTint(s.selection)&&this.activeScene.setSelectionTintFromLoops(u)}previewWarpedSelectionOutline(e){let t=d.active;if(!t||!this.activeScene)return;if(!e){this.refreshActiveSelection();return}let n=this.selectionOutlineLoops(t);if(!n)return;let r=t=>{let n=e.h,r=n[6]*t.x+n[7]*t.y+n[8]||1;return{x:(n[0]*t.x+n[1]*t.y+n[2])/r,y:(n[3]*t.x+n[4]*t.y+n[5])/r}},i=n.map(e=>e.map(r));this.activeScene.showSelectionOutline(i,!0),t.selection.inverted||this.activeScene.setSelectionTintFromLoops(i)}usesGeometryTint(e){return!e.composite&&!e.inverted}selectionOutlineLoops(e){let t=[],n=this.committedShapeLoops(e);n&&t.push(...n);let r=e.selection;return!r.composite&&r.inverted&&t.push([{x:0,y:0},{x:e.width,y:0},{x:e.width,y:e.height},{x:0,y:e.height}]),t.length?t:null}committedShapeLoops(e){let t=e.selection;if(t.composite)return t.outlineLoops?.length?t.outlineLoops:null;let n=p(t.kind,t.rect,t.points);return n.length?[n]:null}computeMaskOutline(e,t,n){if(!this.app)return[];let{pixels:r,width:a,height:o}=i(this,this.surfaces.getTexture(e),t,n);return a!==t||o!==n?[]:f(r,t,n)}setActiveLayerFilterPreview(e){this.activeScene?.setActiveLayerFilter(e)}setActiveLayerTexturePreview(e){e?this.activeScene?.setActiveLayerFilter(null,e):this.activeScene?.setActiveLayerFilter(null)}hasActiveLayerFilterPreview(){return this.activeScene?.hasActiveLayerFilter()??!1}resize(e,t){this.cssWidth=e,this.cssHeight=t,this.app&&this.app.renderer.resize(e,t)}dispose(){this.disposed=!0;for(let e of this.unsubs)e();this.unsubs=[];for(let e of this.scenes.values())e.dispose();this.scenes.clear(),this.surfaces.disposeAll(),this.app&&this.app.destroy(!0,{children:!0,texture:!0,textureSource:!0})}},$=null,Go=null,Ko=new Promise(e=>{Go=e});async function qo(e){return $&&$.ready?$:($||=new Wo,await $.init(e),Go?.($),$)}function Jo(){if(!$)throw Error(`EditorRenderer not initialised yet.`);return $}function Yo(){return!!$}var Xo=t({kind:null});function Zo(e,t){Xo.set({kind:e,payload:t})}function Qo(){Xo.set({kind:null})}export{rn as C,F as D,Jt as E,on as S,V as T,zn as _,Yo as a,fn as b,Ho as c,wo as d,Co as f,To as g,Q as h,Jo as i,Vo as l,Do as m,Xo as n,qo as o,Oo as p,Zo as r,Ko as s,Qo as t,So as u,jn as v,Zt as w,pn as x,bn as y};