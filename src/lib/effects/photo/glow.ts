import { m } from '../../i18n';
import type { EffectDefinition, EffectSettings } from '../types';
import { makeGlFilter } from '../shaders';

const RADIUS = 6;
const BRIGHTNESS = 10;
const CONTRAST = 10;

const GLOW_FRAGMENT = `
    precision highp float;

    varying vec2 vTextureCoord;
    uniform vec4 uInputSize;
    uniform sampler2D uTexture;

    uniform float uRadius;
    uniform float uBrightness;
    uniform float uContrast;

    // Gaussian over a disc: 96 samples on a sunflower spiral cover it evenly,
    // so no rings of copies show.
    vec4 getBlurred(vec2 uv, vec2 texel, float radius)
    {
        float sigma = max(radius * 0.6, 0.5);
        float reach = 2.5 * sigma;
        vec4 accum = vec4(0.0);
        float total = 0.0;
        vec2 dir = vec2(1.0, 0.0);
        mat2 turn = mat2(-0.7373688781, 0.6754902943, -0.6754902943, -0.7373688781);
        for (int i = 0; i < 96; i++)
        {
            float d = reach * sqrt((float(i) + 0.5) / 96.0);
            float w = exp(-0.5 * d * d / (sigma * sigma));
            accum += texture2D(uTexture, uv + dir * d * texel) * w;
            total += w;
            dir = turn * dir;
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
`;

const definition: EffectDefinition = {
    label: m.glow(),
    icon: '💡',
    params: [
        {
            key: 'radius',
            label: m.radius(),
            min: 1,
            max: 20,
            step: 1,
            default: RADIUS
        },
        {
            key: 'brightness',
            label: m.brightness(),
            min: -100,
            max: 100,
            step: 1,
            default: BRIGHTNESS,
            centerTick: true
        },
        {
            key: 'contrast',
            label: m.contrast(),
            min: -100,
            max: 100,
            step: 1,
            default: CONTRAST,
            centerTick: true
        }
    ],
    filter: (settings: EffectSettings) =>
        makeGlFilter(
            GLOW_FRAGMENT,
            {
                uRadius: { value: settings.radius, type: 'f32' },
                uBrightness: { value: settings.brightness / 100, type: 'f32' },
                uContrast: { value: settings.contrast / 100, type: 'f32' }
            }
        ),
    // Even at brightness and contrast 0 the softened picture is screened over
    // the original: it still glows.
    isNoop: (settings: EffectSettings) => settings.radius <= 0
};

export default definition;