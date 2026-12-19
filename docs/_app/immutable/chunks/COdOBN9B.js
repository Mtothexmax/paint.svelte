import{a as e,c as t,o as n,s as r,u as i}from"./CvSB1GS_.js";import{C as a,J as o,V as s,Y as c,at as l,d as u,f as d,i as f,it as p,m,s as h,t as g,x as _}from"./CbyuEfBk.js";import{n as v}from"./C5KliPnI.js";import{t as y}from"./Bj4g9K4z.js";var b=`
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
`,x=`in vec2 aPosition;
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
`,S=`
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
}`,C=class extends f{constructor(e){let t=e.gpu,n=w({source:S,...t}),r=d.from({vertex:{source:n,entryPoint:`mainVertex`},fragment:{source:n,entryPoint:`mainFragment`}}),i=e.gl,a=w({source:b,...i}),o=m.from({vertex:x,fragment:a}),c=new u({uBlend:{value:1,type:`f32`}});super({gpuProgram:r,glProgram:o,blendRequired:!0,resources:{blendUniforms:c,uBackTexture:s.EMPTY}})}};function w(e){let{source:t,functions:n,main:r}=e;return t.replace(`{FUNCTIONS}`,n).replace(`{MAIN}`,r)}var T=`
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
    `,E=`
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
	`,D=class extends C{constructor(){super({gl:{functions:`
                ${T}

                vec3 blendColor(vec3 base, vec3 blend,  float opacity)
                {
                    return (setLuminosity(blend, getLuminosity(base)) * opacity + base * (1.0 - opacity));
                }
                `,main:`
                finalColor = vec4(blendColor(back.rgb, front.rgb,front.a), blendedAlpha) * uBlend;
                `},gpu:{functions:`
                ${E}

                fn blendColorOpacity(base:vec3<f32>,  blend:vec3<f32>,  opacity:f32) -> vec3<f32>
                {
                    return (setLuminosity(blend, getLuminosity(base)) * opacity + base * (1.0 - opacity));
                }
                `,main:`
                out = vec4<f32>(blendColorOpacity(back.rgb, front.rgb, front.a), blendedAlpha) * blendUniforms.uBlend;
                `}})}};D.extension={name:`color`,type:p.BlendMode};var ee=class extends C{constructor(){super({gl:{functions:`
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
            `}})}};ee.extension={name:`color-burn`,type:p.BlendMode};var te=class extends C{constructor(){super({gl:{functions:`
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
                `}})}};te.extension={name:`color-dodge`,type:p.BlendMode};var ne=class extends C{constructor(){super({gl:{functions:`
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
                `}})}};ne.extension={name:`darken`,type:p.BlendMode};var re=class extends C{constructor(){super({gl:{functions:`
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
            `}})}};re.extension={name:`difference`,type:p.BlendMode};var O=class extends C{constructor(){super({gl:{functions:`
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
            `}})}};O.extension={name:`divide`,type:p.BlendMode};var k=class extends C{constructor(){super({gl:{functions:`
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
            `}})}};k.extension={name:`exclusion`,type:p.BlendMode};var A=class extends C{constructor(){super({gl:{functions:`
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
                `}})}};A.extension={name:`hard-light`,type:p.BlendMode};var j=class extends C{constructor(){super({gl:{functions:`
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
            `}})}};j.extension={name:`hard-mix`,type:p.BlendMode};var M=class extends C{constructor(){super({gl:{functions:`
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
            `}})}};M.extension={name:`lighten`,type:p.BlendMode};var N=class extends C{constructor(){super({gl:{functions:`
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
                `}})}};N.extension={name:`linear-burn`,type:p.BlendMode};var P=class extends C{constructor(){super({gl:{functions:`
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
            `}})}};P.extension={name:`linear-dodge`,type:p.BlendMode};var F=class extends C{constructor(){super({gl:{functions:`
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
            `}})}};F.extension={name:`linear-light`,type:p.BlendMode};var I=class extends C{constructor(){super({gl:{functions:`
                ${T}

                vec3 blendLuminosity(vec3 base, vec3 blend,  float opacity)
                {
                    vec3 blendLuminosity = setLuminosity(base, getLuminosity(blend));
                    return (blendLuminosity * opacity + base * (1.0 - opacity));
                }
                `,main:`
                finalColor = vec4(blendLuminosity(back.rgb, front.rgb,front.a), blendedAlpha) * uBlend;
                `},gpu:{functions:`
                ${E}

                fn blendLuminosity(base:vec3<f32>,  blend:vec3<f32>,  opacity:f32) -> vec3<f32>
                {
                    let blendLuminosity: vec3<f32> = setLuminosity(base, getLuminosity(blend));
                    return (blendLuminosity * opacity + base * (1.0 - opacity));
                }
            `,main:`
                out = vec4<f32>(blendLuminosity(back.rgb, front.rgb, front.a), blendedAlpha) * blendUniforms.uBlend;
            `}})}};I.extension={name:`luminosity`,type:p.BlendMode};var L=class extends C{constructor(){super({gl:{functions:`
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
            `}})}};L.extension={name:`negation`,type:p.BlendMode};var R=class extends C{constructor(){super({gl:{functions:`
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
                `}})}};R.extension={name:`overlay`,type:p.BlendMode};var z=class extends C{constructor(){super({gl:{functions:`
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
                `}})}};z.extension={name:`pin-light`,type:p.BlendMode};var B=class extends C{constructor(){super({gl:{functions:`
                ${T}

                vec3 blendSaturation(vec3 base, vec3 blend,  float opacity)
                {
                    vec3 blendSaturation = setLuminosity(setSaturation(base, getSaturation(blend)), getLuminosity(base));
                    return (blendSaturation * opacity + base * (1.0 - opacity));
                }
            `,main:`
                finalColor = vec4(blendSaturation(back.rgb, front.rgb, front.a), blendedAlpha) * uBlend;
            `},gpu:{functions:`
                ${E}

                fn blendSaturation(base:vec3<f32>,  blend:vec3<f32>,  opacity:f32) -> vec3<f32>
                {
                    let blendSaturation = setLuminosity(setSaturation(base, getSaturation(blend)), getLuminosity(base));
                    return (blendSaturation * opacity + base * (1.0 - opacity));
                }
            `,main:`
                out = vec4<f32>(blendSaturation(back.rgb, front.rgb, front.a), blendedAlpha) * blendUniforms.uBlend;
            `}})}};B.extension={name:`saturation`,type:p.BlendMode};var V=class extends C{constructor(){super({gl:{functions:`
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
                `}})}};V.extension={name:`soft-light`,type:p.BlendMode};var H=class extends C{constructor(){super({gl:{functions:`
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
                `}})}};H.extension={name:`subtract`,type:p.BlendMode};var U=class extends C{constructor(){super({gl:{functions:`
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
                `}})}};U.extension={name:`vivid-light`,type:p.BlendMode};var W=class e extends i{constructor(...e){super({});let t=e[0]??{};typeof t==`number`&&(o(c,`PlaneGeometry constructor changed please use { width, height, verticesX, verticesY } instead`),t={width:t,height:e[1],verticesX:e[2],verticesY:e[3]}),this.build(t)}build(t){t={...e.defaultOptions,...t},this.verticesX=this.verticesX??t.verticesX,this.verticesY=this.verticesY??t.verticesY,this.width=this.width??t.width,this.height=this.height??t.height;let n=this.verticesX*this.verticesY,r=[],i=[],a=[],o=this.verticesX-1,s=this.verticesY-1,c=this.width/o,l=this.height/s;for(let e=0;e<n;e++){let t=e%this.verticesX,n=e/this.verticesX|0;r.push(t*c,n*l),i.push(t/o,n/s)}let u=o*s;for(let e=0;e<u;e++){let t=e%o,n=e/o|0,r=n*this.verticesX+t,i=n*this.verticesX+t+1,s=(n+1)*this.verticesX+t,c=(n+1)*this.verticesX+t+1;a.push(r,i,s,i,c,s)}this.buffers[0].data=new Float32Array(r),this.buffers[1].data=new Float32Array(i),this.indexBuffer.data=new Uint32Array(a),this.buffers[0].update(),this.buffers[1].update(),this.indexBuffer.update()}};W.defaultOptions={width:100,height:100,verticesX:10,verticesY:10};var ie=W;function ae(e,t,n,r){let i=n.buffers[0],a=i.data,{verticesX:o,verticesY:s}=n,c=e/(o-1),l=t/(s-1),u=0,d=r[0],f=r[1],p=r[2],m=r[3],h=r[4],g=r[5],_=r[6],v=r[7],y=r[8];for(let e=0;e<a.length;e+=2){let t=u%o*c,n=(u/o|0)*l,r=d*t+f*n+p,i=m*t+h*n+g,s=_*t+v*n+y;a[e]=r/s,a[e+1]=i/s,u++}i.update()}function G(e,t){let n=t[0],r=t[1],i=t[2],a=t[3],o=t[4],s=t[5],c=t[6],l=t[7],u=t[8];return e[0]=o*u-s*l,e[1]=i*l-r*u,e[2]=r*s-i*o,e[3]=s*c-a*u,e[4]=n*u-i*c,e[5]=i*a-n*s,e[6]=a*l-o*c,e[7]=r*c-n*l,e[8]=n*o-r*a,e}function K(e,t,n){let r=t[0],i=t[1],a=t[2],o=t[3],s=t[4],c=t[5],l=t[6],u=t[7],d=t[8],f=n[0],p=n[1],m=n[2],h=n[3],g=n[4],_=n[5],v=n[6],y=n[7],b=n[8];return e[0]=f*r+p*o+m*l,e[1]=f*i+p*s+m*u,e[2]=f*a+p*c+m*d,e[3]=h*r+g*o+_*l,e[4]=h*i+g*s+_*u,e[5]=h*a+g*c+_*d,e[6]=v*r+y*o+b*l,e[7]=v*i+y*s+b*u,e[8]=v*a+y*c+b*d,e}function oe(e,t,n){let r=n[0],i=n[1],a=n[2];return e[0]=t[0]*r+t[1]*i+t[2]*a,e[1]=t[3]*r+t[4]*i+t[5]*a,e[2]=t[6]*r+t[7]*i+t[8]*a,e}var se=[0,0,0,0,0,0,0,0,0],ce=[0,0,0],q=[0,0,0];function J(e,t,n,r,i,a,o,s,c){let l=se;l[0]=t,l[1]=r,l[2]=a,l[3]=n,l[4]=i,l[5]=o,l[6]=1,l[7]=1,l[8]=1;let u=G(e,l);q[0]=s,q[1]=c,q[2]=1;let d=oe(ce,u,q),f=e;return e[0]=d[0],e[1]=0,e[2]=0,e[3]=0,e[4]=d[1],e[5]=0,e[6]=0,e[7]=0,e[8]=d[2],K(e,f,l)}var le=[0,0,0,0,0,0,0,0,0],ue=[0,0,0,0,0,0,0,0,0];function de(e,t,n,r,i,a,o,s,c,l,u,d,f,p,m,h,g){let _=J(le,t,n,a,o,l,u,p,m),v=J(ue,r,i,s,c,d,f,h,g);return K(e,G(_,_),v)}var Y=class extends ie{constructor(e){super(e),this._projectionMatrix=[0,0,0,0,0,0,0,0,0];let{width:t,height:n}=e;this.corners=[0,0,t,0,t,n,0,n]}setCorners(e,t,n,r,i,a,o,s){let c=this.corners;c[0]=e,c[1]=t,c[2]=n,c[3]=r,c[4]=i,c[5]=a,c[6]=o,c[7]=s,this.updateProjection()}updateProjection(){let{width:e,height:t}=this,n=this.corners,r=de(this._projectionMatrix,0,0,n[0],n[1],e,0,n[2],n[3],e,t,n[4],n[5],0,t,n[6],n[7]);ae(e,t,this,r)}};function X(e){let t=1-e;return[t*t*t,3*t*t*e,3*t*e*e,e*e*e]}function fe(e,t,n){let r=X(t),i=X(n),a=0,o=0;for(let t=0;t<4;t++)for(let n=0;n<4;n++){let s=i[t]*r[n],c=e[t*4+n];a+=s*c.x,o+=s*c.y}return{x:a,y:o}}function pe(e){let[t,n,r,i]=e,a=[];for(let e=0;e<4;e++){let o=e/3;for(let e=0;e<4;e++){let s=e/3,c={x:t.x+(n.x-t.x)*s,y:t.y+(n.y-t.y)*s},l={x:i.x+(r.x-i.x)*s,y:i.y+(r.y-i.y)*s};a.push({x:c.x+(l.x-c.x)*o,y:c.y+(l.y-c.y)*o})}}return a}function me(e,t,n){return e.map(e=>({x:e.x+t,y:e.y+n}))}function he(e,t=32){let n=new Float32Array(t*t*2),r=new Float32Array(t*t*2);for(let i=0;i<t;i++){let a=i/(t-1);for(let o=0;o<t;o++){let s=o/(t-1),c=fe(e,s,a),l=(i*t+o)*2;n[l]=c.x,n[l+1]=c.y,r[l]=s,r[l+1]=a}}let i=new Uint32Array((t-1)*(t-1)*6),a=0;for(let e=0;e<t-1;e++)for(let n=0;n<t-1;n++){let r=e*t+n,o=r+1,s=r+t,c=s+1;i[a++]=r,i[a++]=o,i[a++]=c,i[a++]=r,i[a++]=c,i[a++]=s}return{positions:n,uvs:r,indices:i}}l.add(D,ee,te,ne,re,O,k,A,j,M,N,F,P,I,L,R,z,B,V,H,U);var Z=32,ge=`#version 300 es
in vec2 aPosition;
in vec2 aTile;
out vec2 vTile;
void main() {
	vTile = aTile;
	gl_Position = vec4(aPosition, 0.0, 1.0);
}`,_e=`#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;
in vec2 vTile;
uniform sampler2D uA;
uniform sampler2D uB;
uniform float uHasB;
uniform vec2 uSize;
out vec4 finalColor;
void main() {
	ivec2 size = ivec2(uSize);
	ivec2 from = ivec2(floor(vTile)) * ${Z};
	ivec2 to = min(from + ${Z}, size);
	for (int y = from.y; y < to.y; y++) {
		for (int x = from.x; x < to.x; x++) {
			vec4 a = texelFetch(uA, ivec2(x, y), 0);
			vec4 b = uHasB > 0.5 ? texelFetch(uB, ivec2(x, y), 0) : vec4(0.0);
			if (a != b) { finalColor = vec4(1.0); return; }
		}
	}
	finalColor = vec4(0.0);
}`,Q=null;function ve(e,r,i){let{width:o,height:s}=r,c=Math.ceil(o/Z),l=Math.ceil(s/Z),u=n(c,l);Q??=m.from({vertex:ge,fragment:_e,name:`surface-diff`});let d=new h({glProgram:Q,resources:{uA:r.source,uB:(i??r).source,diffUniforms:{uHasB:{type:`f32`,value:+!!i},uSize:{type:`vec2<f32>`,value:new Float32Array([o,s])}}}}),f=new g({attributes:{aPosition:new Float32Array([-1,-1,3,-1,-1,3]),aTile:new Float32Array([0,0,c*2,0,0,l*2])}}),p=new t({geometry:f,shader:d}),v=new a;v.addChild(p),e.renderer.render({container:v,target:u,clear:!0}),v.destroy({children:!0}),f.destroy(),d.destroy();let y=new _(u),{pixels:b}=e.renderer.extract.pixels({target:y,resolution:1});y.destroy(),u.destroy(!0);let x=c,S=l,C=-1,w=-1;for(let e=0;e<l;e++)for(let t=0;t<c;t++)b[(e*c+t)*4+3]&&(t<x&&(x=t),t>C&&(C=t),e<S&&(S=e),w=e);if(C<0)return null;let T=x*Z,E=S*Z;return{x:T,y:E,width:Math.min(o,(C+1)*Z)-T,height:Math.min(s,(w+1)*Z)-E}}var ye={overlay:0,darken:1,lighten:2,"color-dodge":3,"color-burn":4,"hard-light":5,"soft-light":6,difference:7,exclusion:8,multiply:9,screen:10,add:11};function be(e){let t=ye[e];return typeof t==`number`?t:null}var xe=`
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
`,Se=class extends f{constructor(e,t){super({glProgram:m.from({vertex:y,fragment:xe,name:`layer-blend`}),resources:{blendStatics:new u({uMode:{value:e,type:`f32`}}),uBackdrop:t.source}})}};function $(e=``){let t;return t=typeof crypto<`u`&&typeof crypto.randomUUID==`function`?crypto.randomUUID():`${Date.now().toString(36)}-${Math.random().toString(36).slice(2,10)}`,e?`${e}-${t}`:t}var Ce={normal:`normal`,multiply:`multiply`,screen:`screen`,overlay:`overlay`,darken:`darken`,lighten:`lighten`,"color-dodge":`color-dodge`,"color-burn":`color-burn`,"hard-light":`hard-light`,"soft-light":`soft-light`,difference:`difference`,exclusion:`exclusion`,add:`add`},we=class{app=null;surfaces=new Map;packed=new Map;attach(e){this.app=e}requireApp(){if(!this.app)throw Error(`SurfaceStore has no Application attached.`);return this.app}render(e,t,n){this.requireApp().renderer.render({container:e,target:t,clear:n})}create(t,n,r){let i=$(`sfc`),a=e(t,n);return this.surfaces.set(i,a),r!==void 0&&this.fill(i,r),i}restoreCopy(t,n){let r=this.getTexture(n);this.packed.has(t)&&this.dispose(t);let i=this.surfaces.get(t);(!i||i.width!==r.width||i.height!==r.height)&&(i&&i.destroy(!0),i=e(r.width,r.height),this.surfaces.set(t,i)),this.copyPixels(r,{x:0,y:0,width:r.width,height:r.height},i,0,0)}copyPixels(e,t,n,r,i){this.requireApp().renderer.renderTarget.copyToTexture(e,n,{x:Math.round(t.x),y:Math.round(t.y)},{width:Math.round(t.width),height:Math.round(t.height)},{x:r,y:i})}clear(e){this.render(new a,this.getTexture(e),!0)}createFromBitmap(t){let n=s.from(t),r=n.width,i=n.height,a=$(`sfc`),o=e(r,i);this.surfaces.set(a,o);let c=new _(n);return this.render(c,o,!0),c.destroy(),n.destroy(),a}adopt(e){let t=$(`sfc`);return this.surfaces.set(t,e),t}release(e){this.surfaces.delete(e)}has(e){return this.surfaces.has(e)||this.packed.has(e)}getTexture(e){let t=this.surfaces.get(e);if(t)return t;if(this.packed.has(e))return this.unpack(e);throw Error(`Unknown surface: ${e}`)}isPacked(e){return this.packed.has(e)}bytesOf(e){let t=this.packed.get(e),n=t?t.patch:this.surfaces.get(e);return n?n.width*n.height*r():0}pack(e,t,n){let r=this.surfaces.get(e);if(!r)return;let{width:i,height:a}=r,o=t!==null&&t!==e&&this.has(t)&&!this.restsOn(t,e)?t:null;if(o){let e=this.packed.get(o)??this.surfaces.get(o);(e.width!==i||e.height!==a)&&(o=null)}o!==t&&(n=void 0);let s=n??ve(this.requireApp(),r,o?this.getTexture(o):null);if(s&&s.width===i&&s.height===a){this.surfaces.delete(e),this.packed.set(e,{width:i,height:a,base:null,rect:s,patch:r});return}let c=s?this.cut(r,s):null;this.surfaces.delete(e),r.destroy(!0),this.packed.set(e,{width:i,height:a,base:o,rect:s??{x:0,y:0,width:0,height:0},patch:c})}unpackFrom(e,t){let n=this.packed.get(e);return n?(this.unpack(e),n.base===t&&n.patch?n.rect:null):null}restsOn(e,t){for(let n=e;n;n=this.packed.get(n)?.base??null)if(n===t)return!0;return!1}unpack(t){let n=this.packed.get(t),r=n.patch&&n.rect.width===n.width&&n.rect.height===n.height,i;if(r)i=n.patch;else{let r=[],a=t;for(;a&&this.packed.has(a);){let e=this.packed.get(a);r.push(e),a=e.base}i=e(n.width,n.height),a&&this.copyPixels(this.getTexture(a),{x:0,y:0,width:n.width,height:n.height},i,0,0);for(let e of r.reverse()){if(!e.patch)continue;let t={x:0,y:0,width:e.rect.width,height:e.rect.height};this.copyPixels(e.patch,t,i,e.rect.x,e.rect.y)}n.patch?.destroy(!0)}return this.packed.delete(t),this.surfaces.set(t,i),i}cut(t,n){let r=e(n.width,n.height);return this.copyPixels(t,n,r,0,0),r}fill(e,t){let n=this.getTexture(e),r=new v;r.rect(0,0,n.width,n.height).fill(t),this.render(r,n,!0),r.destroy()}copyRegion(e,t){let n=$(`sfc`);return this.surfaces.set(n,this.cut(this.getTexture(e),t)),n}blitRegion(e,t,n,r,i=`normal`,o=1){let s=this.getTexture(e),c=this.getTexture(t),l=new _(s);l.position.set(n,r),l.blendMode=i,l.alpha=o;let u=new a;u.addChild(l),this.render(u,c,!1),u.destroy({children:!0})}compositeLayer(e,t,n,r){this.compositeTexture(this.getTexture(e),t,n,r)}compositeTexture(e,t,n,r){let i=this.getTexture(t),o=Math.max(0,Math.min(1,n)),s=be(r);if(s===null){let t=new _(e);t.alpha=o,t.blendMode=Ce[r]??`normal`;let n=new a;n.addChild(t),this.render(n,i,!1),n.destroy({children:!0});return}let c=this.copyRegion(t,{x:0,y:0,width:i.width,height:i.height}),l=new _(e);l.alpha=o;let u=new Se(s,this.getTexture(c));l.filters=[u];let d=new a;d.addChild(l),this.render(d,i,!1),d.destroy({children:!0}),u.destroy(),this.dispose(c)}blitPerspective(e,n,r,i=`normal`){let o=this.getTexture(e),s=this.getTexture(n),c=new Y({width:o.width,height:o.height,verticesX:24,verticesY:24});c.setCorners(r[0].x,r[0].y,r[1].x,r[1].y,r[2].x,r[2].y,r[3].x,r[3].y);let l=new t({texture:o,geometry:c});l.blendMode=i;let u=new a;u.addChild(l),this.render(u,s,!1),u.destroy({children:!0}),c.destroy()}blitNet(e,n,r,o=`normal`){let s=this.getTexture(e),c=this.getTexture(n),l=he(r),u=new i({positions:l.positions,uvs:l.uvs,indices:l.indices}),d=new t({texture:s,geometry:u});d.blendMode=o;let f=new a;f.addChild(d),this.render(f,c,!1),f.destroy({children:!0}),u.destroy()}blitTransformed(e,t,n,r,i,o,s,c,l,u,d,f=`normal`,p=0,m=0){let h=new _(this.getTexture(e));h.anchor.set(n/h.texture.width,r/h.texture.height),h.position.set(i+s,o+c),h.scale.set(l,u),h.rotation=d,h.skew.set(p,m),h.blendMode=f;let g=new a;g.addChild(h),this.render(g,this.getTexture(t),!1),g.destroy({children:!0})}renderInto(e,t,n=!1){this.render(t,e,n)}dispose(e){if(!this.has(e))return;for(let[t,n]of[...this.packed])n.base===e&&this.unpack(t);let t=this.packed.get(e);if(t){t.patch?.destroy(!0),this.packed.delete(e);return}this.surfaces.get(e).destroy(!0),this.surfaces.delete(e)}disposeAll(){for(let e of this.surfaces.values())e.destroy(!0);this.surfaces.clear();for(let e of this.packed.values())e.patch?.destroy(!0);this.packed.clear()}};export{fe as a,me as c,be as i,Y as l,we as n,pe as o,$ as r,he as s,Ce as t,C as u};