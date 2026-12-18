import { m } from '../../i18n';
import type { EffectDefinition, EffectSettings } from '../types';
import { makeGlFilter } from '../shaders';

const ANGLE = 2;
const QUALITY = 2;

const RADIAL_BLUR_FRAGMENT = `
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

        // Samples by the length of the arc in pixels: quality 2 takes about one
        // per pixel, 5 two and a half, so far from the centre no separate
        // copies show.
        float arc = 2.0 * uAngle * length(relPx);
        int samples = int(clamp(ceil(arc * uQuality * 0.5) + 1.0, 8.0, 2048.0));

        for (int i = 0; i < 2048; i++)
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
`;

const definition: EffectDefinition = {
    label: m.radial_blur(),
    icon: '💫',
    params: [
        // Full 0..360 circle: the dial wraps, and the shader sweeps the arc
        // [-angle, +angle], so 360 is the strongest blur the effect offers.
        {
            key: 'angle',
            label: m.angle(),
            kind: 'angle',
            min: 0,
            max: 360,
            step: 1,
            default: ANGLE
        },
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
            max: 5,
            step: 1,
            default: QUALITY
        }
    ],
    filter: (settings: EffectSettings) =>
        makeGlFilter(
            RADIAL_BLUR_FRAGMENT,
            {
                uCenter: {
                    value: [settings.centerX / 100, settings.centerY / 100] as [number, number],
                    type: 'vec2<f32>'
                },
                uAngle: { value: (settings.angle * Math.PI) / 180, type: 'f32' },
                uQuality: { value: settings.quality, type: 'f32' }
            },
            0
        ),
    isNoop: (settings: EffectSettings) => settings.angle <= 0
};

export default definition;