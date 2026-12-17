const __vite__mapDeps=(i,m=__vite__mapDeps,d=(m.f||(m.f=["./HpoHwr49.js","./Dy1VmD9f.js","./CbyuEfBk.js","./CQK5oxFm.js","./D3NClHMy.js","./C3ylYTwH.js","./DPPOhFY2.js","./C5Crf1UQ.js","./C5KliPnI.js","./rktHWUsF.js","./zd9sCiVd.js","./DplDbshw.js","./D8EfgHPn.js","./HclGiUj8.js","./CojAXjlq.js","./BmN3wbj7.js","./9WopaBzN.js","./DHeD_M55.js","./CLUhl7K1.js","./CV_Ath2B.js","./BbwvpDJp.js","./BDg8IMJe.js","./B7lHPyB0.js","./Kv_bIL2Y.js","./uz1qKo31.js"])))=>i.map(i=>d[i]);
import{ht as e,pt as t}from"./Dy1VmD9f.js";import"./DplDbshw.js";import{t as n}from"./HclGiUj8.js";import{B as r,Ft as i,H as a,O as o,P as s,Pt as c,R as l,V as u,g as d,j as f,l as p}from"./D8EfgHPn.js";import{A as m,C as h,J as g,O as _,S as v,T as y,V as b,Y as x,_ as S,at as C,b as w,d as T,et as E,f as ee,i as D,it as O,l as te,m as k,o as ne,rt as A,s as re,tt as j,v as ie,x as M}from"./CbyuEfBk.js";import{t as ae}from"./CojAXjlq.js";import{t as oe}from"./rktHWUsF.js";import{D as se,O as ce,S as le,d as ue,f as de,g as fe,h as pe,w as me,x as he}from"./CQK5oxFm.js";import{n as N}from"./C5KliPnI.js";import{n as ge,t as _e}from"./BDg8IMJe.js";import{d as ve,f as ye}from"./DPPOhFY2.js";var be=`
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
`,xe=`in vec2 aPosition;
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
`,Se=`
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
}`,P=class extends D{constructor(e){let t=e.gpu,n=Ce({source:Se,...t}),r=ee.from({vertex:{source:n,entryPoint:`mainVertex`},fragment:{source:n,entryPoint:`mainFragment`}}),i=e.gl,a=Ce({source:be,...i}),o=k.from({vertex:xe,fragment:a}),s=new T({uBlend:{value:1,type:`f32`}});super({gpuProgram:r,glProgram:o,blendRequired:!0,resources:{blendUniforms:s,uBackTexture:b.EMPTY}})}};function Ce(e){let{source:t,functions:n,main:r}=e;return t.replace(`{FUNCTIONS}`,n).replace(`{MAIN}`,r)}var F=`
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
    `,I=`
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
	`,we=class extends P{constructor(){super({gl:{functions:`
                ${F}

                vec3 blendColor(vec3 base, vec3 blend,  float opacity)
                {
                    return (setLuminosity(blend, getLuminosity(base)) * opacity + base * (1.0 - opacity));
                }
                `,main:`
                finalColor = vec4(blendColor(back.rgb, front.rgb,front.a), blendedAlpha) * uBlend;
                `},gpu:{functions:`
                ${I}

                fn blendColorOpacity(base:vec3<f32>,  blend:vec3<f32>,  opacity:f32) -> vec3<f32>
                {
                    return (setLuminosity(blend, getLuminosity(base)) * opacity + base * (1.0 - opacity));
                }
                `,main:`
                out = vec4<f32>(blendColorOpacity(back.rgb, front.rgb, front.a), blendedAlpha) * blendUniforms.uBlend;
                `}})}};we.extension={name:`color`,type:O.BlendMode};var Te=class extends P{constructor(){super({gl:{functions:`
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
            `}})}};Te.extension={name:`color-burn`,type:O.BlendMode};var Ee=class extends P{constructor(){super({gl:{functions:`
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
                `}})}};Ee.extension={name:`color-dodge`,type:O.BlendMode};var De=class extends P{constructor(){super({gl:{functions:`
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
                `}})}};De.extension={name:`darken`,type:O.BlendMode};var Oe=class extends P{constructor(){super({gl:{functions:`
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
            `}})}};Oe.extension={name:`difference`,type:O.BlendMode};var ke=class extends P{constructor(){super({gl:{functions:`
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
            `}})}};ke.extension={name:`divide`,type:O.BlendMode};var Ae=class extends P{constructor(){super({gl:{functions:`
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
            `}})}};Ae.extension={name:`exclusion`,type:O.BlendMode};var je=class extends P{constructor(){super({gl:{functions:`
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
                `}})}};je.extension={name:`hard-light`,type:O.BlendMode};var Me=class extends P{constructor(){super({gl:{functions:`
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
            `}})}};Me.extension={name:`hard-mix`,type:O.BlendMode};var Ne=class extends P{constructor(){super({gl:{functions:`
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
            `}})}};Ne.extension={name:`lighten`,type:O.BlendMode};var Pe=class extends P{constructor(){super({gl:{functions:`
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
                `}})}};Pe.extension={name:`linear-burn`,type:O.BlendMode};var Fe=class extends P{constructor(){super({gl:{functions:`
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
            `}})}};Fe.extension={name:`linear-dodge`,type:O.BlendMode};var Ie=class extends P{constructor(){super({gl:{functions:`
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
            `}})}};Ie.extension={name:`linear-light`,type:O.BlendMode};var Le=class extends P{constructor(){super({gl:{functions:`
                ${F}

                vec3 blendLuminosity(vec3 base, vec3 blend,  float opacity)
                {
                    vec3 blendLuminosity = setLuminosity(base, getLuminosity(blend));
                    return (blendLuminosity * opacity + base * (1.0 - opacity));
                }
                `,main:`
                finalColor = vec4(blendLuminosity(back.rgb, front.rgb,front.a), blendedAlpha) * uBlend;
                `},gpu:{functions:`
                ${I}

                fn blendLuminosity(base:vec3<f32>,  blend:vec3<f32>,  opacity:f32) -> vec3<f32>
                {
                    let blendLuminosity: vec3<f32> = setLuminosity(base, getLuminosity(blend));
                    return (blendLuminosity * opacity + base * (1.0 - opacity));
                }
            `,main:`
                out = vec4<f32>(blendLuminosity(back.rgb, front.rgb, front.a), blendedAlpha) * blendUniforms.uBlend;
            `}})}};Le.extension={name:`luminosity`,type:O.BlendMode};var Re=class extends P{constructor(){super({gl:{functions:`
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
            `}})}};Re.extension={name:`negation`,type:O.BlendMode};var ze=class extends P{constructor(){super({gl:{functions:`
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
                `}})}};ze.extension={name:`overlay`,type:O.BlendMode};var Be=class extends P{constructor(){super({gl:{functions:`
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
                `}})}};Be.extension={name:`pin-light`,type:O.BlendMode};var Ve=class extends P{constructor(){super({gl:{functions:`
                ${F}

                vec3 blendSaturation(vec3 base, vec3 blend,  float opacity)
                {
                    vec3 blendSaturation = setLuminosity(setSaturation(base, getSaturation(blend)), getLuminosity(base));
                    return (blendSaturation * opacity + base * (1.0 - opacity));
                }
            `,main:`
                finalColor = vec4(blendSaturation(back.rgb, front.rgb, front.a), blendedAlpha) * uBlend;
            `},gpu:{functions:`
                ${I}

                fn blendSaturation(base:vec3<f32>,  blend:vec3<f32>,  opacity:f32) -> vec3<f32>
                {
                    let blendSaturation = setLuminosity(setSaturation(base, getSaturation(blend)), getLuminosity(base));
                    return (blendSaturation * opacity + base * (1.0 - opacity));
                }
            `,main:`
                out = vec4<f32>(blendSaturation(back.rgb, front.rgb, front.a), blendedAlpha) * blendUniforms.uBlend;
            `}})}};Ve.extension={name:`saturation`,type:O.BlendMode};var He=class extends P{constructor(){super({gl:{functions:`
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
                `}})}};He.extension={name:`soft-light`,type:O.BlendMode};var Ue=class extends P{constructor(){super({gl:{functions:`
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
                `}})}};Ue.extension={name:`subtract`,type:O.BlendMode};var We=class extends P{constructor(){super({gl:{functions:`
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
                `}})}};We.extension={name:`vivid-light`,type:O.BlendMode};var L;function Ge(e){return L===void 0&&(L=(()=>{let t={stencil:!0,failIfMajorPerformanceCaveat:e??ce.defaultOptions.failIfMajorPerformanceCaveat};try{if(!w.get().getWebGLRenderingContext())return!1;let e=w.get().createCanvas().getContext(`webgl`,t),n=!!e?.getContextAttributes()?.stencil;if(e){let t=e.getExtension(`WEBGL_lose_context`);t&&t.loseContext()}return e=null,n}catch{return!1}})()),L}var R;async function Ke(e={}){return R===void 0&&(R=await(async()=>{let t=w.get().getNavigator().gpu;if(!t)return!1;try{return await(await t.requestAdapter(e)).requestDevice(),!0}catch{return!1}})()),R}var qe=[`webgl`,`webgpu`,`canvas`];async function Je(e){let t=[];e.preference?Array.isArray(e.preference)?t=e.preference.slice():(t.push(e.preference),qe.forEach(n=>{n!==e.preference&&t.push(n)})):t=qe.slice();let r,i={};for(let a=0;a<t.length;a++){let o=t[a];if(o===`webgpu`&&await Ke()){let{WebGPURenderer:t}=await n(async()=>{let{WebGPURenderer:e}=await import(`./HpoHwr49.js`).then(e=>e.t);return{WebGPURenderer:e}},__vite__mapDeps([0,1,2,3,4,5,6]),import.meta.url);r=t,i={...e,...e.webgpu};break}if(o===`webgl`&&Ge(e.failIfMajorPerformanceCaveat??ce.defaultOptions.failIfMajorPerformanceCaveat)){let{WebGLRenderer:t}=await n(async()=>{let{WebGLRenderer:e}=await import(`./C5Crf1UQ.js`).then(e=>e.t);return{WebGLRenderer:e}},__vite__mapDeps([7,1,2,3,6]),import.meta.url);r=t,i={...e,...e.webgl};break}if(o===`canvas`){let{CanvasRenderer:t}=await n(async()=>{let{CanvasRenderer:e}=await import(`./C5KliPnI.js`).then(e=>e.t);return{CanvasRenderer:e}},__vite__mapDeps([8,1,2,9,3,4]),import.meta.url);r=t,i={...e,...e.canvasOptions};break}}if(delete i.webgpu,delete i.webgl,delete i.canvasOptions,!r)throw Error(`No available renderer for the current environment`);let a=new r;return await a.init(i),a}var Ye=class{static init(e){Object.defineProperty(this,"resizeTo",{configurable:!0,set(e){globalThis.removeEventListener(`resize`,this.queueResize),this._resizeTo=e,e&&(globalThis.addEventListener(`resize`,this.queueResize),this.resize())},get(){return this._resizeTo}}),this.queueResize=()=>{this._resizeTo&&(this._cancelResize(),this._resizeId=requestAnimationFrame(()=>this.resize()))},this._cancelResize=()=>{this._resizeId&&=(cancelAnimationFrame(this._resizeId),null)},this.resize=()=>{if(!this._resizeTo)return;this._cancelResize();let e,t;if(this._resizeTo===globalThis.window)e=globalThis.innerWidth,t=globalThis.innerHeight;else{let{clientWidth:n,clientHeight:r}=this._resizeTo;e=n,t=r}this.renderer.resize(e,t),this.render()},this._resizeId=null,this._resizeTo=null,this.resizeTo=e.resizeTo||null}static destroy(){globalThis.removeEventListener(`resize`,this.queueResize),this._cancelResize(),this._cancelResize=null,this.queueResize=null,this.resizeTo=null,this.resize=null}};Ye.extension=O.Application;var Xe=class{static init(e){e=Object.assign({autoStart:!0,sharedTicker:!1},e),Object.defineProperty(this,"ticker",{configurable:!0,set(e){this._ticker&&this._ticker.remove(this.render,this),this._ticker=e,e&&e.add(this.render,this,ie.LOW)},get(){return this._ticker}}),this.stop=()=>{this._ticker.stop()},this.start=()=>{this._ticker.start()},this._ticker=null,this.ticker=e.sharedTicker?S.shared:new S,e.autoStart&&this.start()}static destroy(){if(this._ticker){let e=this._ticker;this.ticker=null,e.destroy()}}};Xe.extension=O.Application,C.add(Ye),C.add(Xe);var Ze=class e{constructor(...e){this.stage=new h,e[0]!==void 0&&g(x,`Application constructor options are deprecated, please use Application.init() instead.`)}async init(t){t={...t},this.stage||=new h,this.renderer=await Je(t),e._plugins.forEach(e=>{e.init.call(this,t)})}render(){this.renderer.render({container:this.stage})}get canvas(){return this.renderer.canvas}get view(){return g(x,`Application.view is deprecated, please use Application.canvas instead.`),this.renderer.canvas}get screen(){return this.renderer.screen}get domContainerRoot(){return this.renderer.renderPipes.dom?._domElement}destroy(t=!1,n=!1){let r=e._plugins.slice(0);r.reverse(),r.forEach(e=>{e.destroy.call(this)}),this.stage.destroy(n),this.stage=null,this.renderer.destroy(t),this.renderer=null}};Ze._plugins=[];var Qe=Ze;C.handleByList(O.Application,Qe._plugins),C.add(se);var $e=class{constructor({matrix:e,observer:t}={}){this.dirty=!0,this._matrix=e??new E,this.observer=t,this.position=new A(this,0,0),this.scale=new A(this,1,1),this.pivot=new A(this,0,0),this.skew=new A(this,0,0),this._rotation=0,this._cx=1,this._sx=0,this._cy=0,this._sy=1}get matrix(){let e=this._matrix;return this.dirty?(e.a=this._cx*this.scale.x,e.b=this._sx*this.scale.x,e.c=this._cy*this.scale.y,e.d=this._sy*this.scale.y,e.tx=this.position.x-(this.pivot.x*e.a+this.pivot.y*e.c),e.ty=this.position.y-(this.pivot.x*e.b+this.pivot.y*e.d),this.dirty=!1,e):e}_onUpdate(e){this.dirty=!0,e===this.skew&&this.updateSkew(),this.observer?._onUpdate(this)}updateSkew(){this._cx=Math.cos(this._rotation+this.skew.y),this._sx=Math.sin(this._rotation+this.skew.y),this._cy=-Math.sin(this._rotation-this.skew.x),this._sy=Math.cos(this._rotation-this.skew.x),this.dirty=!0}toString(){return`[pixi.js/math:Transform position=(${this.position.x}, ${this.position.y}) rotation=${this.rotation} scale=(${this.scale.x}, ${this.scale.y}) skew=(${this.skew.x}, ${this.skew.y}) ]`}setFromMatrix(e){e.decompose(this),this.dirty=!0}get rotation(){return this._rotation}set rotation(e){this._rotation!==e&&(this._rotation=e,this._onUpdate(this.skew))}},z=new E,B=new E,V=[new j,new j,new j,new j],et=class{constructor(e){this._renderer=e}validateRenderable(e){return!1}addRenderable(e,t){this._renderer.renderPipes.batch.break(t),t.add(e)}updateRenderable(e){}execute(e){let t=this._renderer,n=t.canvasContext,r=n.activeContext;r.save(),n.setBlendMode(e.groupBlendMode);let i=t.globalUniforms.globalUniformData?.worldColor??4294967295,a=e.groupColorAlpha,o=(i>>>24&255)/255,s=(a>>>24&255)/255,c=t.filter?.alphaMultiplier??1,l=o*s*c;if(l<=0){r.restore();return}r.globalAlpha=l;let u=i&16777215,d=a&16777215,f=_(m(d,u)),p=e.texture,h=oe.getTintedPattern(p,f),g=e.width,v=e.height,y=e.groupTransform,b=p.source._resolution??p.source.resolution??1;B.copyFrom(e._tileTransform.matrix),e.applyAnchorToTexture||B.translate(-e.anchor.x*g,-e.anchor.y*v);let x=B.tx,S=B.ty;B.scale(1/b,1/b),B.tx=x,B.ty=S,z.identity(),z.prepend(B),z.prepend(y);let C=t._roundPixels|e._roundPixels;n.setContextTransform(z,C===1),r.fillStyle=h;let w=e.anchor.x*-g,T=e.anchor.y*-v;V[0].set(w,T),V[1].set(w+g,T),V[2].set(w+g,T+v),V[3].set(w,T+v);for(let e=0;e<4;e++)B.applyInverse(V[e],V[e]);r.beginPath(),r.moveTo(V[0].x,V[0].y);for(let e=1;e<4;e++)r.lineTo(V[e].x,V[e].y);r.closePath(),r.fill(),r.restore()}destroy(){this._renderer=null}};et.extension={type:[O.CanvasPipes],name:`tilingSprite`};var tt={name:`tiling-bit`,vertex:{header:`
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
        `}},nt={name:`tiling-bit`,vertex:{header:`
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

        `}},rt,it,at=class extends re{constructor(){rt??=le({name:`tiling-sprite-shader`,bits:[ve,tt,pe]}),it??=he({name:`tiling-sprite-shader`,bits:[ye,nt,fe]});let e=new T({uMapCoord:{value:new E,type:`mat3x3<f32>`},uClampFrame:{value:new Float32Array([0,0,1,1]),type:`vec4<f32>`},uClampOffset:{value:new Float32Array([0,0]),type:`vec2<f32>`},uTextureTransform:{value:new E,type:`mat3x3<f32>`},uSizeAnchor:{value:new Float32Array([100,100,.5,.5]),type:`vec4<f32>`}});super({glProgram:it,gpuProgram:rt,resources:{localUniforms:new T({uTransformMatrix:{value:new E,type:`mat3x3<f32>`},uColor:{value:new Float32Array([1,1,1,1]),type:`vec4<f32>`},uRound:{value:0,type:`f32`}}),tilingUniforms:e,uTexture:b.EMPTY.source,uSampler:b.EMPTY.source.style}})}updateUniforms(e,t,n,r,i,a){let o=this.resources.tilingUniforms,s=a.width,c=a.height,l=a.textureMatrix,u=o.uniforms.uTextureTransform;u.set(n.a*s/e,n.b*s/t,n.c*c/e,n.d*c/t,n.tx/e,n.ty/t),u.invert(),o.uniforms.uMapCoord=l.mapCoord,o.uniforms.uClampFrame=l.uClampFrame,o.uniforms.uClampOffset=l.uClampOffset,o.uniforms.uTextureTransform=u,o.uniforms.uSizeAnchor[0]=e,o.uniforms.uSizeAnchor[1]=t,o.uniforms.uSizeAnchor[2]=r,o.uniforms.uSizeAnchor[3]=i,a&&(this.resources.uTexture=a.source,this.resources.uSampler=a.source.style)}},ot=class extends a{constructor(){super({positions:new Float32Array([0,0,1,0,1,1,0,1]),uvs:new Float32Array([0,0,1,0,1,1,0,1]),indices:new Uint32Array([0,1,2,0,2,3])})}};function st(e,t){let n=e.anchor.x,r=e.anchor.y;t[0]=-n*e.width,t[1]=-r*e.height,t[2]=(1-n)*e.width,t[3]=-r*e.height,t[4]=(1-n)*e.width,t[5]=(1-r)*e.height,t[6]=-n*e.width,t[7]=(1-r)*e.height}function ct(e,t,n,r){let i=0,a=e.length/(t||2),o=r.a,s=r.b,c=r.c,l=r.d,u=r.tx,d=r.ty;for(n*=t;i<a;){let r=e[n],a=e[n+1];e[n]=o*r+c*a+u,e[n+1]=s*r+l*a+d,n+=t,i++}}function lt(e,t){let n=e.texture,r=n.frame.width,i=n.frame.height,a=0,o=0;e.applyAnchorToTexture&&(a=e.anchor.x,o=e.anchor.y),t[0]=t[6]=-a,t[2]=t[4]=1-a,t[1]=t[3]=-o,t[5]=t[7]=1-o;let s=e._tileTransform.matrix,c=E.shared;c.set(s.a*r/e.width,s.b*r/e.height,s.c*i/e.width,s.d*i/e.height,s.tx/e.width,s.ty/e.height),c.invert(),ct(t,2,0,c)}var H=new ot,ut=class{constructor(){this.canBatch=!0,this.geometry=new a({indices:H.indices.slice(),positions:H.positions.slice(),uvs:H.uvs.slice()})}destroy(){this.geometry.destroy(),this.shader?.destroy()}},dt=class{constructor(e){this._state=ne.default2d,this._renderer=e,this._managedTilingSprites=new de({renderer:e,type:`renderable`,name:`tilingSprite`})}validateRenderable(e){let t=this._getTilingSpriteData(e),n=t.canBatch;this._updateCanBatch(e);let r=t.canBatch;if(r&&r===n){let{batchableMesh:n}=t;return!n._batcher.checkAndUpdateTexture(n,e.texture)}return n!==r}addRenderable(e,t){let n=this._renderer.renderPipes.batch;this._updateCanBatch(e);let r=this._getTilingSpriteData(e),{geometry:i,canBatch:a}=r;if(a){r.batchableMesh||=new u;let a=r.batchableMesh;e.didViewUpdate&&(this._updateBatchableMesh(e),a.geometry=i,a.renderable=e,a.transform=e.groupTransform,a.setTexture(e._texture)),a.roundPixels=this._renderer._roundPixels|e._roundPixels,n.addToBatch(a,t)}else n.break(t),r.shader||=new at,this.updateRenderable(e),t.add(e)}execute(e){let t=this._renderer,{shader:n}=this._getTilingSpriteData(e);n.groups[0]=t.globalUniforms.bindGroup;let r=n.resources.localUniforms.uniforms;r.uTransformMatrix=e.groupTransform,r.uRound=t._roundPixels|e._roundPixels,ue(e.groupColorAlpha,r.uColor,0),this._state.blendMode=me(e.groupBlendMode,e.texture._source),t.encoder.draw({geometry:H,shader:n,state:this._state})}updateRenderable(e){let t=this._getTilingSpriteData(e),{canBatch:n}=t;if(n){let{batchableMesh:n}=t;e.didViewUpdate&&this._updateBatchableMesh(e),n._batcher.updateElement(n)}else if(e.didViewUpdate){let{shader:n}=t;n.updateUniforms(e.width,e.height,e._tileTransform.matrix,e.anchor.x,e.anchor.y,e.texture)}}_getTilingSpriteData(e){return e._gpuData[this._renderer.uid]||this._initTilingSpriteData(e)}_initTilingSpriteData(e){let t=new ut;return t.renderable=e,e._gpuData[this._renderer.uid]=t,this._managedTilingSprites.add(e),t}_updateBatchableMesh(e){let{geometry:t}=this._getTilingSpriteData(e),n=e.texture.source.style;n.addressMode!==`repeat`&&(n.addressMode=`repeat`,n.update()),lt(e,t.uvs),st(e,t.positions)}destroy(){this._managedTilingSprites.destroy(),this._renderer=null}_updateCanBatch(e){let t=this._getTilingSpriteData(e),n=e.texture,r=!0;return this._renderer.type===te.WEBGL&&(r=this._renderer.context.supports.nonPowOf2wrapping),t.canBatch=n.textureMatrix.isSimple&&(r||n.source.isPowerOfTwo),t.canBatch}};dt.extension={type:[O.WebGLPipes,O.WebGPUPipes],name:`tilingSprite`},C.add(et),C.add(dt);var ft=class e extends v{constructor(...t){let n=t[0]||{};n instanceof b&&(n={texture:n}),t.length>1&&(g(x,`use new TilingSprite({ texture, width:100, height:100 }) instead`),n.width=t[1],n.height=t[2]),n={...e.defaultOptions,...n};let{texture:r,anchor:i,tilePosition:a,tileScale:o,tileRotation:s,width:c,height:l,applyAnchorToTexture:u,roundPixels:d,...f}=n??{};super({label:`TilingSprite`,...f}),this.renderPipeId=`tilingSprite`,this.batched=!0,this.allowChildren=!1,this._anchor=new A({_onUpdate:()=>{this.onViewUpdate()}}),this.applyAnchorToTexture=u,this.texture=r,this._width=c??r.width,this._height=l??r.height,this._tileTransform=new $e({observer:{_onUpdate:()=>this.onViewUpdate()}}),i&&(this.anchor=i),this.tilePosition=a,this.tileScale=o,this.tileRotation=s,this.roundPixels=d??!1}static from(t,n={}){return typeof t==`string`?new e({texture:ae.get(t),...n}):new e({texture:t,...n})}get uvRespectAnchor(){return g(x,`uvRespectAnchor is deprecated, please use applyAnchorToTexture instead`),this.applyAnchorToTexture}set uvRespectAnchor(e){g(x,`uvRespectAnchor is deprecated, please use applyAnchorToTexture instead`),this.applyAnchorToTexture=e}get clampMargin(){return this._texture.textureMatrix.clampMargin}set clampMargin(e){this._texture.textureMatrix.clampMargin=e}get anchor(){return this._anchor}set anchor(e){typeof e==`number`?this._anchor.set(e):this._anchor.copyFrom(e)}get tilePosition(){return this._tileTransform.position}set tilePosition(e){this._tileTransform.position.copyFrom(e)}get tileScale(){return this._tileTransform.scale}set tileScale(e){typeof e==`number`?this._tileTransform.scale.set(e):this._tileTransform.scale.copyFrom(e)}set tileRotation(e){this._tileTransform.rotation=e}get tileRotation(){return this._tileTransform.rotation}get tileTransform(){return this._tileTransform}set texture(e){e||=b.EMPTY;let t=this._texture;t!==e&&(t&&t.dynamic&&t.off(`update`,this.onViewUpdate,this),e.dynamic&&e.on(`update`,this.onViewUpdate,this),this._texture=e,this.onViewUpdate())}get texture(){return this._texture}set width(e){this._width=e,this.onViewUpdate()}get width(){return this._width}set height(e){this._height=e,this.onViewUpdate()}get height(){return this._height}setSize(e,t){typeof e==`object`&&(t=e.height??e.width,e=e.width),this._width=e,this._height=t??e,this.onViewUpdate()}getSize(e){return e||={},e.width=this._width,e.height=this._height,e}updateBounds(){let e=this._bounds,t=this._anchor,n=this._width,r=this._height;e.minX=-t._x*n,e.maxX=e.minX+n,e.minY=-t._y*r,e.maxY=e.minY+r}containsPoint(e){let t=this._width,n=this._height,r=-t*this._anchor._x,i=0;return e.x>=r&&e.x<=r+t&&(i=-n*this._anchor._y,e.y>=i&&e.y<=i+n)}destroy(e=!1){if(super.destroy(e),this._anchor=null,this._tileTransform=null,this._bounds=null,typeof e==`boolean`?e:e?.texture){let t=typeof e==`boolean`?e:e?.textureSource;this._texture.destroy(t)}this._texture=null}};ft.defaultOptions={texture:b.EMPTY,anchor:{x:0,y:0},tilePosition:{x:0,y:0},tileScale:{x:1,y:1},tileRotation:0,applyAnchorToTexture:!1};var pt=ft,mt=class e extends a{constructor(...e){super({});let t=e[0]??{};typeof t==`number`&&(g(x,`PlaneGeometry constructor changed please use { width, height, verticesX, verticesY } instead`),t={width:t,height:e[1],verticesX:e[2],verticesY:e[3]}),this.build(t)}build(t){t={...e.defaultOptions,...t},this.verticesX=this.verticesX??t.verticesX,this.verticesY=this.verticesY??t.verticesY,this.width=this.width??t.width,this.height=this.height??t.height;let n=this.verticesX*this.verticesY,r=[],i=[],a=[],o=this.verticesX-1,s=this.verticesY-1,c=this.width/o,l=this.height/s;for(let e=0;e<n;e++){let t=e%this.verticesX,n=e/this.verticesX|0;r.push(t*c,n*l),i.push(t/o,n/s)}let u=o*s;for(let e=0;e<u;e++){let t=e%o,n=e/o|0,r=n*this.verticesX+t,i=n*this.verticesX+t+1,s=(n+1)*this.verticesX+t,c=(n+1)*this.verticesX+t+1;a.push(r,i,s,i,c,s)}this.buffers[0].data=new Float32Array(r),this.buffers[1].data=new Float32Array(i),this.indexBuffer.data=new Uint32Array(a),this.buffers[0].update(),this.buffers[1].update(),this.indexBuffer.update()}};mt.defaultOptions={width:100,height:100,verticesX:10,verticesY:10};var ht=mt;function gt(e,t,n,r){let i=n.buffers[0],a=i.data,{verticesX:o,verticesY:s}=n,c=e/(o-1),l=t/(s-1),u=0,d=r[0],f=r[1],p=r[2],m=r[3],h=r[4],g=r[5],_=r[6],v=r[7],y=r[8];for(let e=0;e<a.length;e+=2){let t=u%o*c,n=(u/o|0)*l,r=d*t+f*n+p,i=m*t+h*n+g,s=_*t+v*n+y;a[e]=r/s,a[e+1]=i/s,u++}i.update()}function _t(e,t){let n=t[0],r=t[1],i=t[2],a=t[3],o=t[4],s=t[5],c=t[6],l=t[7],u=t[8];return e[0]=o*u-s*l,e[1]=i*l-r*u,e[2]=r*s-i*o,e[3]=s*c-a*u,e[4]=n*u-i*c,e[5]=i*a-n*s,e[6]=a*l-o*c,e[7]=r*c-n*l,e[8]=n*o-r*a,e}function vt(e,t,n){let r=t[0],i=t[1],a=t[2],o=t[3],s=t[4],c=t[5],l=t[6],u=t[7],d=t[8],f=n[0],p=n[1],m=n[2],h=n[3],g=n[4],_=n[5],v=n[6],y=n[7],b=n[8];return e[0]=f*r+p*o+m*l,e[1]=f*i+p*s+m*u,e[2]=f*a+p*c+m*d,e[3]=h*r+g*o+_*l,e[4]=h*i+g*s+_*u,e[5]=h*a+g*c+_*d,e[6]=v*r+y*o+b*l,e[7]=v*i+y*s+b*u,e[8]=v*a+y*c+b*d,e}function yt(e,t,n){let r=n[0],i=n[1],a=n[2];return e[0]=t[0]*r+t[1]*i+t[2]*a,e[1]=t[3]*r+t[4]*i+t[5]*a,e[2]=t[6]*r+t[7]*i+t[8]*a,e}var bt=[0,0,0,0,0,0,0,0,0],xt=[0,0,0],U=[0,0,0];function St(e,t,n,r,i,a,o,s,c){let l=bt;l[0]=t,l[1]=r,l[2]=a,l[3]=n,l[4]=i,l[5]=o,l[6]=1,l[7]=1,l[8]=1;let u=_t(e,l);U[0]=s,U[1]=c,U[2]=1;let d=yt(xt,u,U),f=e;return e[0]=d[0],e[1]=0,e[2]=0,e[3]=0,e[4]=d[1],e[5]=0,e[6]=0,e[7]=0,e[8]=d[2],vt(e,f,l)}var Ct=[0,0,0,0,0,0,0,0,0],wt=[0,0,0,0,0,0,0,0,0];function Tt(e,t,n,r,i,a,o,s,c,l,u,d,f,p,m,h,g){let _=St(Ct,t,n,a,o,l,u,p,m),v=St(wt,r,i,s,c,d,f,h,g);return vt(e,_t(_,_),v)}var Et=class extends ht{constructor(e){super(e),this._projectionMatrix=[0,0,0,0,0,0,0,0,0];let{width:t,height:n}=e;this.corners=[0,0,t,0,t,n,0,n]}setCorners(e,t,n,r,i,a,o,s){let c=this.corners;c[0]=e,c[1]=t,c[2]=n,c[3]=r,c[4]=i,c[5]=a,c[6]=o,c[7]=s,this.updateProjection()}updateProjection(){let{width:e,height:t}=this,n=this.corners,r=Tt(this._projectionMatrix,0,0,n[0],n[1],e,0,n[2],n[3],e,t,n[4],n[5],0,t,n[6],n[7]);gt(e,t,this,r)}};function Dt(e){let t=1-e;return[t*t*t,3*t*t*e,3*t*e*e,e*e*e]}function Ot(e,t,n){let r=Dt(t),i=Dt(n),a=0,o=0;for(let t=0;t<4;t++)for(let n=0;n<4;n++){let s=i[t]*r[n],c=e[t*4+n];a+=s*c.x,o+=s*c.y}return{x:a,y:o}}function kt(e){let[t,n,r,i]=e,a=[];for(let e=0;e<4;e++){let o=e/3;for(let e=0;e<4;e++){let s=e/3,c={x:t.x+(n.x-t.x)*s,y:t.y+(n.y-t.y)*s},l={x:i.x+(r.x-i.x)*s,y:i.y+(r.y-i.y)*s};a.push({x:c.x+(l.x-c.x)*o,y:c.y+(l.y-c.y)*o})}}return a}function At(e,t,n){return e.map(e=>({x:e.x+t,y:e.y+n}))}function jt(e,t=32){let n=new Float32Array(t*t*2),r=new Float32Array(t*t*2);for(let i=0;i<t;i++){let a=i/(t-1);for(let o=0;o<t;o++){let s=o/(t-1),c=Ot(e,s,a),l=(i*t+o)*2;n[l]=c.x,n[l+1]=c.y,r[l]=s,r[l+1]=a}}let i=new Uint32Array((t-1)*(t-1)*6),a=0;for(let e=0;e<t-1;e++)for(let n=0;n<t-1;n++){let r=e*t+n,o=r+1,s=r+t,c=s+1;i[a++]=r,i[a++]=o,i[a++]=c,i[a++]=r,i[a++]=c,i[a++]=s}return{positions:n,uvs:r,indices:i}}var Mt=new Map;function Nt(e=8,t=`bright`){let n=Mt.get(t);if(n)return n;let r=e*2,i=document.createElement(`canvas`);i.width=r,i.height=r;let a=i.getContext(`2d`),o=t===`dark`?`#241f21`:`#ffffff`,s=t===`dark`?`#000000`:`#d0d0d0`;a.fillStyle=o,a.fillRect(0,0,r,r),a.fillStyle=s,a.fillRect(0,0,e,e),a.fillRect(e,e,e,e);let c=b.from(i);return Mt.set(t,c),c}C.add(we,Te,Ee,De,Oe,ke,Ae,je,Me,Ne,Pe,Ie,Fe,Le,Re,ze,Be,Ve,He,Ue,We);var Pt={overlay:0,darken:1,lighten:2,"color-dodge":3,"color-burn":4,"hard-light":5,"soft-light":6,difference:7,exclusion:8,multiply:9,screen:10,add:11};function Ft(e){let t=Pt[e];return typeof t==`number`?t:null}var It=`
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
		// The canvas blends every layer against an OPAQUE backdrop (the
		// checkerboard). Over the part of the backdrop that has pixels the
		// math runs on its straight colour and keeps its coverage; with an
		// opaque backdrop this is exactly the on-screen result.
		float ab = back.a;
		vec3 base = ab > 0.0 ? back.rgb / ab : vec3(0.0);
		vec3 blended = base;
		if (uMode < 0.5) blended = blendOverlay(base, front.rgb, front.a);
		else if (uMode < 1.5) blended = blendDarken(base, front.rgb, front.a);
		else if (uMode < 2.5) blended = blendLighten(base, front.rgb, front.a);
		else if (uMode < 3.5) blended = blendColorDodge(base, front.rgb, front.a);
		else if (uMode < 4.5) blended = blendColorBurn(base, front.rgb, front.a);
		else if (uMode < 5.5) blended = blendHardLight(base, front.rgb, front.a);
		else if (uMode < 6.5) blended = blendSoftLight(base, front.rgb, front.a);
		else if (uMode < 7.5) blended = blendDifference(base, front.rgb, front.a);
		else if (uMode < 8.5) blended = blendExclusion(base, front.rgb, front.a);
		// Same results as Pixi's GL blend functions over an opaque backdrop
		// (front is premultiplied): multiply DST_COLOR / ONE_MINUS_SRC_ALPHA,
		// screen ONE / ONE_MINUS_SRC_COLOR, add ONE / ONE.
		else if (uMode < 9.5) blended = base * (front.rgb + 1.0 - front.a);
		else if (uMode < 10.5) blended = front.rgb + base * (1.0 - front.rgb);
		else blended = min(front.rgb + base, vec3(1.0));
		vec4 covered = vec4(clamp(blended, 0.0, 1.0) * ab, ab);
		// Where nothing lies underneath (ab < 1) the layer must still show
		// what it does to a backdrop, as plain pixels a viewer can put over
		// anything: multiply keeps its darkening (white turns transparent,
		// dark stays dark: exact over white), screen / add keep their
		// lightening (black turns transparent), other modes show the layer
		// as it is (Photoshop's rule for blending over transparency).
		vec4 alone = front;
		if (uMode > 8.5 && uMode < 9.5) {
			vec3 c = front.a > 0.0 ? front.rgb / front.a : vec3(0.0);
			vec3 m = 1.0 - front.a * (1.0 - c);
			float a = 1.0 - min(m.r, min(m.g, m.b));
			alone = vec4(clamp(m - (1.0 - a), 0.0, 1.0), a);
		} else if (uMode > 9.5) {
			alone = vec4(front.rgb, max(front.r, max(front.g, front.b)));
		}
		finalColor = covered + (1.0 - ab) * alone;
	}
`,Lt=class extends D{constructor(e,t){super({glProgram:k.from({vertex:ge,fragment:It,name:`layer-blend`}),resources:{blendStatics:new T({uMode:{value:e,type:`f32`}}),uBackdrop:t.source}})}};function W(e=``){let t;return t=typeof crypto<`u`&&typeof crypto.randomUUID==`function`?crypto.randomUUID():`${Date.now().toString(36)}-${Math.random().toString(36).slice(2,10)}`,e?`${e}-${t}`:t}var G={normal:`normal`,multiply:`multiply`,screen:`screen`,overlay:`overlay`,darken:`darken`,lighten:`lighten`,"color-dodge":`color-dodge`,"color-burn":`color-burn`,"hard-light":`hard-light`,"soft-light":`soft-light`,difference:`difference`,exclusion:`exclusion`,add:`add`},Rt=class{app=null;surfaces=new Map;attach(e){this.app=e}requireApp(){if(!this.app)throw Error(`SurfaceStore has no Application attached.`);return this.app}render(e,t,n){this.requireApp().renderer.render({container:e,target:t,clear:n})}create(e,t,n){let r=W(`sfc`),i=l(e,t);return this.surfaces.set(r,i),n!==void 0&&this.fill(r,n),r}restoreCopy(e,t){let n=this.getTexture(t),r=this.surfaces.get(e);(!r||r.width!==n.width||r.height!==n.height)&&(r&&r.destroy(!0),r=l(n.width,n.height),this.surfaces.set(e,r));let i=new M(n),a=new h;a.addChild(i),this.render(a,r,!0),a.destroy({children:!0})}clear(e){this.render(new h,this.getTexture(e),!0)}createFromBitmap(e){let t=b.from(e),n=t.width,r=t.height,i=W(`sfc`),a=l(n,r);this.surfaces.set(i,a);let o=new M(t);return this.render(o,a,!0),o.destroy(),t.destroy(),i}adopt(e){let t=W(`sfc`);return this.surfaces.set(t,e),t}release(e){this.surfaces.delete(e)}has(e){return this.surfaces.has(e)}getTexture(e){let t=this.surfaces.get(e);if(!t)throw Error(`Unknown surface: ${e}`);return t}fill(e,t){let n=this.getTexture(e),r=new N;r.rect(0,0,n.width,n.height).fill(t),this.render(r,n,!0),r.destroy()}copyRegion(e,t){let n=this.getTexture(e),r=l(t.width,t.height),i=W(`sfc`);this.surfaces.set(i,r);let a=new M(n),o=new h;return a.position.set(-t.x,-t.y),o.addChild(a),this.render(o,r,!0),o.destroy({children:!0}),i}blitRegion(e,t,n,r,i=`normal`,a=1){let o=this.getTexture(e),s=this.getTexture(t),c=new M(o);c.position.set(n,r),c.blendMode=i,c.alpha=a;let l=new h;l.addChild(c),this.render(l,s,!1),l.destroy({children:!0})}compositeLayer(e,t,n,r){this.compositeTexture(this.getTexture(e),t,n,r)}compositeTexture(e,t,n,r){let i=this.getTexture(t),a=Math.max(0,Math.min(1,n)),o=Ft(r);if(o===null){let t=new M(e);t.alpha=a,t.blendMode=G[r]??`normal`;let n=new h;n.addChild(t),this.render(n,i,!1),n.destroy({children:!0});return}let s=this.copyRegion(t,{x:0,y:0,width:i.width,height:i.height}),c=new M(e);c.alpha=a;let l=new Lt(o,this.getTexture(s));c.filters=[l];let u=new h;u.addChild(c),this.render(u,i,!1),u.destroy({children:!0}),l.destroy(),this.dispose(s)}blitPerspective(e,t,n,i=`normal`){let a=this.getTexture(e),o=this.getTexture(t),s=new Et({width:a.width,height:a.height,verticesX:24,verticesY:24});s.setCorners(n[0].x,n[0].y,n[1].x,n[1].y,n[2].x,n[2].y,n[3].x,n[3].y);let c=new r({texture:a,geometry:s});c.blendMode=i;let l=new h;l.addChild(c),this.render(l,o,!1),l.destroy({children:!0}),s.destroy()}blitNet(e,t,n,i=`normal`){let o=this.getTexture(e),s=this.getTexture(t),c=jt(n),l=new a({positions:c.positions,uvs:c.uvs,indices:c.indices}),u=new r({texture:o,geometry:l});u.blendMode=i;let d=new h;d.addChild(u),this.render(d,s,!1),d.destroy({children:!0}),l.destroy()}blitTransformed(e,t,n,r,i,a,o,s,c,l,u,d=`normal`,f=0,p=0){let m=new M(this.getTexture(e));m.anchor.set(n/m.texture.width,r/m.texture.height),m.position.set(i+o,a+s),m.scale.set(c,l),m.rotation=u,m.skew.set(f,p),m.blendMode=d;let g=new h;g.addChild(m),this.render(g,this.getTexture(t),!1),g.destroy({children:!0})}renderInto(e,t,n=!1){this.render(t,e,n)}dispose(e){let t=this.surfaces.get(e);t&&(t.destroy(!0),this.surfaces.delete(e))}disposeAll(){for(let e of this.surfaces.values())e.destroy(!0);this.surfaces.clear()}},K=`Adjustments`,q=`Segmentation`,zt=[`blurs`,`distort`,`noise`,`photo`,`render`,`stylize`],Bt=new Set([K,q]),Vt=e=>e.toLowerCase().replace(/[^a-z]/g,``);function Ht(e){let t=[...e].sort((e,t)=>e.label.localeCompare(t.label)),n=new Map;for(let e of t){if(Bt.has(e.menu))continue;let t=n.get(e.menu)??[];t.push(e),n.set(e.menu,t)}let r=e=>{let t=zt.indexOf(Vt(e));return t===-1?zt.length:t},i=[...n].sort(([e],[t])=>r(e)-r(t)||e.localeCompare(t)).map(([e,t])=>({label:e,effects:t}));return{effects:t,adjustmentEffects:t.filter(e=>e.menu===K),segmentationEffects:t.filter(e=>e.menu===q),effectMenusWithEntries:i,byId:new Map(t.map(e=>[e.id,e]))}}var J=null,Y=null,Ut=e(null),Wt=[],Gt=[];function Kt(e){Wt.push(e),J&&e(J)}var qt={subscribe:Ut.subscribe};function Jt(e){let t=Ht([...Gt,...e]);J=t;for(let e of Wt)e(t);return Ut.set(t),t}function Yt(){let e=new Promise(e=>setTimeout(()=>e([]),3e3)),t=n(()=>import(`./zd9sCiVd.js`).then(e=>e.r).then(e=>e.loadPluginEffects()),__vite__mapDeps([10,1,11,12,13,2,14,9,3,8,4,15,16,17,18]),import.meta.url);return Promise.race([t,e]).catch(e=>(console.error(`[plugins] not loaded:`,e),[]))}function Xt(e){J&&Jt(e)}function Zt(){return Y??=Promise.all([n(()=>import(`./CV_Ath2B.js`).then(e=>e.t),__vite__mapDeps([19,1,13,12,11,2,14,9,3,8,4,20,21,22,18,17,23,24]),import.meta.url),Yt()]).then(([e,t])=>(Gt=e.resolveEffects(),Jt(t)),e=>{throw Y=null,e}),Y}function Qt(){return J}function $t(e){return J?.byId.get(e)}var en=`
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
`,tn=`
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
`;function nn(){let e=c.active;return!e||!e.height?1:e.width/e.height}function rn(e,t,n=0,r={}){let i=new T(t),a=k.from({vertex:ge,fragment:e,name:`custom-effect`});return new D({glProgram:a,resources:{filterUniforms:i,...r},padding:n})}var an=8,X=16,on=2.6,sn=1.2,cn=6,ln=4,un=.25,dn=1,fn=4;function Z(){if(typeof window>`u`||!window.visualViewport)return 1;let{scale:e,width:t}=window.visualViewport,n=window.innerWidth>window.innerHeight?Math.max(screen.width,screen.height):Math.min(screen.width,screen.height),r=navigator.maxTouchPoints>0&&t>0&&n>0?n/t:1;return 1/Math.max(.1,Math.min(1,e||1,r))}function pn(e,t){if(!(t.length<2)){e.moveTo(t[0].x,t[0].y);for(let n=1;n<t.length;n++)e.lineTo(t[n].x,t[n].y);e.lineTo(t[0].x,t[0].y)}}function mn(e,t,n,r,i=0){let a=t.length;if(a<2||!(n>0))return;let o=n+r,s=(-i%o+o)%o,c=!1;for(let r=0;r<a;r++){let i=t[r],l=t[(r+1)%a],u=Math.hypot(l.x-i.x,l.y-i.y);if(!(u>0))continue;let d=0;for(;d<u;){let t=s<n,r=(t?n:o)-s,a=Math.min(r,u-d),f=i.x+(l.x-i.x)*d/u,p=i.y+(l.y-i.y)*d/u;d+=a,s+=a,s>=o-1e-9&&(s=0),t?(c||=(e.moveTo(f,p),!0),e.lineTo(i.x+(l.x-i.x)*d/u,i.y+(l.y-i.y)*d/u)):c=!1,t&&s>=n&&(c=!1)}}}var hn=class{doc;root=new h;checker;layerSprites=[];strokeBuffer=null;strokeOverlay=null;crisp=!1;top=new h;ants=new N;vertexDots=new N;draftVertices=null;transformHandles=new N;veil=new h;tintSprite=null;tintShape=new N;floating=null;floatingMesh=null;floatingNet=null;netMeshObj=null;netGeometry=null;floatingMeshGeometry=null;floatingTexture=null;floatingQuad=null;outlineLoops=null;outlineDashed=!0;zoom=1;strokeClipTexture=null;strokeClipSprite=null;surfaces;layerEffectTextures=new Map;antsOffset=0;antsTick=e=>{this.antsOffset=(this.antsOffset+un*e.deltaTime)%8,this.outlineLoops&&this.strokeOutline(),this.updateTextBox()};textBox=new N;textBoxSuppressed=!0;textBoxKey=``;antsTickerBound=!1;constructor(e,t,n=!1){this.doc=e,this.surfaces=t,this.checker=new pt({texture:Nt(an,n?`dark`:`bright`),width:e.width,height:e.height}),this.checker.roundPixels=!1,this.root.addChild(this.checker),this.rebuildLayers(t),this.veil.addChild(this.tintShape),this.top.addChild(this.veil),this.top.addChild(this.textBox),this.top.addChild(this.ants),this.top.addChild(this.vertexDots),this.top.addChild(this.transformHandles),this.root.addChild(this.top),this.raiseTop(),this.applyView(e.view.zoom,e.view.panX,e.view.panY),S.shared.add(this.antsTick),this.antsTickerBound=!0}raiseTop(){this.top.parent!==this.root&&this.root.addChild(this.top),this.root.removeChild(this.top),this.root.addChild(this.top)}addUnderVeil(e){this.top.addChildAt(e,this.top.getChildIndex(this.veil))}rebuildLayers(e){for(let e of this.layerSprites)this.root.removeChild(e),e.destroy();this.clearLayerEffectTextures(),this.layerSprites=this.doc.layers.map(e=>{let t=this.resolveLayerTexture(e),n=new M(t);return n.alpha=e.opacity,n.visible=e.visible,n.blendMode=G[e.blendMode]??`normal`,this.root.addChild(n),n}),this.restorePreview(),this.setStrokeOverlayPosition(),this.raiseTop()}layerEffectTexture(e){let t=e.effects?.filter(e=>e.enabled)??[];if(!t.length)return null;let n=this.layerEffectTextures.get(e.id);if(n)return n;try{let n=this.renderEffectChain(e.surfaceId,t);return n&&this.layerEffectTextures.set(e.id,n),n}catch(e){return typeof console<`u`&&console.error(`[DocScene] layer-effect chain failed; showing base surface:`,e),null}}resolveLayerTexture(e){let t=this.layerEffectTexture(e);if(t)return t;if(this.surfaces.has(e.surfaceId))return this.surfaces.getTexture(e.surfaceId);typeof console<`u`&&console.error(`[DocScene] layer "${e.name}" references unknown surface ${e.surfaceId}; using placeholder.`);let n=this.surfaces.create(this.doc.width,this.doc.height);return e.surfaceId=n,this.surfaces.getTexture(n)}exportTextureFor(e){return this.layerEffectTexture(e)??this.surfaces.getTexture(e.surfaceId)}renderEffectChain(e,t){let n=this.doc.width,r=this.doc.height,i=this.surfaces.getTexture(e),a=l(n,r),o=l(n,r),s=i,c=[];for(let e of t){let t=$t(e.id);if(!t)continue;let n=d(t.filter(e.settings,!0));if(!n.length)continue;c.push(...n);let r=new M(s);r.filters=n,this.surfaces.renderInto(a,r,!0),r.destroy(),s=a;let i=a;a=o,o=i}for(let e of c)e.destroy();return s===i?(a.destroy(!0),o.destroy(!0),null):((s===a?o:a).destroy(!0),s)}clearLayerEffectTextures(){for(let e of this.layerEffectTextures.values())e.destroy(!0);this.layerEffectTextures.clear()}refreshLayerEffects(e){let t=this.doc.layers.findIndex(t=>t.id===e);if(t<0)return;let n=this.doc.layers[t],r=this.layerSprites[t];if(!r)return;let i=this.layerEffectTextures.get(e);i&&(i.destroy(!0),this.layerEffectTextures.delete(e)),r.texture=this.layerEffectTexture(n)??this.surfaces.getTexture(n.surfaceId),this.applySampling()}restorePreview(){if(!this.previewTexture)return;let[e,t]=this.previewTarget(),n=this.previewWidth===this.doc.width&&this.previewHeight===this.doc.height;if(e&&t&&n&&t.surfaceId===this.previewSurfaceId){e.texture=this.previewTexture,this.applySampling();return}this.previewTexture=null,this.previewLayerId=null,this.previewSurfaceId=null,this.destroyPreviewTargets()}setStrokeOverlayPosition(){let e=this.strokeOverlay;if(!e)return;e.parent!==this.root&&this.root.addChild(e);let t=this.doc.layers.findIndex(e=>e.id===this.doc.activeLayerId),n=t>=0?this.layerSprites[t]:null;if(!n||n.parent!==this.root)return;this.root.removeChild(e);let r=this.root.children[this.root.getChildIndex(n)+1];r?this.root.addChildAt(e,this.root.getChildIndex(r)):this.root.addChild(e)}resync(e){this.rebuildLayers(e),this.resyncSize(),this.setCrisp(this.crisp)}resyncSize(){this.checker.width=this.doc.width,this.checker.height=this.doc.height,this.strokeBuffer&&=(this.strokeBuffer.destroy(!0),null),this.strokeOverlay&&=(this.strokeOverlay.parent&&this.strokeOverlay.parent.removeChild(this.strokeOverlay),this.strokeOverlay.destroy(),null),this.strokeClipSprite&&=(this.strokeClipSprite.destroy(),null),this.strokeClipTexture=null,this.raiseTop()}setActiveLayerPreview(e,t=null){let n=this.doc.layers.findIndex(e=>e.id===this.doc.activeLayerId),r=n>=0?this.layerSprites[n]:null;r&&(e?r.texture=e:t&&(r.texture=t),this.applySampling())}setCheckerTheme(e){this.checker.texture=Nt(an,e?`dark`:`bright`)}ensureStroke(){return(!this.strokeBuffer||!this.strokeOverlay)&&(this.strokeBuffer=l(this.doc.width,this.doc.height),this.strokeOverlay=new M(this.strokeBuffer),this.strokeOverlay.visible=!1,this.strokeBuffer.source&&(this.strokeBuffer.source.scaleMode=this.crisp?`nearest`:`linear`,this.strokeBuffer.source.style.update()),this.root.addChild(this.strokeOverlay),this.setStrokeOverlayPosition(),this.strokeClipTexture&&this.applyStrokeClip(this.strokeClipTexture),this.raiseTop()),{target:this.strokeBuffer,overlay:this.strokeOverlay}}get strokeActive(){return!!this.strokeOverlay?.visible}previewFiltered=null;previewComposed=null;previewWidth=0;previewHeight=0;previewTexture=null;previewLayerId=null;previewSurfaceId=null;activeLayerSprite(){let e=this.doc.layers.findIndex(e=>e.id===this.doc.activeLayerId);return e>=0?this.layerSprites[e]??null:null}previewTarget(){if(!this.previewLayerId)return[null,null];let e=this.doc.layers.findIndex(e=>e.id===this.previewLayerId);return e<0?[null,null]:[this.layerSprites[e]??null,this.doc.layers[e]??null]}ensurePreviewTargets(e,t){this.previewFiltered&&this.previewComposed&&this.previewWidth===e&&this.previewHeight===t||(this.destroyPreviewTargets(),this.previewFiltered=l(e,t),this.previewComposed=l(e,t),this.previewWidth=e,this.previewHeight=t)}destroyPreviewTargets(){this.previewFiltered?.destroy(!0),this.previewComposed?.destroy(!0),this.previewFiltered=null,this.previewComposed=null,this.previewWidth=0,this.previewHeight=0}setActiveLayerFilter(e,t){this.clearActiveLayerFilter();let n=e?d(e):[];if(!n.length&&!t)return;let r=this.doc.activeLayer,i=this.activeLayerSprite();if(!r||!i||!this.surfaces.has(r.surfaceId)){for(let e of n)e.destroy();return}let a=this.surfaces,o=this.doc.width,s=this.doc.height;this.ensurePreviewTargets(o,s);let c=this.previewFiltered,l=a.getTexture(r.surfaceId);this.previewLayerId=r.id,this.previewSurfaceId=r.surfaceId;let u=new M(t??l);n.length&&(u.filters=n),a.renderInto(c,u,!0),u.destroy();for(let e of n)e.destroy();let f=this.doc.selection,p=f.active&&f.maskId&&a.has(f.maskId)?a.getTexture(f.maskId):null;if(!p)this.previewTexture=c,i.texture=c;else{let e=this.previewComposed,t=new h;t.addChild(new M(l));let n=new M(p);n.blendMode=`erase`,t.addChild(n),a.renderInto(e,t,!0),t.destroy({children:!0});let r=new h,o=new M(p);r.addChild(new M(c)),r.addChild(o),r.mask=o,a.renderInto(e,r,!1),r.destroy({children:!0}),this.previewTexture=e,i.texture=e}this.applySampling()}hasActiveLayerFilter(){return this.previewTexture!==null}clearActiveLayerFilter(){if(this.previewTexture){let[e,t]=this.previewTarget();this.previewTexture=null,e&&t&&this.surfaces.has(t.surfaceId)&&(e.texture=this.surfaces.getTexture(t.surfaceId))}this.previewLayerId=null,this.previewSurfaceId=null,this.destroyPreviewTargets(),this.applySampling()}applyView(e,t,n){this.zoom=e,this.root.scale.set(e,e),this.root.position.set(t,n),this.checker.tileScale.set(X/(X*e),X/(X*e)),this.setCrisp(e>=1),this.outlineLoops&&this.strokeOutline(),this.draftVertices&&this.drawDraftVertices()}setCrisp(e){this.crisp=e,this.applySampling()}applySampling(){let e=this.crisp?`nearest`:`linear`;for(let t of this.layerSprites){let n=t.texture?.source;n&&n.scaleMode!==e&&(n.scaleMode=e,n.style.update())}let t=this.floating?.texture?.source;t&&t.scaleMode!==e&&(t.scaleMode=e,t.style.update());let n=this.strokeBuffer?.source;n&&n.scaleMode!==e&&(n.scaleMode=e,n.style.update())}showSelectionOutline(e,t){this.outlineLoops=e&&e.length?e:null,this.outlineDashed=t,this.strokeOutline()}showDraftVertices(e,t=4,n=!1){this.draftVertices=e&&e.length?{pts:e,radius:t,markFirst:n}:null,this.drawDraftVertices()}drawDraftVertices(){let e=this.vertexDots;e.clear();let t=this.draftVertices;if(!t)return;let n=Math.max(this.zoom,1e-4),r=t.radius/n,i=1.5/n;t.pts.forEach((a,o)=>{if(o===0&&t.markFirst){e.circle(a.x,a.y,r*1.6).fill({color:2912224,alpha:.35}).stroke({color:2912224,width:2/n}),e.circle(a.x,a.y,r*.7).fill(16777215);return}e.circle(a.x,a.y,r).fill(16777215).stroke({color:2912224,width:i})})}clearSelectionOutline(){this.showSelectionOutline(null,!0)}strokeOutline(){this.ants.clear();let e=this.outlineLoops;if(!e)return;let t=Math.max(this.zoom,1e-4),n=Math.max(1,typeof window<`u`&&window.devicePixelRatio||1),r=this.root.position.x,i=this.root.position.y,a=Z(),o=Math.ceil(dn*a-.01),s=o%2?.5:0,c=e=>((Math.floor((r+e*t)*n)+s)/n-r)/t,l=e=>((Math.floor((i+e*t)*n)+s)/n-i)/t,u=e.filter(e=>e&&e.length>=2).map(e=>e.map(e=>({x:c(e.x),y:l(e.y)}))),d={width:o/(t*n),alpha:1,cap:`butt`,join:`miter`};for(let e of u)pn(this.ants,e);this.ants.stroke({...d,color:16777215});for(let e of u){let n=fn*a/t;mn(this.ants,e,n,n,this.antsOffset*a/t)}this.ants.stroke({...d,color:0})}setTextBoxSuppressed(e){this.textBoxSuppressed=e,this.updateTextBox()}updateTextBox(){let e=this.doc.layers.find(e=>e.id===this.doc.activeLayerId),t=!this.textBoxSuppressed&&e?.kind===`text`&&e.visible?e.text:void 0,n=``,r=0,i=0,a=0,o=0;if(t){let e=Math.ceil(t.size*.5);r=t.x,i=t.y,a=Math.max(1,t.width-e*2),o=Math.max(1,t.height-e*2),n=`${r},${i},${a},${o},${this.zoom},${Z()}`}if(n===this.textBoxKey||(this.textBoxKey=n,this.textBox.clear(),!t))return;let s=Math.max(this.zoom,1e-4)/Z(),c=3/s,l=[{x:r-c,y:i-c},{x:r+a+c,y:i-c},{x:r+a+c,y:i+o+c},{x:r-c,y:i+o+c}];pn(this.textBox,l),this.textBox.stroke({width:on/s,color:16777215,alpha:.9,join:`miter`}),mn(this.textBox,l,cn/s,ln/s),this.textBox.stroke({width:sn/s,color:3900150,alpha:1,cap:`butt`,join:`miter`})}showTransformHandles(e){if(this.transformHandles.clear(),this.transformHandles.visible=!!e,!e)return;let t=8/this.zoom,n=t/2,r=[[e.x,e.y],[e.x+e.width/2,e.y],[e.x+e.width,e.y],[e.x+e.width,e.y+e.height/2],[e.x+e.width,e.y+e.height],[e.x+e.width/2,e.y+e.height],[e.x,e.y+e.height],[e.x,e.y+e.height/2]];for(let[e,i]of r)this.transformHandles.rect(e-n,i-n,t,t).fill(3900150).stroke({color:16777215,width:1/this.zoom});this.transformHandles.circle(e.x+e.width/2,e.y+e.height/2,t*.7).fill(3900150).stroke({color:16777215,width:1/this.zoom})}setVeilVisible(e){this.veil.visible=e,this.ants.visible=e}setSelectionTint(e){if(this.tintShape.clear(),!e){this.tintSprite&&(this.veil.removeChild(this.tintSprite),this.tintSprite.destroy(),this.tintSprite=null,this.raiseTop());return}this.tintSprite?this.tintSprite.texture=e:(this.tintSprite=new M(e),this.tintSprite.tint=9422847,this.tintSprite.alpha=.32,this.veil.addChildAt(this.tintSprite,0),this.raiseTop());let t=e.source;t&&t.scaleMode!==`nearest`&&(t.scaleMode=`nearest`,t.style.update()),this.tintSprite.anchor.set(0,0),this.tintSprite.position.set(0,0),this.tintSprite.scale.set(1,1),this.tintSprite.rotation=0}setSelectionTintFromLoops(e){if(this.tintSprite&&=(this.veil.removeChild(this.tintSprite),this.tintSprite.destroy(),null),this.tintShape.clear(),!e?.length)return;let t=!1;for(let n of e)!n||n.length<3||(this.tintShape.poly(n,!0),t=!0);t&&this.tintShape.fill({color:9422847,alpha:.32})}setSelectionTintOffset(e,t){this.tintSprite&&this.tintSprite.position.set(e,t)}setSelectionTintTransform(e,t,n,r,i,a,o,s=0,c=0){this.tintSprite&&(this.tintSprite.anchor.set(e/this.doc.width,t/this.doc.height),this.tintSprite.position.set(e+n,t+r),this.tintSprite.scale.set(i,a),this.tintSprite.rotation=o,this.tintSprite.skew.set(s,c))}setFloatingTexture(e,t=0,n=0){if(!e){this.floatingTexture=null,this.floatingQuad=null,this.floatingNet=null,this.syncFloatingMesh(),this.syncFloatingNet(),this.floating&&=(this.top.removeChild(this.floating),this.floating.destroy(),null);return}this.floating||(this.floating=new M(e),this.addUnderVeil(this.floating),this.raiseTop()),this.floating.texture=e,this.floating.position.set(t,n),this.floatingTexture=e,this.applySampling(),this.syncFloatingMesh(),this.syncFloatingNet()}setFloatingQuad(e){this.floatingQuad=e?[{...e[0]},{...e[1]},{...e[2]},{...e[3]}]:null,this.syncFloatingMesh()}setFloatingNet(e){this.floatingNet=e?e.map(e=>({...e})):null,this.syncFloatingNet()}syncFloatingNet(){let e=this.floatingTexture;if(!this.floatingNet||!e){this.netMeshObj&&=(this.top.removeChild(this.netMeshObj),this.netMeshObj.destroy(),null),this.netGeometry&&=(this.netGeometry.destroy(),null),this.floating&&!this.floatingQuad&&(this.floating.visible=!0);return}let t=jt(this.floatingNet);if(!this.netMeshObj||this.netMeshObj.texture!==e||!this.netGeometry){this.netMeshObj&&(this.top.removeChild(this.netMeshObj),this.netMeshObj.destroy()),this.netGeometry&&this.netGeometry.destroy(),this.netGeometry=new a({positions:t.positions,uvs:t.uvs,indices:t.indices});let n=new r({texture:e,geometry:this.netGeometry});this.addUnderVeil(n),this.netMeshObj=n,this.raiseTop()}else this.netGeometry.positions=t.positions;this.floating&&(this.floating.visible=!1)}syncFloatingMesh(){let e=this.floatingTexture;if(!this.floatingQuad||!e){this.floatingMesh&&=(this.top.removeChild(this.floatingMesh),this.floatingMesh.destroy(),null),this.floatingMeshGeometry&&=(this.floatingMeshGeometry.destroy(),null),this.floating&&(this.floating.visible=!this.floatingNet);return}if(!this.floatingMesh||this.floatingMesh.texture!==e){this.floatingMesh&&(this.top.removeChild(this.floatingMesh),this.floatingMesh.destroy()),this.floatingMeshGeometry&&this.floatingMeshGeometry.destroy(),this.floatingMeshGeometry=new Et({width:e.width,height:e.height,verticesX:24,verticesY:24});let t=new r({texture:e,geometry:this.floatingMeshGeometry});this.addUnderVeil(t),this.floatingMesh=t,this.raiseTop()}let t=this.floatingQuad;this.floatingMeshGeometry.setCorners(t[0].x,t[0].y,t[1].x,t[1].y,t[2].x,t[2].y,t[3].x,t[3].y),this.floatingMesh.position.set(0,0),this.floating&&(this.floating.visible=!1)}setFloatingTransform(e,t,n,r,i,a,o,s,c,l=0,u=0){this.floating&&(this.floating.anchor.set(e/this.floating.texture.width,t/this.floating.texture.height),this.floating.position.set(n+i,r+a),this.floating.scale.set(o,s),this.floating.rotation=c,this.floating.skew.set(l,u))}setStrokeClipTexture(e){this.strokeClipTexture=e,!(e&&!this.strokeOverlay)&&this.applyStrokeClip(e)}applyStrokeClip(e){if(this.strokeClipSprite&&=(this.strokeOverlay&&(this.strokeOverlay.mask=null),this.strokeClipSprite.destroy(),null),!e||!this.strokeOverlay)return;let t=new M(e);t.position.set(0,0),this.root.addChild(t),this.strokeOverlay.mask=t,this.strokeClipSprite=t}dispose(){this.destroyPreviewTargets(),this.clearLayerEffectTextures(),this.floatingMeshGeometry&&=(this.floatingMeshGeometry.destroy(),null),this.floatingMesh=null,this.root.destroy({children:!0}),this.strokeBuffer&&=(this.strokeBuffer.destroy(!0),null),this.strokeOverlay=null,this.strokeClipSprite=null,this.strokeClipTexture=null,this.outlineLoops=null}},gn=!1;function _n(){if(gn)return;gn=!0,Object.defineProperty(P.prototype,"resolution",{configurable:!0,get:()=>`inherit`,set:()=>{}});let e=_e.prototype;e.getBackTexture=function(e,t,n){let r=e.colorTexture.source._resolution,i=y.getOptimalTexture(t.width,t.height,r,!1),a=t.minX,o=t.minY;return n&&(a-=n.minX,o-=n.minY),this.renderer.renderTarget.copyToTexture(e,i,{x:Math.round(a*r),y:Math.round(o*r)},{width:Math.round(t.width*r),height:Math.round(t.height*r)},{x:0,y:0}),i}}function vn(e,t){let n=t.x-e.pivot.x,r=t.y-e.pivot.y,i=Math.cos(e.rotation+e.skewY)*e.scaleX,a=Math.sin(e.rotation+e.skewY)*e.scaleX,o=-Math.sin(e.rotation-e.skewX)*e.scaleY,s=Math.cos(e.rotation-e.skewX)*e.scaleY;return{x:e.pivot.x+e.offset.x+i*n+o*r,y:e.pivot.y+e.offset.y+a*n+s*r}}var Q=e(`dark`),yn=`paint.svelte.viewSettings.v2`;if(typeof window<`u`){try{let e=localStorage.getItem(yn);if(e){let t=JSON.parse(e);(t.checker===`bright`||t.checker===`dark`)&&Q.set(t.checker)}}catch{}Q.subscribe(e=>{try{let t={checker:e};localStorage.setItem(yn,JSON.stringify(t))}catch{}})}var bn=100;function xn(){return Math.max(window.devicePixelRatio||1,1)}var Sn=class{app;surfaces=new Rt;checkerDark=!1;scenes=new Map;activeScene=null;veilVisible=!0;transformHandlesVisible=!1;cssWidth=0;cssHeight=0;disposed=!1;unsubs=[];get viewWidth(){return this.cssWidth}get viewHeight(){return this.cssHeight}get ready(){return!!this.app}async init(e){_n();let n=new Qe;await n.init({canvas:e,preference:`webgl`,backgroundAlpha:0,antialias:!1,autoDensity:!0,useBackBuffer:!0,resolution:xn()}),this.app=n,n.ticker.add(this.followResolution),this.checkerDark=t(Q)===`dark`,this.surfaces.attach(n),this.wireRegistry();for(let e of c.all)this.addDoc(e);this.attachActive()}wireRegistry(){this.unsubs.push(c.events.on(i.opened,e=>this.addDoc(e))),this.unsubs.push(c.events.on(i.active,e=>this.attachActive(e.id??null))),this.unsubs.push(c.events.on(i.closed,e=>{let{id:t}=e;this.removeDoc(t)}))}addDoc(e){if(!this.scenes.has(e.id))try{let t=new hn(e,this.surfaces,this.checkerDark);t.setVeilVisible(this.veilVisible),t.setTextBoxSuppressed(this.textBoxSuppressed),this.scenes.set(e.id,t)}catch(t){typeof console<`u`&&console.error(`[EditorRenderer] could not build scene for doc "${e.name}":`,t)}}setCheckerTheme(e){this.checkerDark=e;for(let t of this.scenes.values())t.setCheckerTheme(e)}removeDoc(e){let t=this.scenes.get(e);if(t){this.activeScene===t&&(this.activeScene=null),t.dispose(),this.scenes.delete(e),this.disposeSelectionMask(t.doc);for(let e of t.doc.layers)this.surfaces.dispose(e.surfaceId)}}ensureSelectionMask(e){let t=e.selection.maskId;if(t&&this.surfaces.has(t))return t;let n=this.surfaces.create(e.width,e.height);return e.selection.maskId=n,n}disposeSelectionMask(e){let t=e.selection.maskId;t&&(this.surfaces.has(t)&&this.surfaces.dispose(t),e.selection.maskId=null)}attachActive(e=c.activeId){if(this.disposed||!this.app||(this.activeScene&&=(this.app.stage.removeChild(this.activeScene.root),null),e===null))return;let t=this.scenes.get(e);t&&(this.activeScene=t,this.app.stage.addChild(t.root),this.refreshActiveView(),this.refreshActiveSelection())}setSelectionVeilVisible(e){this.veilVisible=e;for(let t of this.scenes.values())t.setVeilVisible(e)}refreshActiveView(){let e=c.active;if(!e)return;let t=this.activeScene;t&&t.applyView(e.view.zoom,e.view.panX,e.view.panY)}getActiveStroke(){return!this.activeScene||!c.active?null:this.activeScene.ensureStroke()}setStrokeOverlayPosition(){this.activeScene?.setStrokeOverlayPosition()}textBoxSuppressed=!0;setTextBoxSuppressed(e){this.textBoxSuppressed=e;for(let t of this.scenes.values())t.setTextBoxSuppressed(e)}rebuildActiveLayers(){this.activeScene&&this.activeScene.resync(this.surfaces)}refreshLayerEffects(e){this.activeScene?.refreshLayerEffects(e)}exportTextureFor(e){return this.activeScene?.exportTextureFor(e)??null}setActiveLayerPreview(e,t=null){this.activeScene?.setActiveLayerPreview(e,t)}refreshActiveSelection(){if(!this.app)return;let e=c.active,t=this.activeScene;if(!e||!t)return;let n=e.selection;if(!n.active){t.showSelectionOutline(null,!0),t.showTransformHandles(null),t.setStrokeClipTexture(null),t.setSelectionTint(null);return}let r=this.selectionOutlineLoops(e);t.showSelectionOutline(r,!0),n.bounds??n.rect??(r?.length&&(()=>{let e=r.flat(),t=e.map(e=>e.x),n=e.map(e=>e.y);return{x:Math.min(...t),y:Math.min(...n),width:Math.max(...t)-Math.min(...t),height:Math.max(...n)-Math.min(...n)}})()),t.showTransformHandles(null);let i=n.maskId&&this.surfaces.has(n.maskId)?this.surfaces.getTexture(n.maskId):null;t.setStrokeClipTexture(i),this.usesGeometryTint(n)?t.setSelectionTintFromLoops(r):t.setSelectionTint(i)}getActiveSelectionBounds(){let e=c.active;if(!e?.selection.active)return null;let t=e.selection.bounds??e.selection.rect;if(t)return t;let n=this.selectionOutlineLoops(e);if(!n?.length)return null;let r=n.flat(),i=r.map(e=>e.x),a=r.map(e=>e.y);return{x:Math.min(...i),y:Math.min(...a),width:Math.max(...i)-Math.min(...i),height:Math.max(...a)-Math.min(...a)}}previewSelectionOutline(e,t=!1){this.activeScene&&this.activeScene.showSelectionOutline(e,t)}previewPolygonVertices(e,t=4,n=!1){this.activeScene?.showDraftVertices(e,t,n)}setActiveFloating(e,t=0,n=0){this.activeScene?.setFloatingTexture(e,t,n)}setActiveFloatingQuad(e){this.activeScene?.setFloatingQuad(e)}setActiveFloatingNet(e){this.activeScene?.setFloatingNet(e)}setActiveFloatingTransform(e,t,n,r,i,a,o,s=0,l=0){let u=c.active?.selection.bounds;u&&this.activeScene?.setFloatingTransform(e-u.x,t-u.y,e,t,n,r,i,a,o,s,l)}setTransformHandlesVisible(e){this.transformHandlesVisible=e,this.activeScene?.showTransformHandles(null)}setActiveTintOffset(e,t){this.activeScene?.setSelectionTintOffset(e,t)}setActiveTintTransform(e,t,n,r,i,a,o,s=0,c=0){this.activeScene?.setSelectionTintTransform(e,t,n,r,i,a,o,s,c)}setSelectionPreviewMask(e){!this.activeScene||!this.surfaces.has(e)||this.activeScene.setSelectionTint(this.surfaces.getTexture(e))}previewMovedSelectionOutline(e,t){let n=c.active;if(!n||!this.activeScene)return;let r=this.selectionOutlineLoops(n);if(!r)return;let i=r.map(n=>n.map(n=>({x:n.x+e,y:n.y+t})));this.activeScene.showSelectionOutline(i,!0),this.usesGeometryTint(n.selection)&&this.activeScene.setSelectionTintFromLoops(i)}previewTransformedSelectionOutline(e,t,n,r,i,a=0,o=0){let s=c.active;if(!s||!this.activeScene)return;let l=this.selectionOutlineLoops(s);if(!l)return;let u={pivot:e,offset:t,scaleX:n,scaleY:r,rotation:i,skewX:a,skewY:o},d=l.map(e=>e.map(e=>vn(u,e)));this.activeScene.showSelectionOutline(d,!0),this.usesGeometryTint(s.selection)&&this.activeScene.setSelectionTintFromLoops(d)}previewWarpedSelectionOutline(e){let t=c.active;if(!t||!this.activeScene)return;if(!e){this.refreshActiveSelection();return}let n=this.selectionOutlineLoops(t);if(!n)return;let r=t=>{let n=e.h,r=n[6]*t.x+n[7]*t.y+n[8]||1;return{x:(n[0]*t.x+n[1]*t.y+n[2])/r,y:(n[3]*t.x+n[4]*t.y+n[5])/r}},i=n.map(e=>e.map(r));this.activeScene.showSelectionOutline(i,!0),t.selection.inverted||this.activeScene.setSelectionTintFromLoops(i)}usesGeometryTint(e){return e.kind===`rect`&&!e.composite&&!e.inverted}selectionOutlineLoops(e){let t=[],n=this.committedShapeLoops(e);n&&t.push(...n);let r=e.selection;return!r.composite&&r.inverted&&t.push([{x:0,y:0},{x:e.width,y:0},{x:e.width,y:e.height},{x:0,y:e.height}]),t.length?t:null}committedShapeLoops(e){let t=e.selection;if(t.composite)return t.outlineLoops?.length?t.outlineLoops:null;if((t.kind===`ellipse`||t.kind===`lasso`)&&t.maskId&&this.surfaces.has(t.maskId)){let t=this.pixelShapeLoops(e);if(t?.length)return t}let n=o(t.kind,t.rect,t.points);return n.length?[n]:null}pixelLoopsCache=null;pixelShapeLoops(e){let t=e.selection;if(!t.maskId)return null;let n=[e.id,e.width,e.height,t.maskId,t.kind,JSON.stringify(t.rect),t.points?t.points.length+`:`+t.points.reduce((e,t,n)=>e+t.x*(n+1)+t.y*(n+7),0):``].join(`|`);if(this.pixelLoopsCache?.key===n)return this.pixelLoopsCache.loops;let r=this.computeMaskOutline(t.maskId,e.width,e.height);return this.pixelLoopsCache={key:n,loops:r},r}computeMaskOutline(e,t,n){if(!this.app)return[];let{pixels:r,width:i,height:a}=s(this,this.surfaces.getTexture(e),t,n);return i!==t||a!==n?[]:f(r,t,n)}setActiveLayerFilterPreview(e){e&&p(),this.activeScene?.setActiveLayerFilter(e)}setActiveLayerTexturePreview(e){e?(p(),this.activeScene?.setActiveLayerFilter(null,e)):this.activeScene?.setActiveLayerFilter(null)}hasActiveLayerFilterPreview(){return this.activeScene?.hasActiveLayerFilter()??!1}resize(e,t,n){this.cssWidth=e,this.cssHeight=t,this.onResizeApply=n??null;let r=performance.now(),i=this.lastResizeAt+bn-r;i<=0&&this.resizeTimer===null?this.applyResize(r):this.resizeTimer===null&&(this.resizeTimer=setTimeout(()=>{this.resizeTimer=null,this.applyResize(performance.now())},Math.max(0,i)))}lastResizeAt=-1/0;onResizeApply=null;resizeTimer=null;followResolution=()=>{!this.app||!this.cssWidth||!this.cssHeight||this.resizeTimer!==null||xn()!==this.app.renderer.resolution&&this.applyResize(performance.now())};applyResize(e){if(this.lastResizeAt=e,!this.app||this.disposed)return;this.onResizeApply?.(this.cssWidth,this.cssHeight),this.onResizeApply=null;let{width:t,height:n}=this.app.renderer.screen,r=xn();(t!==this.cssWidth||n!==this.cssHeight||r!==this.app.renderer.resolution)&&this.app.renderer.resize(this.cssWidth,this.cssHeight,r),this.app.render()}dispose(){this.disposed=!0,this.resizeTimer!==null&&clearTimeout(this.resizeTimer);for(let e of this.unsubs)e();this.unsubs=[];for(let e of this.scenes.values())e.dispose();this.scenes.clear(),this.surfaces.disposeAll(),this.app&&this.app.destroy(!0,{children:!0,texture:!0,textureSource:!0})}},$=null,Cn=null,wn=new Promise(e=>{Cn=e});async function Tn(e){return $&&$.ready?$:($||=new Sn,await $.init(e),Cn?.($),$)}function En(){if(!$)throw Error(`EditorRenderer not initialised yet.`);return $}function Dn(){return!!$}export{kt as C,Ot as S,Kt as _,Q as a,W as b,en as c,K as d,q as f,Zt as g,Qt as h,wn as i,nn as l,qt as m,Dn as n,vn as o,$t as p,Tn as r,tn as s,En as t,rn as u,Xt as v,At as w,Ft as x,G as y};