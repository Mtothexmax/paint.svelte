// Layer: core. The names of the paint brush's tips; how each one paints is in
// render/brushTips.ts.

export const BRUSH_TIPS = ['round', 'pencil', 'ink', 'calligraphy', 'airbrush', 'charcoal', 'spray', 'bristle'] as const;
export type BrushTip = (typeof BRUSH_TIPS)[number];
