import { m } from '../../i18n';
import type { EffectDefinition, EffectSettings } from '../types';
import { makeGlFilter } from '../shaders';

const ANGLE = 25;
const DISTANCE = 10;

const MOTION_BLUR_FRAGMENT = `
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
        // About one sample per pixel of the streak, so no separate copies show.
        int samples = int(clamp(ceil(uDistance) + 1.0, 2.0, 1024.0));

        for (int i = 0; i < 1024; i++)
        {
            if (i >= samples) break;
            float t = float(i) / float(samples - 1);
            vec2 uv = vTextureCoord + startOffset + t * endOffset;
            acc += sampleTexture(uv);
        }

        gl_FragColor = acc / float(samples);
    }
`;

const definition: EffectDefinition = {
    label: m.motion_blur(),
    icon: '🎞️',
    params: [
        // Angle as a rotation dial. The dial reads 0 = up, clockwise (the
        // AnglePicker convention), but the shader's own theta is measured from
        // the +x axis with `end = (-cos t, sin t)` in UV space (y points down),
        // so theta = 0 points LEFT and theta grows counter-clockwise on screen.
        // `90 - angle` re-anchors it so the dial points the way the streak runs
        // (0 -> vertical, 90 -> horizontal), instead of 0 -> horizontal.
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
            key: 'distance',
            label: m.distance(),
            min: 0,
            max: 200,
            step: 1,
            default: DISTANCE
        },
        {
            key: 'centered',
            label: m.centered(),
            kind: 'checkbox',
            min: 0,
            max: 1,
            step: 1,
            default: 1
        },
        {
            key: 'edgeBehavior',
            label: m.edge_behavior(),
            kind: 'select',
            // A dropdown, not a slider: this is a fixed set of four named
            // choices. As a slider the label had to spell the options out
            // ("Edge Behavior (0:Clamp, 1:Wrap, 2:Mirror, 3:Transparent)")
            // because a range track cannot show them.
            options: [
                { value: 0, label: m.clamp() },
                { value: 1, label: m.wrap() },
                { value: 2, label: m.mirror() },
                { value: 3, label: m.transparent() }
            ],
            min: 0,
            max: 3,
            step: 1,
            default: 0
        }
    ],
    filter: (settings: EffectSettings) =>
        makeGlFilter(
            MOTION_BLUR_FRAGMENT,
            {
                // `90 - angle`: see the param comment — maps the dial's
                // (0 = up, clockwise) onto the shader's (-cos, +sin) theta.
                uAngle: { value: ((90 - settings.angle) * Math.PI) / 180, type: 'f32' },
                uDistance: { value: settings.distance, type: 'f32' },
                uCentered: { value: settings.centered ? 1 : 0, type: 'f32' },
                uEdgeMode: { value: settings.edgeBehavior ?? 0, type: 'f32' }
            },
            0 // Set padding to 0 so vTextureCoord [0,1] strictly aligns with image boundaries
        ),
    isNoop: (settings: EffectSettings) => settings.distance <= 0
};

export default definition;