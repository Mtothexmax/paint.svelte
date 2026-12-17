import { m } from '../../i18n';
import type { EffectDefinition, EffectSettings } from '../types';
import { makeGlFilter } from '../shaders';

/**
 * Feather Object — modelled on BoltBait's "Feather Object" (Effects ▸ Object)
 * from his paint.net plugin pack.
 *
 * Algorithm: for every non-transparent pixel, find the distance to the
 * nearest fully transparent pixel within the feather radius. Pixels closer
 * than the radius to the object's edge get their alpha scaled down linearly
 * with that distance; pixels further inside stay untouched.
 *
 * Unlike a blur this:
 *  - never grows the object (transparent pixels stay transparent),
 *  - never smears colours (only alpha is changed),
 *  - leaves the canvas / layer border alone (out-of-bounds is not "edge").
 *
 * Color-matched offset (optional): instead of a plain distance cut, the inward
 * offset runs as N one-pixel steps that behave like a paint bucket growing in
 * from the transparent area — each step only removes edge pixels whose colour
 * is within the tolerance of the chosen colour. Non-matching pixels block the
 * growth, so e.g. a white halo is eaten away but the object itself is kept.
 */

/** One step of colour-matched erosion: a matching pixel touching a
 * transparent neighbour becomes transparent. Alternating 8- and 4-neighbour
 * steps approximate a round (octagonal) growth instead of a square one. */
const ERODE_MATCH_FRAGMENT = `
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
`;

const FEATHER_FRAGMENT = `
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
`;

const definition: EffectDefinition = {
    label: m.feather(),
    icon: '🪶',
    params: [
        {
            key: 'radius',
            label: m.feather_radius(),
            min: 0,
            max: 25,
            step: 1,
            default: 2
        },
        {
            key: 'offset',
            label: m.inward_offset(),
            min: 0,
            max: 25,
            step: 1,
            default: 0
        },
        {
            key: 'colorMatch',
            label: m.offset_only_matching_color(),
            kind: 'checkbox',
            default: 0
        },
        {
            key: 'matchColor',
            label: m.match_color(),
            min: 0,
            max: 0xffffff,
            step: 1,
            default: 0xffffff,
            kind: 'color'
        },
        {
            key: 'tolerance',
            label: m.tolerance_2(),
            min: 0,
            max: 100,
            step: 1,
            default: 20
        }
    ],
    filter: (settings: EffectSettings) => {
        const radius = settings.radius ?? 2;
        const offset = Math.round(settings.offset ?? 0);

        if (!(settings.colorMatch ?? 0) || offset <= 0) {
            return makeGlFilter(FEATHER_FRAGMENT, {
                uRadius: { value: radius, type: 'f32' },
                uOffset: { value: offset, type: 'f32' }
            });
        }

        // Colour-matched offset: N bucket-like erosion steps, then the plain
        // feather ramp measured from the new edge (offset already applied).
        const c = Math.max(0, Math.floor(settings.matchColor ?? 0xffffff)) & 0xffffff;
        const rgb: [number, number, number] = [((c >> 16) & 255) / 255, ((c >> 8) & 255) / 255, (c & 255) / 255];
        const tol = Math.max(0, Math.min(100, settings.tolerance ?? 20)) / 100;

        const chain = [];
        for (let i = 0; i < offset; i++) {
            chain.push(
                makeGlFilter(ERODE_MATCH_FRAGMENT, {
                    uMatchColor: { value: [rgb[0], rgb[1], rgb[2]], type: 'vec3<f32>' },
                    uTolerance: { value: tol, type: 'f32' },
                    uDiagonal: { value: i % 2 === 0 ? 1 : 0, type: 'f32' }
                })
            );
        }
        if (radius > 0) {
            chain.push(
                makeGlFilter(FEATHER_FRAGMENT, {
                    uRadius: { value: radius, type: 'f32' },
                    uOffset: { value: 0, type: 'f32' }
                })
            );
        }
        return chain;
    },
    isNoop: (settings: EffectSettings) =>
        (settings.radius ?? 2) <= 0 && (settings.offset ?? 0) <= 0
};

export default definition;
