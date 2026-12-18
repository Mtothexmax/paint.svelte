import { m } from '../../i18n';
import type { EffectDefinition, EffectSettings } from '../types';
import { makeGlFilter } from '../shaders';
import { RENDER_BLEND_GLSL, renderBlendParam, unpackColor } from '../renderBlend';

const SCALE = 250;
const POWER = 50;
const SEED = 0;

// Paint.NET's Clouds: octaves of Perlin noise (each half the size of the one
// before, weighted by Roughness) shade from colour 1 (the primary colour) to
// colour 2 (the secondary colour), laid over the layer with a blend mode.
const CLOUDS_FRAGMENT = `
    in vec2 vTextureCoord;
    out vec4 finalColor;
    uniform sampler2D uTexture;
    uniform highp vec4 uInputSize;

    uniform float uScale;
    uniform float uPower;
    uniform float uSeed;
    uniform vec3 uColor1;
    uniform vec3 uColor2;
    uniform float uBlend;
${RENDER_BLEND_GLSL}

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
        // Hash without sine (Dave Hoskins): the same on every graphics card.
        vec3 p3 = fract(vec3(ip.xyx + octaveSeed * vec3(0.7531, 0.3217, 0.1913)) * 0.1031);
        p3 += dot(p3, p3.yzx + 33.33);
        float h = fract((p3.x + p3.y) * p3.z);
        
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
        // Centred coordinates as in Paint.NET: dx = 2x - width, dy = 2y - height.
        vec2 d = 2.0 * vTextureCoord * uInputSize.xy - uInputSize.xy;

        float val = 0.0;
        float mult = 1.0;
        float div = max(uScale, 1.0);
        for (int i = 0; i < 12; i++)
        {
            if (mult <= 0.03 || div < 1.0)
            {
                break;
            }
            val += perlinNoise(d / div, uSeed + float(i) * 17.13) * mult;
            div = floor(div / 2.0);
            mult *= uPower;
        }

        float t = clamp((val + 1.0) * 0.5, 0.0, 1.0);
        vec3 cloud = mix(uColor1, uColor2, t);
        finalColor = renderBlend(texture(uTexture, vTextureCoord), cloud, 1.0);
    }
`;

const definition: EffectDefinition = {
    label: m.clouds(),
    icon: '☁️',
    params: [
        {
            key: 'scale',
            label: m.scale_2(),
            min: 2,
            max: 1000,
            step: 1,
            default: SCALE
        },
        {
            key: 'power',
            label: m.roughness(),
            min: 0,
            max: 100,
            step: 1,
            default: POWER
        },
        {
            key: 'seed',
            label: m.seed(),
            min: 0,
            max: 255,
            step: 1,
            default: SEED
        },
        // Black and white unless the effect is opened: then the primary and
        // secondary colours of the moment.
        { key: 'color1', label: m.color_1(), kind: 'color', default: 0x000000, fromPalette: 'foreground' },
        { key: 'color2', label: m.color_2(), kind: 'color', default: 0xffffff, fromPalette: 'background' },
        renderBlendParam()
    ],
    filter: (settings: EffectSettings) =>
        makeGlFilter(CLOUDS_FRAGMENT, {
            uScale: { value: settings.scale ?? SCALE, type: 'f32' },
            uPower: { value: (settings.power ?? POWER) / 100.0, type: 'f32' },
            uSeed: { value: settings.seed ?? SEED, type: 'f32' },
            uColor1: { value: unpackColor(settings.color1 ?? 0x000000), type: 'vec3<f32>' },
            uColor2: { value: unpackColor(settings.color2 ?? 0xffffff), type: 'vec3<f32>' },
            uBlend: { value: settings.blend ?? 0, type: 'f32' }
        }),
    isNoop: () => false
};

export default definition;
