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
        const padding = Math.ceil(amount);
        return makeGlFilter(
            FROST_FRAGMENT,
            { 
                uAmount: { value: amount, type: 'f32' },
                uPadding: { value: padding, type: 'f32' }
            },
            padding
        );
    },
    isNoop: (settings: EffectSettings) => (settings.amount ?? DEFAULT_AMOUNT) <= 0
};

export default definition;