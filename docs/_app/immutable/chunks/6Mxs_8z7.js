import{wt as e}from"./O9tsbdb3.js";import{t}from"./HclGiUj8.js";import"./DtzeksiE.js";import{J as n,T as r,Y as i,f as a,i as o,l as s,m as c}from"./CLSBDHIz.js";import{c as l,l as u,s as d,u as f}from"./B4z8S-09.js";import{a as p,i as m,l as h,n as g,s as _}from"./CvUQkqWt.js";import{n as v}from"./BV-i02jY.js";var y={5:[.153388,.221461,.250301],7:[.071303,.131514,.189879,.214607],9:[.028532,.067234,.124009,.179044,.20236],11:[.0093,.028002,.065984,.121703,.175713,.198596],13:[.002406,.009255,.027867,.065666,.121117,.174868,.197641],15:[489e-6,.002403,.009246,.02784,.065602,.120999,.174697,.197448]},ee=[`in vec2 vBlurTexCoords[%size%];`,`uniform sampler2D uTexture;`,`out vec4 finalColor;`,`void main(void)`,`{`,`    %blur%`,`}`].join(`
`);function te(e){let t=y[e],n=t.length,r=``;for(let i=0;i<e;i++){let a=i===0?`finalColor = `:`    + `,o=i<n?i:e-i-1,s=`texture(uTexture, vBlurTexCoords[%index%]) * %value%`.replace(`%index%`,i.toString()).replace(`%value%`,t[o].toString());r+=`${a}${s}
`}return ee.replace(`%blur%`,`${r};`).replace(`%size%`,e.toString())}var ne=`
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
    }`;function b(e,t){let n=Math.ceil(e/2),r=ne,i=``,a;a=t?`vBlurTexCoords[%index%] =  textureCoord + vec2(%sampleIndex% * pixelStrength, 0.0);`:`vBlurTexCoords[%index%] =  textureCoord + vec2(0.0, %sampleIndex% * pixelStrength);`;for(let t=0;t<e;t++){let e=a.replace(`%index%`,t.toString());e=e.replace(`%sampleIndex%`,`${t-(n-1)}.0`),i+=e,i+=`
`}return r=r.replace(`%blur%`,i),r=r.replace(`%size%`,e.toString()),r=r.replace(`%dimension%`,t?`z`:`w`),r}function re(e,t){let n=b(t,e),r=te(t);return c.from({vertex:n,fragment:r,name:`blur-${e?`horizontal`:`vertical`}-pass-filter`})}var ie=`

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
`;function ae(e,t){let n=y[t],r=n.length,i=[],o=[],s=[];for(let a=0;a<t;a++){i[a]=`@location(${a}) offset${a}: vec2<f32>,`,e?o[a]=`filteredCord + vec2(${a-r+1} * pixelStrength, 0.0),`:o[a]=`filteredCord + vec2(0.0, ${a-r+1} * pixelStrength),`;let c=n[a<r?a:t-a-1].toString();s[a]=`finalColor += textureSample(uTexture, uSampler, offset${a}) * ${c};`}let c=i.join(`
`),l=o.join(`
`),u=s.join(`
`),d=ie.replace(`%blur-struct%`,c).replace(`%blur-vertex-out%`,l).replace(`%blur-fragment-in%`,c).replace(`%blur-sampling%`,u).replace(`%dimension%`,e?`z`:`w`);return a.from({vertex:{source:d,entryPoint:`mainVertex`},fragment:{source:d,entryPoint:`mainFragment`}})}var x=class e extends o{constructor(t){t={...e.defaultOptions,...t};let n=re(t.horizontal,t.kernelSize),r=ae(t.horizontal,t.kernelSize);super({glProgram:n,gpuProgram:r,resources:{blurUniforms:{uStrength:{value:0,type:`f32`}}},...t}),this.horizontal=t.horizontal,this.legacy=t.legacy??!1,this._quality=0,this.quality=t.quality,this.blur=t.strength,this._blurUniforms=this.resources.blurUniforms,this._uniforms=this._blurUniforms.uniforms}apply(e,t,n,r){this.legacy?this._applyLegacy(e,t,n,r):this._applyOptimized(e,t,n,r)}_applyLegacy(e,t,n,i){if(this._uniforms.uStrength=this.strength/this.passes,this.passes===1)e.applyFilter(this,t,n,i);else{let a=r.getSameSizeTexture(t),o=t,c=a;this._state.blend=!1;let l=e.renderer.type===s.WEBGPU;for(let t=0;t<this.passes-1;t++){e.applyFilter(this,o,c,t===0||l);let n=c;c=o,o=n}this._state.blend=!0,e.applyFilter(this,o,n,i),r.returnTexture(a)}}_applyOptimized(e,t,n,i){if(this._uniforms.uStrength=this._calculateInitialStrength(),this.passes===1)e.applyFilter(this,t,n,i);else{let a=r.getSameSizeTexture(t),o=t,c=a;this._state.blend=!1;let l=e.renderer,u=l.type===s.WEBGPU,d=u?l.renderPipes.uniformBatch:null;for(let t=0;t<this.passes-1;t++){d&&this.groups[1].setResource(d.getUboResource(this._blurUniforms),0),e.applyFilter(this,o,c,u);let t=c;c=o,o=t,this._uniforms.uStrength*=.5}d&&this.groups[1].setResource(d.getUboResource(this._blurUniforms),0),this._state.blend=!0,e.applyFilter(this,o,n,i),r.returnTexture(a)}}_calculateInitialStrength(){let e=1,t=.5;for(let n=1;n<this.passes;n++)e+=t*t,t*=.5;return this.strength/Math.sqrt(e)}get blur(){return this.strength}set blur(e){this.padding=1+Math.abs(e)*2,this.strength=e}get quality(){return this._quality}set quality(e){this._quality=e,this.passes=e}};x.defaultOptions={strength:8,quality:4,kernelSize:5,legacy:!1};var S=x,C=class extends o{constructor(...e){let t=e[0]??{};typeof t==`number`&&(n(i,`BlurFilter constructor params are now options object. See params: { strength, quality, resolution, kernelSize }`),t={strength:t},e[1]!==void 0&&(t.quality=e[1]),e[2]!==void 0&&(t.resolution=e[2]||`inherit`),e[3]!==void 0&&(t.kernelSize=e[3])),t={...S.defaultOptions,...t};let{strength:r,strengthX:a,strengthY:o,quality:c,...l}=t;super({...l,compatibleRenderers:s.BOTH,resources:{}}),this._repeatEdgePixels=!1,this.blurXFilter=new S({horizontal:!0,...t}),this.blurYFilter=new S({horizontal:!1,...t}),this.quality=c,this.strengthX=a??r,this.strengthY=o??r,this.repeatEdgePixels=!1}apply(e,t,n,i){let a=Math.abs(this.blurXFilter.strength),o=Math.abs(this.blurYFilter.strength);if(a&&o){let a=r.getSameSizeTexture(t);this.blurXFilter.blendMode=`normal`,this.blurXFilter.apply(e,t,a,!0),this.blurYFilter.blendMode=this.blendMode,this.blurYFilter.apply(e,a,n,i),r.returnTexture(a)}else o?(this.blurYFilter.blendMode=this.blendMode,this.blurYFilter.apply(e,t,n,i)):(this.blurXFilter.blendMode=this.blendMode,this.blurXFilter.apply(e,t,n,i))}updatePadding(){this.padding=this._repeatEdgePixels?0:Math.max(Math.abs(this.blurXFilter.blur),Math.abs(this.blurYFilter.blur))*2}get strength(){if(this.strengthX!==this.strengthY)throw Error(`BlurFilter's strengthX and strengthY are different`);return this.strengthX}set strength(e){this.blurXFilter.blur=this.blurYFilter.blur=e,this.updatePadding()}get quality(){return this.blurXFilter.quality}set quality(e){this.blurXFilter.quality=this.blurYFilter.quality=e}get strengthX(){return this.blurXFilter.blur}set strengthX(e){this.blurXFilter.blur=e,this.updatePadding()}get strengthY(){return this.blurYFilter.blur}set strengthY(e){this.blurYFilter.blur=e,this.updatePadding()}get blur(){return n(`8.3.0`,`BlurFilter.blur is deprecated, please use BlurFilter.strength instead.`),this.strength}set blur(e){n(`8.3.0`,`BlurFilter.blur is deprecated, please use BlurFilter.strength instead.`),this.strength=e}get blurX(){return n(`8.3.0`,`BlurFilter.blurX is deprecated, please use BlurFilter.strengthX instead.`),this.strengthX}set blurX(e){n(`8.3.0`,`BlurFilter.blurX is deprecated, please use BlurFilter.strengthX instead.`),this.strengthX=e}get blurY(){return n(`8.3.0`,`BlurFilter.blurY is deprecated, please use BlurFilter.strengthY instead.`),this.strengthY}set blurY(e){n(`8.3.0`,`BlurFilter.blurY is deprecated, please use BlurFilter.strengthY instead.`),this.strengthY=e}get repeatEdgePixels(){return this._repeatEdgePixels}set repeatEdgePixels(e){this._repeatEdgePixels=e,this.updatePadding()}};C.defaultOptions={strength:8,quality:4,kernelSize:5,legacy:!1};var oe=e({default:()=>ce}),se=`
	in vec2 vTextureCoord;
	out vec4 finalColor;

	uniform sampler2D uTexture;
	uniform float uBrightness;
	uniform float uContrast;

${d}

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
`,ce={label:`Brightness / Contrast`,icon:`☀️`,params:[{key:`brightness`,label:`Brightness`,min:-100,max:100,step:1,default:0,centerTick:!0,gradient:`linear-gradient(90deg, #000 0%, #fff 100%)`},{key:`contrast`,label:`Contrast`,min:-100,max:100,step:1,default:0,centerTick:!0,gradient:`linear-gradient(90deg, #808080 0%, #505050 15%, #b0b0b0 30%, #202020 45%, #e0e0e0 60%, #000000 70%, #000000 76%, #ffffff 76%, #ffffff 82%, #000000 82%, #000000 88%, #ffffff 88%, #ffffff 94%, #000000 94%, #000000 100%)`}],filter:e=>f(se,{uBrightness:{value:e.brightness,type:`f32`},uContrast:{value:e.contrast,type:`f32`}}),isNoop:e=>e.brightness===0&&e.contrast===0},le=e({default:()=>de}),ue=`
	in vec2 vTextureCoord;
	out vec4 finalColor;

	uniform sampler2D uTexture;
	uniform float uExposure;

${d}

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
`,de={label:`Exposure`,icon:`📷`,params:[{key:`exposure`,label:`Exposure`,min:-5,max:5,step:.1,default:0,centerTick:!0,gradient:`linear-gradient(90deg, #000 0%, #808080 50%, #fff 100%)`}],filter:e=>f(ue,{uExposure:{value:e.exposure,type:`f32`}}),isNoop:e=>e.exposure===0},fe=e({default:()=>me}),pe=`
	in vec2 vTextureCoord;
	out vec4 finalColor;

	uniform sampler2D uTexture;
	uniform float uHighlights;
	uniform float uShadows;

${d}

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
`,me={label:`Highlights / Shadows`,icon:`🌗`,params:[{key:`highlights`,label:`Highlights`,min:-100,max:100,step:1,default:0,centerTick:!0,gradient:`linear-gradient(90deg, #404040 0%, #808080 50%, #fff 100%)`},{key:`shadows`,label:`Shadows`,min:-100,max:100,step:1,default:0,centerTick:!0,gradient:`linear-gradient(90deg, #000 0%, #606060 70%, #b0b0b0 100%)`}],filter:e=>f(pe,{uHighlights:{value:e.highlights/100,type:`f32`},uShadows:{value:e.shadows/100,type:`f32`}}),isNoop:e=>e.highlights===0&&e.shadows===0},he=e({default:()=>ge}),ge={label:`Hue / Saturation`,icon:`🎨`,params:[{key:`hue`,label:`Hue`,min:-180,max:180,step:1,default:0,centerTick:!0,gradient:`linear-gradient(90deg, hsl(0,100%,50%) 0%, hsl(60,100%,50%) 16.6%, hsl(120,100%,50%) 33.3%, hsl(180,100%,50%) 50%, hsl(240,100%,50%) 66.6%, hsl(300,100%,50%) 83.3%, hsl(360,100%,50%) 100%)`},{key:`sat`,label:`Saturation`,min:0,max:200,step:1,default:100,centerTick:!0,gradient:`linear-gradient(90deg, hsl(0,0%,50%) 0%, hsl(60,17%,50%) 16.6%, hsl(120,33%,50%) 33.3%, hsl(180,50%,50%) 50%, hsl(240,67%,50%) 66.6%, hsl(300,83%,50%) 83.3%, hsl(360,100%,50%) 100%)`},{key:`light`,label:`Lightness`,min:0,max:200,step:1,default:100,centerTick:!0,gradient:`linear-gradient(90deg, #000 0%, #fff 100%)`}],filter:e=>{let t=new h;return t.saturate(Math.max(0,e.sat/100),!0),t.hue(e.hue,!0),t.brightness(Math.max(0,e.light/100),!0),t},isNoop:e=>e.hue===0&&e.sat===100&&e.light===100},w=e({default:()=>E}),T=`
	in vec2 vTextureCoord;
	out vec4 finalColor;

	uniform sampler2D uTexture;
	uniform vec3 uInLo;
	uniform vec3 uInHi;
	uniform vec3 uOutLo;
	uniform vec3 uOutHi;
	uniform float uGamma;
	uniform vec3 uMask;

${d}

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
`,E={label:`Levels`,icon:`📊`,dialog:`levels`,params:[{key:`inBlack`,label:`Input Black`,min:0,max:254,step:1,default:0},{key:`inWhite`,label:`Input White`,min:1,max:255,step:1,default:255},{key:`gamma`,label:`Gamma (×100)`,min:1,max:1e3,step:1,default:100},{key:`outBlack`,label:`Output Black`,min:0,max:255,step:1,default:0},{key:`outWhite`,label:`Output White`,min:0,max:255,step:1,default:255},{key:`chR`,label:`Red channel`,min:0,max:1,step:1,default:1,kind:`checkbox`},{key:`chG`,label:`Green channel`,min:0,max:1,step:1,default:1,kind:`checkbox`},{key:`chB`,label:`Blue channel`,min:0,max:1,step:1,default:1,kind:`checkbox`}],filter:e=>{let t=e.inBlack/255,n=e.inWhite/255;return f(T,{uInLo:{value:[t,t,t],type:`vec3<f32>`},uInHi:{value:[n,n,n],type:`vec3<f32>`},uOutLo:{value:[e.outBlack/255,e.outBlack/255,e.outBlack/255],type:`vec3<f32>`},uOutHi:{value:[e.outWhite/255,e.outWhite/255,e.outWhite/255],type:`vec3<f32>`},uGamma:{value:e.gamma/100,type:`f32`},uMask:{value:[e.chR??1,e.chG??1,e.chB??1],type:`vec3<f32>`}})},isNoop:e=>{let t=e.inBlack===0&&e.inWhite===255&&e.gamma===100&&e.outBlack===0&&e.outWhite===255,n=(e.chR??1)===0&&(e.chG??1)===0&&(e.chB??1)===0;return t||n}},D=e({default:()=>k}),O=`
	in vec2 vTextureCoord;
	out vec4 finalColor;

	uniform sampler2D uTexture;
	uniform float uLevels;

${d}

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
`,k={label:`Posterize`,icon:`🎚`,params:[{key:`levels`,label:`Colors per channel`,min:2,max:256,step:1,default:16}],filter:e=>f(O,{uLevels:{value:e.levels,type:`f32`}}),isNoop:e=>e.levels>=256},A=e({default:()=>N}),j=3,M=`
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
`,N={label:`Frosted Glass`,icon:`🧊`,params:[{key:`amount`,label:`Amount`,min:1,max:100,step:1,default:j}],filter:e=>{let t=e.amount??j,n=Math.ceil(t);return f(M,{uAmount:{value:t,type:`f32`},uPadding:{value:n,type:`f32`}},n)},isNoop:e=>(e.amount??j)<=0},P=e({default:()=>F}),F={label:`Gaussian Blur`,icon:`💧`,params:[{key:`strength`,label:`Blur strength`,min:0,max:50,step:1,default:8,gradient:`linear-gradient(90deg, #2A7B9B 0%, #2A7B9B 3%, #57C785 3%, #57C785 6%, #2A7B9B 6%, #2A7B9B 10%, #57C785 10%, #57C785 15%, #2A7B9B 18%, #57C785 28%, #2A7B9B 45%, #57C785 70%, #2A7B9B 100%)`}],filter:e=>new C({strength:e.strength,resolution:1}),isNoop:e=>e.strength<=0},I=e({default:()=>ye}),L=25,_e=10,ve=`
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
`,ye={label:`Motion Blur`,icon:`🎞️`,params:[{key:`angle`,label:`Angle`,kind:`angle`,min:0,max:360,step:1,default:L},{key:`distance`,label:`Distance`,min:0,max:200,step:1,default:_e},{key:`centered`,label:`Centered`,kind:`checkbox`,min:0,max:1,step:1,default:1},{key:`edgeBehavior`,label:`Edge Behavior`,kind:`select`,options:[{value:0,label:`Clamp`},{value:1,label:`Wrap`},{value:2,label:`Mirror`},{value:3,label:`Transparent`}],min:0,max:3,step:1,default:0}],filter:e=>f(ve,{uAngle:{value:(90-e.angle)*Math.PI/180,type:`f32`},uDistance:{value:e.distance,type:`f32`},uCentered:{value:+!!e.centered,type:`f32`},uEdgeMode:{value:e.edgeBehavior??0,type:`f32`}},0),isNoop:e=>e.distance<=0},be=e({default:()=>we}),xe=2,Se=2,Ce=`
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
`,we={label:`Radial Blur`,icon:`💫`,params:[{key:`angle`,label:`Angle`,kind:`angle`,min:0,max:360,step:1,default:xe},{key:`center`,label:`Center`,kind:`xy`,minX:0,maxX:100,minY:0,maxY:100,step:1,default:50,defaultY:50,yDown:!0},{key:`quality`,label:`Quality`,min:1,max:5,step:1,default:Se}],filter:e=>f(Ce,{uCenter:{value:[e.centerX/100,e.centerY/100],type:`vec2<f32>`},uAngle:{value:e.angle*Math.PI/180,type:`f32`},uQuality:{value:e.quality,type:`f32`}},0),isNoop:e=>e.angle<=0},Te=e({default:()=>Oe}),Ee=10,De=`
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
`,Oe={label:`Rotary Blur`,icon:`🌀`,params:[{key:`angle`,label:`Angle`,kind:`angle`,min:-180,max:180,step:1,default:Ee},{key:`center`,label:`Center`,kind:`xy`,minX:0,maxX:100,minY:0,maxY:100,step:1,default:50,defaultY:50,yDown:!0}],filter:e=>f(De,{uCenter:{value:[e.centerX/100,e.centerY/100],type:`vec2<f32>`},uAngle:{value:e.angle*Math.PI/180,type:`f32`}},0),isNoop:e=>e.angle===0},ke=e({default:()=>Ne}),Ae=5,je=20,Me=`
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
`,Ne={label:`Smart Blur`,icon:`🧠`,params:[{key:`radius`,label:`Radius`,min:1,max:10,step:1,default:Ae},{key:`threshold`,label:`Threshold`,min:0,max:100,step:1,default:je}],filter:e=>f(Me,{uRadius:{value:e.radius,type:`f32`},uThreshold:{value:e.threshold/100,type:`f32`}},Math.ceil(e.radius)),isNoop:e=>e.radius<=0||e.threshold<=0},Pe=e({default:()=>Re}),Fe=5,Ie=20,Le=`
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
`,Re={label:`Surface Blur`,icon:`🌊`,params:[{key:`radius`,label:`Radius`,min:1,max:10,step:1,default:Fe},{key:`threshold`,label:`Threshold`,min:1,max:100,step:1,default:Ie}],filter:e=>f(Le,{uRadius:{value:e.radius,type:`f32`},uThreshold:{value:e.threshold/100,type:`f32`}},Math.ceil(e.radius)),isNoop:e=>e.radius<=0},ze=e({default:()=>He}),Be=10,R=24,z=[];for(let e=0;e<R;e++){let t=e/R*Math.PI*2,n=.5*Math.sqrt((e+.5)/R);z.push(`vec2(${n*Math.cos(t)},${n*Math.sin(t)})`)}var Ve=`
	in vec2 vTextureCoord;
	uniform highp vec4 uInputSize;
	uniform sampler2D uTexture;
	out vec4 finalColor;

	uniform float uRadius;

	void main()
	{
		vec2 texel = uInputSize.zw;
		vec4 acc = vec4(0.0);
		${z.map(e=>`acc += texture(uTexture, vTextureCoord + ${e} * uRadius * texel);`).join(`
		`)}
		finalColor = acc / ${R}.0;
	}
`,He={label:`Unfocus`,icon:`🔮`,params:[{key:`radius`,label:`Radius`,min:0,max:1e3,step:1,default:Be}],filter:e=>f(Ve,{uRadius:{value:e.radius,type:`f32`}},Math.ceil(e.radius)),isNoop:e=>e.radius<=0},Ue=e({default:()=>Ke}),We=10,Ge=`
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
`,Ke={label:`Zoom Blur`,icon:`🎯`,params:[{key:`amount`,label:`Amount`,min:0,max:100,step:1,default:We},{key:`center`,label:`Center`,kind:`xy`,minX:0,maxX:100,minY:0,maxY:100,step:1,default:50,defaultY:50,yDown:!0}],filter:e=>f(Ge,{uCenter:{value:[e.centerX/100,e.centerY/100],type:`vec2<f32>`},uAmount:{value:e.amount,type:`f32`}},0),isNoop:e=>e.amount<=0},qe=e({default:()=>Xe}),Je=30,Ye=`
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
`,Xe={label:`Bulge`,icon:`🔍`,params:[{key:`amount`,label:`Bulge`,min:0,max:100,step:1,default:Je},{key:`center`,label:`Center`,kind:`xy`,minX:0,maxX:100,minY:0,maxY:100,step:1,default:50,defaultY:50,yDown:!0}],filter:e=>f(Ye,{uCenter:{value:[e.centerX/100,e.centerY/100],type:`vec2<f32>`},uAmount:{value:e.amount*.002,type:`f32`},uAspect:{value:u(),type:`f32`}},0),isNoop:e=>e.amount<=0},Ze=e({default:()=>et}),Qe=12,$e=`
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
`,et={label:`Crystalize`,icon:`💎`,params:[{key:`cellSize`,label:`Cell size`,min:2,max:60,step:1,default:Qe}],filter:e=>f($e,{uCellSize:{value:e.cellSize,type:`f32`}},Math.ceil(e.cellSize*1.5)),isNoop:e=>e.cellSize<=1},tt=e({default:()=>it}),nt=10,rt=`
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
`,it={label:`Pixelate`,icon:`🔲`,params:[{key:`cellSize`,label:`Cell size`,min:2,max:60,step:1,default:nt}],filter:e=>f(rt,{uCellSize:{value:e.cellSize,type:`f32`}},Math.ceil(e.cellSize)),isNoop:e=>e.cellSize<=1},at=e({default:()=>st}),ot=`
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
`,st={label:`Polar Inversion`,icon:`🌐`,params:[{key:`center`,label:`Center`,kind:`xy`,minX:0,maxX:100,minY:0,maxY:100,step:1,default:50,defaultY:50,yDown:!0}],filter:e=>f(ot,{uAspect:{value:u(),type:`f32`},uCenter:{value:[e.centerX/100,e.centerY/100],type:`vec2<f32>`}},0),isNoop:()=>!1},ct=e({default:()=>dt}),lt=40,ut=`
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
`,dt={label:`Smudge`,icon:`🖱`,params:[{key:`strength`,label:`Strength`,min:-100,max:100,step:1,default:lt,centerTick:!0},{key:`center`,label:`Center`,kind:`xy`,minX:0,maxX:100,minY:0,maxY:100,step:1,default:50,defaultY:50,yDown:!0}],filter:e=>f(ut,{uCenter:{value:[e.centerX/100,e.centerY/100],type:`vec2<f32>`},uStrength:{value:e.strength*.02,type:`f32`},uAspect:{value:u(),type:`f32`}},0),isNoop:e=>e.strength===0},ft=e({default:()=>ht}),pt=4,mt=`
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
`,ht={label:`Tile Reflection`,icon:`🪞`,params:[{key:`tileCount`,label:`Tiles`,min:1,max:12,step:1,default:pt}],filter:e=>f(mt,{uTileCount:{value:e.tileCount,type:`f32`}},0),isNoop:e=>e.tileCount<=1},gt=e({default:()=>St}),_t=30,vt=100,yt=50,bt=50,xt=`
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
`,St={label:`Twist`,icon:`🌀`,params:[{key:`amount`,label:`Amount`,min:-100,max:100,step:1,default:_t,centerTick:!0},{key:`radiusPercentage`,label:`Radius Percentage`,min:0,max:100,step:1,default:vt},{key:`center`,label:`Center`,kind:`xy`,minX:0,maxX:100,minY:0,maxY:100,step:1,default:yt,defaultY:bt,yDown:!0}],filter:e=>f(xt,{uCenter:{value:[e.centerX/100,e.centerY/100],type:`vec2<f32>`},uAmount:{value:e.amount,type:`f32`},uRadiusPercentage:{value:e.radiusPercentage,type:`f32`}},0),isNoop:e=>e.amount===0},Ct=e({default:()=>Et}),wt=40,Tt=`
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
`,Et={label:`Warp`,icon:`🌊`,params:[{key:`strength`,label:`Strength`,min:-100,max:100,step:1,default:wt,centerTick:!0},{key:`center`,label:`Center`,kind:`xy`,minX:0,maxX:100,minY:0,maxY:100,step:1,default:50,defaultY:50,yDown:!0}],filter:e=>f(Tt,{uCenter:{value:[e.centerX/100,e.centerY/100],type:`vec2<f32>`},uStrength:{value:e.strength*.004,type:`f32`},uAspect:{value:u(),type:`f32`}},0),isNoop:e=>e.strength===0},Dt=e({default:()=>At}),Ot=25,kt=`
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
`,At={label:`Add Noise`,icon:`🌫`,params:[{key:`amount`,label:`Amount`,min:0,max:100,step:1,default:Ot},{key:`monochrome`,label:`Monochrome`,min:0,max:100,step:1,default:0},{key:`seed`,label:`Seed`,min:0,max:1e3,step:1,default:123},{key:`linkAlpha`,label:`Link to alpha`,min:0,max:1,step:1,default:1,kind:`checkbox`}],filter:e=>f(kt,{uAmount:{value:e.amount*.01,type:`f32`},uMonochrome:{value:e.monochrome/100,type:`f32`},uSeed:{value:e.seed,type:`f32`},uLinkAlpha:{value:+!!e.linkAlpha,type:`f32`}},0),isNoop:e=>e.amount<=0},B=null,jt=1,V=new Map;function Mt(){if(B)return B;let e=new Worker(new URL(``+new URL(`../workers/segment.worker-KFp5phw5.js`,import.meta.url).href,``+import.meta.url),{type:`module`});return e.onmessage=e=>{let t=V.get(e.data.id);t&&(V.delete(e.data.id),e.data.error===void 0?t.resolve(new Uint8ClampedArray(e.data.pixels)):t.reject(Error(e.data.error)))},e.onerror=t=>{let n=Error(t.message||`Worker failed`);for(let e of V.values())e.reject(n);V.clear(),e.terminate(),B===e&&(B=null)},B=e,e}function H(){return new DOMException(`Aborted`,`AbortError`)}function Nt(e,t,n,r,i){if(r.aborted)return Promise.reject(H());let{width:a,height:o}=t,s=typeof navigator<`u`&&navigator.hardwareConcurrency||4,c=Math.max(1,Math.min(s-1||1,12,Math.floor(o/Math.max(64,i*2)))),l=Math.ceil(o/c),u=[];return new Promise((s,d)=>{let f=!1,p=(e,t)=>{if(!f){f=!0,r.removeEventListener(`abort`,m);for(let e of u)e.terminate();e?d(e):s(t)}},m=()=>p(H());r.addEventListener(`abort`,m,{once:!0});let h=new Uint8ClampedArray(a*o*4),g=c;for(let r=0;r<c;r++){let s=r*l,c=Math.min(o,s+l);if(s>=c){g--;continue}let d=Math.max(0,s-i),f=Math.min(o,c+i),m=new Worker(new URL(``+new URL(`../workers/segment.worker-KFp5phw5.js`,import.meta.url).href,``+import.meta.url),{type:`module`});u.push(m),m.onmessage=e=>{if(e.data.error!==void 0)return p(Error(e.data.error));let t=new Uint8ClampedArray(e.data.pixels);h.set(t.subarray((s-d)*a*4,(c-d)*a*4),s*a*4),m.terminate(),--g===0&&p(null,h)},m.onerror=e=>p(Error(e.message||`Worker failed`));let _=t.pixels.slice(d*a*4,f*a*4).buffer,v=t.mask?t.mask.slice(d*a,f*a).buffer:void 0,y={id:r,algorithm:e,pixels:_,width:a,height:f-d,mask:v,settings:{...n}};m.postMessage(y,v?[_,v]:[_])}g===0&&p(null,h)})}function U(e,t,n,r){return r.aborted?Promise.reject(H()):new Promise((i,a)=>{let o=jt++,s=Mt(),c=()=>{if(V.has(o)){V.delete(o);for(let e of V.values())e.reject(H());V.clear(),s.terminate(),B===s&&(B=null),a(H())}};r.addEventListener(`abort`,c,{once:!0}),V.set(o,{resolve:e=>{r.removeEventListener(`abort`,c),i(e)},reject:e=>{r.removeEventListener(`abort`,c),a(e)}});let l=t.pixels.slice().buffer,u=t.mask?t.mask.slice().buffer:void 0,d={id:o,algorithm:e,pixels:l,width:t.width,height:t.height,mask:u,settings:{...n}};s.postMessage(d,u?[l,u]:[l])})}var Pt=[{step:6,radius:7,n1:8,n2:8},{step:4,radius:10,n1:16,n2:16},{step:3,radius:16,n1:16,n2:32}];function Ft(e){let t=Pt[Math.max(0,Math.min(2,Math.round(e)))];return t.radius+16+t.step}var It=new Float64Array(16),Lt=new Float64Array(16);for(let e=0;e<4;e++)for(let t=0;t<4;t++){let n=2*e,r=2*e+1;It[e*4+t]=(n===0?Math.sqrt(1/8):.5)*Math.cos((2*t+1)*n*Math.PI/16),Lt[e*4+t]=.5*Math.cos((2*t+1)*r*Math.PI/16)}1/Math.sqrt(3),1/Math.sqrt(2),1/Math.sqrt(6);var Rt=e({default:()=>zt}),zt={label:`BM3D Denoise`,icon:`🧽`,params:[{key:`sigma`,label:`Noise Level (σ)`,min:1,max:100,step:1,default:20},{key:`quality`,label:`Quality`,kind:`select`,default:0,options:[{value:0,label:`Fast (preview-friendly)`},{value:1,label:`Normal`},{value:2,label:`High (slow)`}]},{key:`wiener`,label:`Wiener refinement (2nd step)`,kind:`checkbox`,default:1}],filter:()=>[],isNoop:()=>!1,compute:(e,t,n)=>Nt(`bm3d`,e,t,n,Ft(t.quality))},Bt=e({default:()=>Ht}),Vt=10,W=50,G=3,K=6,q=120,J=`#version 300 es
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

    int r = int(clamp(floor(uRadius + 0.5), 1.0, float(${K})));
    int rSq = r * r;

    vec4 samples[${q}];
    int totalSamples = 0;

    // Isotropic circular sampling window
    for (int dy = -${K}; dy <= ${K}; dy++)
    {
        if (dy < -r || dy > r) continue;

        for (int dx = -${K}; dx <= ${K}; dx++)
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

        for (int i = 0; i < ${q}; i++)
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
`,Ht={label:`Median`,icon:`🧂`,params:[{key:`radius`,label:`Radius`,min:1,max:100,step:1,default:Vt},{key:`percentile`,label:`Percentile`,min:0,max:100,step:1,default:W},{key:`quality`,label:`Quality`,min:1,max:5,step:1,default:G}],filter:e=>{let t=Math.max(0,Math.round(e.radius)),n=(e.percentile??W)/100,r=Math.max(1,Math.min(5,e.quality??G));if(t<=0)return[];let i=Math.min(K,1+r);if(t<=i)return f(J,{uRadius:{value:t,type:`f32`},uPercentile:{value:n,type:`f32`}},0);let a=Math.max(r,Math.ceil(t/i)),o=Math.min(i,Math.max(1,Math.round(t/a))),s=t>20?.5:1,c=[];for(let e=0;e<a;e++){let e=f(J,{uRadius:{value:o,type:`f32`},uPercentile:{value:n,type:`f32`}},0);s<1&&(e.resolution=s),c.push(e)}return c},isNoop:e=>e.radius<=0},Ut=e({default:()=>qt}),Wt=40,Gt=12,Kt=`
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
`,qt={label:`Reduce Noise`,icon:`🧹`,params:[{key:`amount`,label:`Amount`,min:0,max:100,step:1,default:Wt},{key:`threshold`,label:`Threshold`,min:0,max:100,step:1,default:Gt}],filter:e=>f(Kt,{uAmount:{value:e.amount/100,type:`f32`},uThreshold:{value:e.threshold*.004,type:`f32`}},1),isNoop:e=>e.amount<=0},Jt=e({default:()=>Zt}),Yt=45,Xt=`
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
`,Zt={label:`Bevel`,icon:`🔲`,params:[{key:`depth`,label:`Depth`,min:0,max:100,step:1,default:20},{key:`angle`,label:`Light Angle`,min:0,max:360,step:1,default:Yt,kind:`angle`}],filter:e=>f(Xt,{uDepth:{value:e.depth/100,type:`f32`},uAngle:{value:90+e.angle,type:`f32`}}),isNoop:e=>e.depth<=0},Qt=e({default:()=>en}),$t=`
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
`,Y=`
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
`,en={label:`Feather`,icon:`🪶`,params:[{key:`radius`,label:`Feather Radius`,min:0,max:25,step:1,default:2},{key:`offset`,label:`Inward Offset`,min:0,max:25,step:1,default:0},{key:`colorMatch`,label:`Offset Only Matching Color`,kind:`checkbox`,default:0},{key:`matchColor`,label:`Match Color`,min:0,max:16777215,step:1,default:16777215,kind:`color`},{key:`tolerance`,label:`Tolerance (%)`,min:0,max:100,step:1,default:20}],filter:e=>{let t=e.radius??2,n=Math.round(e.offset??0);if(!(e.colorMatch??0)||n<=0)return f(Y,{uRadius:{value:t,type:`f32`},uOffset:{value:n,type:`f32`}});let r=Math.max(0,Math.floor(e.matchColor??16777215))&16777215,i=[(r>>16&255)/255,(r>>8&255)/255,(r&255)/255],a=Math.max(0,Math.min(100,e.tolerance??20))/100,o=[];for(let e=0;e<n;e++)o.push(f($t,{uMatchColor:{value:[i[0],i[1],i[2]],type:`vec3<f32>`},uTolerance:{value:a,type:`f32`},uDiagonal:{value:+(e%2==0),type:`f32`}}));return t>0&&o.push(f(Y,{uRadius:{value:t,type:`f32`},uOffset:{value:0,type:`f32`}})),o},isNoop:e=>(e.radius??2)<=0&&(e.offset??0)<=0},tn=e({default:()=>rn}),nn=`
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
`,rn={label:`Outline`,icon:`⬜`,params:[{key:`width`,label:`Width`,min:1,max:20,step:1,default:3},{key:`color`,label:`Color`,min:0,max:16777215,step:1,default:0,kind:`color`},{key:`blurRadius`,label:`Blur radius`,min:0,max:20,step:1,default:0}],filter:e=>{let t=e.width??3,n=e.blurRadius??0,r=Math.max(0,Math.floor(e.color??0))&16777215,i=Math.ceil(t+n);return f(nn,{uWidth:{value:t,type:`f32`},uBlurRadius:{value:n,type:`f32`},uColor:{value:[(r>>16&255)/255,(r>>8&255)/255,(r&255)/255],type:`vec3<f32>`}},i)},isNoop:e=>(e.width??0)<=0&&(e.blurRadius??0)<=0},an=e({default:()=>sn}),on=`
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
`,sn={label:`Drop Shadow`,icon:`⬛`,params:[{key:`offset`,label:`Offset`,kind:`xy`,minX:-50,maxX:50,minY:-50,maxY:50,step:1,default:4,defaultY:4,yDown:!0},{key:`blur`,label:`Blur Radius`,min:0,max:20,step:1,default:4},{key:`color`,label:`Color`,min:0,max:16777215,step:1,default:0,kind:`color`},{key:`intensity`,label:`Opacity`,min:0,max:255,step:1,default:128}],filter:e=>{let t=e.offsetX??4,n=e.offsetY??4,r=e.blur??4,i=Math.max(0,Math.floor(e.color??0))&16777215,a=Math.ceil(Math.max(Math.abs(t),Math.abs(n))+r);return f(on,{uOffsetX:{value:t,type:`f32`},uOffsetY:{value:n,type:`f32`},uBlur:{value:r,type:`f32`},uColor:{value:[(i>>16&255)/255,(i>>8&255)/255,(i&255)/255],type:`vec3<f32>`},uIntensity:{value:(e.intensity??128)/255,type:`f32`}},a)},isNoop:e=>(e.intensity??128)<=0},cn=e({default:()=>ln}),ln={label:`Content-Aware Fill`,icon:`🩹`,params:[{key:`patchSize`,label:`Patch Size (px)`,min:3,max:21,step:2,default:7},{key:`expand`,label:`Expand Selection (px)`,min:0,max:20,step:1,default:2},{key:`sampleRadius`,label:`Sample Area (px around, 0 = whole image)`,min:0,max:2e3,step:10,default:0},{key:`seed`,label:`Variation (seed)`,min:0,max:99,step:1,default:0},{key:`gpu`,label:`Use WebGPU (faster)`,kind:`checkbox`,default:1}],filter:()=>[],isNoop:()=>!1,compute:async(e,n,r)=>{if(n.gpu!==0){let i=await t(()=>import(`./Bt9EhOO4.js`),[],import.meta.url);if(i.webGpuAvailable())try{return await i.contentAwareFillGpu(e.pixels,e.mask,e.width,e.height,{patchSize:n.patchSize,expand:n.expand,sampleRadius:n.sampleRadius,seed:n.seed},r)}catch(e){if(r.aborted||e instanceof Error&&/Select the area|whole image/.test(e.message))throw e;console.warn(`[content-aware fill] WebGPU path failed, using the CPU:`,e)}}return U(`contentAwareFill`,e,n,r)}},un=e({default:()=>hn}),dn=6,fn=10,pn=10,mn=`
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
`,hn={label:`Glow`,icon:`💡`,params:[{key:`radius`,label:`Radius`,min:1,max:20,step:1,default:dn},{key:`brightness`,label:`Brightness`,min:-100,max:100,step:1,default:fn,centerTick:!0},{key:`contrast`,label:`Contrast`,min:-100,max:100,step:1,default:pn,centerTick:!0}],filter:e=>f(mn,{uRadius:{value:e.radius,type:`f32`},uBrightness:{value:e.brightness/100,type:`f32`},uContrast:{value:e.contrast/100,type:`f32`}},Math.ceil(e.radius)),isNoop:e=>e.radius<=0||e.brightness===0&&e.contrast===0},gn=e({default:()=>yn}),_n=80,vn=`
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
`,yn={label:`Red Eye Removal`,icon:`👁`,params:[{key:`strength`,label:`Strength`,min:0,max:100,step:1,default:_n}],filter:e=>f(vn,{uStrength:{value:e.strength/100,type:`f32`}},0),isNoop:e=>e.strength<=0},bn=e({default:()=>Cn}),xn=50,Sn=`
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
`,Cn={label:`Sharpen`,icon:`💠`,params:[{key:`amount`,label:`Amount`,min:0,max:200,step:1,default:xn}],filter:e=>f(Sn,{uAmount:{value:e.amount*.02,type:`f32`}},1),isNoop:e=>e.amount<=0},wn=e({default:()=>Dn}),Tn=40,En=`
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
`,Dn={label:`Soften Portrait`,icon:`🛁`,params:[{key:`strength`,label:`Strength`,min:0,max:100,step:1,default:Tn}],filter:e=>f(En,{uStrength:{value:e.strength/100,type:`f32`}},3),isNoop:e=>e.strength<=0},On=e({default:()=>An}),kn=`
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
`,An={label:`Vignette Removal`,icon:`🔆`,params:[{key:`amount`,label:`Amount`,min:0,max:100,step:1,default:40},{key:`start`,label:`Start Radius (%)`,min:0,max:90,step:1,default:25},{key:`falloff`,label:`Falloff`,min:.5,max:4,step:.1,default:2},{key:`center`,label:`Center`,kind:`xy`,minX:0,maxX:100,minY:0,maxY:100,step:1,default:50,defaultY:50,yDown:!0}],filter:e=>f(kn,{uCenter:{value:[(e.centerX??50)/100,(e.centerY??50)/100],type:`vec2<f32>`},uAspect:{value:u(),type:`f32`},uAmount:{value:(e.amount??40)/100*2,type:`f32`},uStart:{value:(e.start??25)/100,type:`f32`},uFalloff:{value:e.falloff??2,type:`f32`}},0),isNoop:e=>(e.amount??40)<=0},jn=e({default:()=>In}),Mn=250,Nn=50,Pn=0,Fn=`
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
`,In={label:`Clouds`,icon:`☁️`,params:[{key:`scale`,label:`Scale`,min:2,max:1e3,step:1,default:Mn},{key:`power`,label:`Power`,min:0,max:100,step:1,default:Nn},{key:`seed`,label:`Seed`,min:0,max:255,step:1,default:Pn}],filter:e=>f(Fn,{uScale:{value:e.scale,type:`f32`},uPower:{value:e.power/100,type:`f32`},uSeed:{value:e.seed,type:`f32`}},0),isNoop:()=>!1},Ln=e({default:()=>Vn}),Rn=8,zn=123,Bn=`
	in vec2 vTextureCoord;
	out vec4 finalColor;
${l}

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
`,Vn={label:`Flames`,icon:`🔥`,params:[{key:`scale`,label:`Scale`,min:1,max:40,step:1,default:Rn},{key:`seed`,label:`Seed`,min:0,max:1e3,step:1,default:zn}],filter:e=>f(Bn,{uScale:{value:e.scale,type:`f32`},uSeed:{value:e.seed,type:`f32`}},0),isNoop:()=>!1},Hn=e({default:()=>Jn}),Un=64,Wn=1,Gn=50,Kn=50,qn=`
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
`,Jn={label:`Julia Fractal`,icon:`🌀`,params:[{key:`iterations`,label:`Iterations`,min:1,max:150,step:1,default:Un},{key:`zoom`,label:`Zoom`,min:1,max:200,step:1,default:Wn},{key:`center`,label:`Center`,kind:`xy`,minX:-100,maxX:100,minY:-100,maxY:100,step:1,default:Gn,defaultY:Kn}],filter:e=>f(qn,{uIterations:{value:e.iterations,type:`f32`},uZoom:{value:e.zoom,type:`f32`},uCenter:{value:[e.centerX/100,e.centerY/100],type:`vec2<f32>`},uAspect:{value:u(),type:`f32`}},0),isNoop:e=>e.iterations<=1},Yn=e({default:()=>tr}),Xn=1,Zn=2,Qn=10,$n=0,er=`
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
`,tr={label:`Mandelbrot Fractal`,icon:`🪸`,params:[{key:`offset`,label:`Offset`,kind:`xy`,minX:-2,maxX:2,minY:-2,maxY:2,step:.01,default:0,defaultY:0},{key:`zoom`,label:`Zoom`,min:0,max:100,step:.5,default:Qn},{key:`angle`,label:`Angle`,min:0,max:360,step:1,default:$n,kind:`angle`},{key:`factor`,label:`Factor`,min:1,max:10,step:1,default:Xn},{key:`quality`,label:`Quality`,min:1,max:2,step:1,default:Zn},{key:`invertColors`,label:`Invert Colors`,kind:`checkbox`,min:0,max:1,step:1,default:0}],filter:e=>f(er,{uFactor:{value:e.factor,type:`f32`},uQuality:{value:e.quality,type:`f32`},uZoom:{value:e.zoom,type:`f32`},uAngle:{value:e.angle,type:`f32`},uOffset:{value:[e.offsetX??0,e.offsetY??0],type:`vec2<f32>`},uInvert:{value:+!!e.invertColors,type:`f32`}},0),isNoop:()=>!1},nr=e({default:()=>or}),rr=4,ir=123,ar=`
	in vec2 vTextureCoord;
	out vec4 finalColor;
${l}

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
`,or={label:`Turbulence`,icon:`🌪`,params:[{key:`scale`,label:`Scale`,min:1,max:40,step:1,default:rr},{key:`seed`,label:`Seed`,min:0,max:1e3,step:1,default:ir}],filter:e=>f(ar,{uScale:{value:e.scale,type:`f32`},uSeed:{value:e.seed,type:`f32`}},0),isNoop:e=>e.scale<=1},sr=e({default:()=>ur}),cr=`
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
`,X=`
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
`,lr=`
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
`,ur={label:`Adaptive Black & White`,icon:`◐`,params:[{key:`radius`,label:`Neighbourhood Radius`,min:2,max:96,step:1,default:20},{key:`offset`,label:`Threshold Offset (%)`,min:-30,max:50,step:1,default:8},{key:`contrast`,label:`Contrast`,min:1,max:100,step:1,default:25},{key:`hardness`,label:`Hardness (%)`,min:0,max:100,step:1,default:100},{key:`invert`,label:`Invert (white on black)`,kind:`checkbox`,default:0}],filter:e=>{let t=Math.max(1,Math.round(e.radius??20));return[f(cr,{uLumWeights:{value:[.2126,.7152,.0722],type:`vec3<f32>`}}),f(X,{uDir:{value:[1,0],type:`vec2<f32>`},uRadius:{value:t,type:`f32`}}),f(X,{uDir:{value:[0,1],type:`vec2<f32>`},uRadius:{value:t,type:`f32`}}),f(lr,{uOffset:{value:(e.offset??8)/100,type:`f32`},uContrast:{value:(e.contrast??25)*.4,type:`f32`},uHardness:{value:(e.hardness??100)/100,type:`f32`},uInvert:{value:+!!e.invert,type:`f32`}})]},isNoop:()=>!1},dr=e({default:()=>fr}),fr={label:`Document Shadow Removal`,icon:`📃`,params:[{key:`dilateRadius`,label:`Text Erase Radius (dilate)`,min:0,max:15,step:1,default:3},{key:`medianRadius`,label:`Background Radius (median)`,min:1,max:40,step:1,default:10},{key:`normalize`,label:`Normalize contrast`,kind:`checkbox`,default:1}],filter:()=>[],isNoop:()=>!1,compute:(e,t,n)=>U(`docShadow`,e,t,n)},pr=e({default:()=>mr}),mr={label:`Edge Extension & Region Merging`,icon:`🧱`,params:[{key:`superpixels`,label:`Superpixels (SLIC)`,min:20,max:5e3,step:10,default:800},{key:`compactness`,label:`Compactness`,min:1,max:40,step:1,default:10},{key:`edgeSensitivity`,label:`Edge Sensitivity`,min:0,max:100,step:1,default:50},{key:`extension`,label:`Contour Extension (px)`,min:0,max:60,step:1,default:20},{key:`mergeScale`,label:`Merge Scale (0 = off)`,min:0,max:2e3,step:10,default:300},{key:`texture`,label:`Texture Weight`,min:0,max:4,step:.1,default:1},{key:`minSize`,label:`Min Region Size (px)`,min:0,max:5e3,step:10,default:50},{key:`output`,label:`Output`,kind:`select`,default:0,options:[{value:0,label:`Mean colour`},{value:1,label:`Random colours`},{value:2,label:`Mean colour + outlines`},{value:3,label:`Outlines on image`}]},{key:`boundaryColor`,label:`Outline Colour`,kind:`color`,default:16726832}],filter:()=>[],isNoop:()=>!1,compute:(e,t,n)=>U(`edgeMerge`,e,t,n)},hr=e({default:()=>gr}),gr={label:`Graph Segmentation (Felzenszwalb)`,icon:`🧩`,params:[{key:`k`,label:`Scale (k)`,min:10,max:3e3,step:10,default:300},{key:`sigma`,label:`Smoothing (σ)`,min:0,max:3,step:.1,default:.8},{key:`minSize`,label:`Min Segment Size (px)`,min:0,max:5e3,step:10,default:50},{key:`mergeThin`,label:`Merge thin edge slivers`,kind:`checkbox`,default:1},{key:`output`,label:`Output`,kind:`select`,default:0,options:[{value:0,label:`Mean colour`},{value:1,label:`Random colours`},{value:2,label:`Mean colour + outlines`},{value:3,label:`Outlines on image`}]},{key:`boundaryColor`,label:`Outline Colour`,kind:`color`,default:16726832}],filter:()=>[],isNoop:()=>!1,compute:(e,t,n)=>U(`felzenszwalb`,e,t,n)},_r=e({default:()=>vr}),vr={label:`Fuzzy C-Means Segmentation`,icon:`◑`,params:[{key:`clusters`,label:`Clusters`,min:2,max:8,step:1,default:2},{key:`noise`,label:`Noise Suppression`,min:0,max:100,step:1,default:50},{key:`smoothing`,label:`Markov Smoothing`,min:0,max:100,step:1,default:40},{key:`fuzziness`,label:`Fuzziness (m)`,min:1.1,max:4,step:.1,default:2},{key:`output`,label:`Output`,kind:`select`,default:0,options:[{value:0,label:`Even steps (black → white)`},{value:1,label:`Cluster brightness`},{value:2,label:`Mean colour`}]}],filter:()=>[],isNoop:()=>!1,compute:(e,t,n)=>U(`fuzzyCMeans`,e,t,n)},yr=e({default:()=>br}),br={label:`Histogram Threshold Segmentation (HHTS)`,icon:`🪓`,params:[{key:`superpixels`,label:`Segments (0 = auto)`,min:0,max:5e3,step:10,default:500},{key:`bins`,label:`Histogram Bins`,min:4,max:64,step:1,default:32},{key:`minSize`,label:`Min Segment Size (px)`,min:4,max:2e3,step:1,default:64},{key:`rgb`,label:`Use RGB channels`,kind:`checkbox`,default:1},{key:`hsv`,label:`Use HSV channels`,kind:`checkbox`,default:1},{key:`lab`,label:`Use Lab channels`,kind:`checkbox`,default:1},{key:`blur`,label:`Pre-blur (3×3)`,kind:`checkbox`,default:0},{key:`output`,label:`Output`,kind:`select`,default:0,options:[{value:0,label:`Mean colour`},{value:1,label:`Random colours`},{value:2,label:`Mean colour + outlines`},{value:3,label:`Outlines on image`}]},{key:`boundaryColor`,label:`Outline Colour`,kind:`color`,default:16726832}],filter:()=>[],isNoop:()=>!1,compute:(e,t,n)=>U(`hhts`,e,t,n)},xr=e({default:()=>Cr}),Sr=`
	in vec2 vTextureCoord;
	out vec4 finalColor;

	uniform sampler2D uTexture;
	uniform float uThreshold;

${d}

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
`,Cr={label:`Threshold`,icon:`◾`,params:[{key:`threshold`,label:`Threshold`,min:0,max:255,step:1,default:128,gradient:`linear-gradient(90deg, #000 0%, #fff 100%)`}],filter:e=>f(Sr,{uThreshold:{value:e.threshold,type:`f32`}}),isNoop:()=>!1},wr=e({default:()=>Dr}),Tr=`#version 300 es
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
`,Er=`#version 300 es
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
`,Dr={label:`Edge Detect`,icon:`🔲`,params:[{key:`mode`,label:`Algorithm`,kind:`select`,options:[{label:`Cosine (Paint.NET)`,value:0},{label:`Sobel`,value:1}],default:0},{key:`angle`,label:`Angle`,kind:`angle`,min:0,max:360,step:1,default:45},{key:`radius`,label:`Edge Radius`,min:1,max:10,step:1,default:1},{key:`blur`,label:`Pre-Blur`,min:0,max:10,step:1,default:0},{key:`blackBg`,label:`Black Background`,kind:`checkbox`,default:0},{key:`bwOnly`,label:`Black & White Only`,kind:`checkbox`,default:0}],filter:e=>{let t=e.radius??1,n=e.blur??0,r=[];return n>0&&r.push(f(Tr,{uBlurRadius:{value:n,type:`f32`}},0)),r.push(f(Er,{uMode:{value:e.mode??0,type:`f32`},uAngle:{value:e.angle??45,type:`f32`},uBlackBg:{value:+!!e.blackBg,type:`f32`},uBwOnly:{value:+!!e.bwOnly,type:`f32`},uRadius:{value:t,type:`f32`}},0)),r},isNoop:e=>(e.radius??1)<=0&&(e.blur??0)<=0},Z=e({default:()=>jr}),Or=315,kr=70,Ar=`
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
`,jr={label:`Emboss`,icon:`🏔`,params:[{key:`angle`,label:`Angle`,kind:`angle`,min:0,max:360,step:1,default:Or},{key:`strength`,label:`Strength`,min:0,max:100,step:1,default:kr}],filter:e=>f(Ar,{uAngle:{value:(90+e.angle)*Math.PI/180,type:`f32`},uStrength:{value:1.5*(e.strength/100)+.1,type:`f32`}},1),isNoop:e=>e.strength<=0},Mr=e({default:()=>Pr}),Q=30,$=2,Nr=`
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
`,Pr={label:`Ink Outline`,icon:`✒️`,params:[{key:`threshold`,label:`Threshold`,min:0,max:100,step:1,default:Q},{key:`thickness`,label:`Thickness`,min:1,max:8,step:1,default:$}],filter:e=>f(Nr,{uThreshold:{value:e.threshold??Q,type:`f32`},uThickness:{value:e.thickness??$,type:`f32`}},Math.ceil(e.thickness??$)),isNoop:e=>(e.threshold??Q)<=0},Fr=e({}),Ir=e({default:()=>Br}),Lr=135,Rr=80,zr=`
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
`,Br={label:`Relief`,icon:`🗿`,params:[{key:`angle`,label:`Angle`,kind:`angle`,min:0,max:360,step:1,default:Lr},{key:`strength`,label:`Strength`,min:0,max:100,step:1,default:Rr}],filter:e=>f(zr,{uAngle:{value:(e.angle-90)*Math.PI/180,type:`f32`},uStrength:{value:.08+2.6*(e.strength/100),type:`f32`}},1),isNoop:e=>e.strength<=0},Vr=Object.assign({"./adjustments/autoLevel.ts":_,"./adjustments/blackAndWhite.ts":p,"./adjustments/brightCont.ts":oe,"./adjustments/curves.ts":v,"./adjustments/exposure.ts":le,"./adjustments/highlightsShadows.ts":fe,"./adjustments/hueSat.ts":he,"./adjustments/invertAlpha.ts":g,"./adjustments/levels.ts":w,"./adjustments/posterize.ts":D,"./adjustments/sepia.ts":m,"./blurs/frostedGlass.ts":A,"./blurs/gaussianBlur.ts":P,"./blurs/motionBlur.ts":I,"./blurs/radialBlur.ts":be,"./blurs/rotaryBlur.ts":Te,"./blurs/smartBlur.ts":ke,"./blurs/surfaceBlur.ts":Pe,"./blurs/unfocus.ts":ze,"./blurs/zoomBlur.ts":Ue,"./distort/bulge.ts":qe,"./distort/crystalize.ts":Ze,"./distort/pixelate.ts":tt,"./distort/polarInversion.ts":at,"./distort/smudge.ts":ct,"./distort/tileReflection.ts":ft,"./distort/twist.ts":gt,"./distort/warp.ts":Ct,"./noise/addNoise.ts":Dt,"./noise/bm3d.ts":Rt,"./noise/median.ts":Bt,"./noise/reduceNoise.ts":Ut,"./object/bevel.ts":Jt,"./object/feather.ts":Qt,"./object/outline.ts":tn,"./object/shadow.ts":an,"./photo/contentAwareFill.ts":cn,"./photo/glow.ts":un,"./photo/redEyeRemoval.ts":gn,"./photo/sharpen.ts":bn,"./photo/softenPortrait.ts":wn,"./photo/vignetteRemoval.ts":On,"./render/clouds.ts":jn,"./render/flames.ts":Ln,"./render/juliaFractal.ts":Hn,"./render/mandelbrotFractal.ts":Yn,"./render/turbulence.ts":nr,"./segmentation/adaptiveBlackWhite.ts":sr,"./segmentation/documentShadowRemoval.ts":dr,"./segmentation/edgeMerge.ts":pr,"./segmentation/felzenszwalb.ts":hr,"./segmentation/fuzzyCMeans.ts":_r,"./segmentation/hhts.ts":yr,"./segmentation/threshold.ts":xr,"./stylize/edgeDetect.ts":wr,"./stylize/emboss.ts":Z,"./stylize/inkOutline.ts":Mr,"./stylize/outline.ts":Fr,"./stylize/relief.ts":Ir});function Hr(e){return e.charAt(0).toUpperCase()+e.slice(1)}function Ur(e){if(!e||typeof e!=`object`)return!1;let t=e;return typeof t.label==`string`&&Array.isArray(t.params)&&typeof t.filter==`function`}function Wr(e){return Object.fromEntries(e.params.flatMap(e=>e.kind===`xy`?[[`${e.key}X`,e.default],[`${e.key}Y`,e.defaultY??e.default]]:[[e.key,e.default]]))}function Gr(){let e=[];for(let[t,n]of Object.entries(Vr)){let r=n?.default;if(!Ur(r))continue;let i=t.replace(/^\.\//,``).replace(/\.ts$/,``).split(`/`),a=i[i.length-1];if(!a)continue;let o=i.slice(0,-1).join(`/`);e.push({...r,id:a,menu:r.menu??(o?Hr(o.split(`/`).pop()):`Effects`),defaults:Wr(r)})}return e}export{Gr as resolveEffects};