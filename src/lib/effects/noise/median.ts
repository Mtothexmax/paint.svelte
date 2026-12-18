import { m } from '../../i18n';
import type { EffectDefinition, EffectSettings } from '../types';
import { makeGlFilter } from '../shaders';
import { runCpuParallel } from '../cpu/run';

const RADIUS = 10;
const PERCENTILE = 50;

/** Up to this radius the window fits into one shader pass and is exact. */
const GPU_RADIUS = 6;
/** Pixels in a round window of radius 6. */
const SAMPLES = 113;

// Each channel's value at the wanted percentile among the pixels of a round
// window, found by halving the range 8 times (one step per bit). Larger
// windows are computed exactly on the CPU (cpu/median.ts); only a live layer
// effect, which has to be a shader, takes 113 pixels spread over the whole
// window there instead.
const FRAGMENT = `#version 300 es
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
    int r = int(uRadius + 0.5);
    vec4 samples[${SAMPLES}];
    int n = 0;

    if (r <= ${GPU_RADIUS})
    {
        for (int dy = -${GPU_RADIUS}; dy <= ${GPU_RADIUS}; dy++)
        {
            for (int dx = -${GPU_RADIUS}; dx <= ${GPU_RADIUS}; dx++)
            {
                if (dx * dx + dy * dy > r * r) continue;
                vec2 uv = vTextureCoord + vec2(float(dx), float(dy)) * texel;
                if (uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) continue;
                samples[n++] = texture(uTexture, uv);
            }
        }
    }
    else
    {
        // A sunflower spiral spreads the samples evenly over the window.
        vec2 dir = vec2(1.0, 0.0);
        const mat2 turn = mat2(-0.7373688781, 0.6754902943, -0.6754902943, -0.7373688781);
        for (int i = 0; i < ${SAMPLES}; i++)
        {
            vec2 off = floor(dir * uRadius * sqrt((float(i) + 0.5) / ${SAMPLES}.0) + 0.5);
            dir = turn * dir;
            vec2 uv = vTextureCoord + off * texel;
            if (uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) continue;
            samples[n++] = texture(uTexture, uv);
        }
    }

    float rank = floor(uPercentile * float(n - 1)) + 0.5;
    vec4 lo = vec4(0.0);
    vec4 hi = vec4(1.0);
    for (int s = 0; s < 8; s++)
    {
        vec4 mid = (lo + hi) * 0.5;
        vec4 count = vec4(0.0);
        for (int i = 0; i < ${SAMPLES}; i++)
        {
            if (i >= n) break;
            count += step(samples[i], mid);
        }
        vec4 enough = step(vec4(rank), count);
        hi = mix(hi, mid, enough);
        lo = mix(mid, lo, enough);
    }
    fragColor = (lo + hi) * 0.5;
}
`;

const definition: EffectDefinition = {
    label: m.median(),
    icon: '🧂',

    params: [
        {
            key: 'radius',
            label: m.radius(),
            min: 1,
            max: 100,
            step: 1,
            default: RADIUS
        },
        {
            key: 'percentile',
            label: m.percentile(),
            min: 0,
            max: 100,
            step: 1,
            default: PERCENTILE
        }
    ],

    filter: (settings: EffectSettings) =>
        makeGlFilter(FRAGMENT, {
            uRadius: { value: Math.max(1, Math.round(settings.radius)), type: 'f32' },
            uPercentile: { value: (settings.percentile ?? PERCENTILE) / 100, type: 'f32' }
        }),

    compute: (input, settings, signal) =>
        runCpuParallel('median', input, { radius: settings.radius, percentile: settings.percentile ?? PERCENTILE }, signal, Math.round(settings.radius)),
    usesCompute: (settings: EffectSettings) => Math.round(settings.radius) > GPU_RADIUS,

    isNoop: (settings: EffectSettings) => settings.radius <= 0
};

export default definition;
