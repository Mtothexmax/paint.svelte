import { m } from '../../i18n';
import type { EffectDefinition, EffectSettings } from '../types';
import { makeGlFilter } from '../shaders';

const AMOUNT = 10;
const QUALITY = 3;

/** Samples along the streak per quality step; 64 is what Paint.NET used to take. */
const SAMPLES = [32, 64, 128, 256, 512];

const ZOOM_FRAGMENT = `
    precision highp float;

    varying vec2 vTextureCoord;
    uniform sampler2D uTexture;

    uniform vec2 uCenter;
    uniform float uAmount;
    uniform float uSamples;

    void main()
    {
        vec2 rel = vTextureCoord - uCenter;

        // Paint.NET bit-shift decay conversion: (fx >> 4) * fZ >> 10  =>  fx * (uAmount / 16384.0)
        // over 64 steps. More samples divide the same streak more finely.
        float decay = pow(1.0 - (uAmount / 16384.0), 63.0 / (uSamples - 1.0));

        vec4 accum = vec4(0.0);
        float count = 0.0;

        int samples = int(uSamples + 0.5);
        for (int i = 0; i < 512; i++)
        {
            if (i >= samples) break;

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
`;

const definition: EffectDefinition = {
    label: m.zoom_blur(),
    icon: '🎯',
    params: [
        {
            key: 'amount',
            label: m.amount(),
            min: 0,
            max: 100,
            step: 1,
            default: AMOUNT
        },
        // Centre as a draggable point rather than two sliders — this is the
        // "zoom from here" origin, so the pad reads far better than a pair of
        // numbers. `yDown` because the centre is a position in IMAGE space.
        {
            key: 'center',
            label: m.center(),
            kind: 'xy',
            minX: 0,
            maxX: 100,
            minY: 0,
            maxY: 100,
            step: 1,
            default: 50,
            defaultY: 50,
            yDown: true
        },
        {
            key: 'quality',
            label: m.quality(),
            min: 1,
            max: SAMPLES.length,
            step: 1,
            default: QUALITY
        }
    ],
    filter: (settings: EffectSettings) =>
        makeGlFilter(
            ZOOM_FRAGMENT,
            {
                uCenter: {
                    value: [settings.centerX / 100, settings.centerY / 100] as [number, number],
                    type: 'vec2<f32>'
                },
                uAmount: { value: settings.amount, type: 'f32' },
                // Layer effects saved before there was a quality have none.
                uSamples: { value: SAMPLES[(settings.quality ?? QUALITY) - 1] ?? SAMPLES[QUALITY - 1], type: 'f32' }
            },
            0
        ),
    isNoop: (settings: EffectSettings) => settings.amount <= 0
};

export default definition;