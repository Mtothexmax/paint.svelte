import { m } from '../../i18n';
import type { EffectDefinition, EffectSettings } from '../types';
import { makeGlFilter } from '../shaders';

const DEFAULT_AMOUNT = 3;

// Organic per-pixel random displacement frosted glass matching Rick Brewster's Paint.NET behavior
const FROST_FRAGMENT = `
    precision highp float;
    in vec2 vTextureCoord;
    uniform highp vec4 uInputSize;
    uniform sampler2D uTexture;
    out vec4 finalColor;

    uniform float uAmount;

    // Dave Hoskins' hash without sine: stays even on large pictures, where
    // fract(sin(...)) runs out of precision and bunches up.
    vec2 hash22(vec2 p)
    {
        vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
        p3 += dot(p3, p3.yzx + 33.33);
        return fract((p3.xx + p3.yz) * p3.zy);
    }

    void main()
    {
        vec2 px = vTextureCoord * uInputSize.xy;
        
        // A random offset within [-uAmount, uAmount] per pixel, onto the centre
        // of a whole pixel of the picture (no blending with neighbours).
        vec2 offset = (hash22(floor(px)) * 2.0 - 1.0) * uAmount;
        vec2 destPx = clamp(floor(px + offset) + 0.5, vec2(0.5), uInputSize.xy - 0.5);
        vec2 destUv = destPx * uInputSize.zw;
        
        finalColor = texture(uTexture, destUv);
    }
`;

const definition: EffectDefinition = {
    label: m.frosted_glass(),
    icon: '🧊',
    params: [
        {
            key: 'amount',
            label: m.amount(),
            min: 1,
            max: 100,
            step: 1,
            default: DEFAULT_AMOUNT
        }
    ],
    filter: (settings: EffectSettings) => {
        const amount = settings.amount ?? DEFAULT_AMOUNT;
        return makeGlFilter(FROST_FRAGMENT, { uAmount: { value: amount, type: 'f32' } });
    },
    isNoop: (settings: EffectSettings) => (settings.amount ?? DEFAULT_AMOUNT) <= 0
};

export default definition;