// Layer: state. The tools by name, and choosing one.

import { get } from 'svelte/store';
import { activeToolId, lassoVariant } from './ui';

/** In the order of the Paint.NET toolbar, row by row (two columns). */
export const TOOLS = [
	{ id: 'select-rect', label: 'Rectangle Select' },
	{ id: 'move-pixels', label: 'Move Selected Pixels' },
	{ id: 'lasso', label: 'Lasso Select' },
	{ id: 'move-selection', label: 'Move Selection' },
	{ id: 'select-ellipse', label: 'Ellipse Select' },
	{ id: 'zoom', label: 'Zoom' },
	{ id: 'wand', label: 'Magic Wand' },
	{ id: 'pan', label: 'Pan' },
	{ id: 'bucket', label: 'Paint Bucket' },
	{ id: 'gradient', label: 'Gradient' },
	{ id: 'brush', label: 'Paintbrush' },
	{ id: 'eraser', label: 'Eraser' },
	{ id: 'pencil', label: 'Pencil' },
	{ id: 'eyedropper', label: 'Color Picker' },
	{ id: 'clone-stamp', label: 'Clone Stamp' },
	{ id: 'recolor', label: 'Recolor' },
	{ id: 'text', label: 'Text' },
	{ id: 'line', label: 'Line / Curve' },
	{ id: 'shape', label: 'Shapes' }
] as const;

export type ToolId = (typeof TOOLS)[number]['id'];

export function pickTool(id: ToolId): void {
	// The Lasso button opens the lasso variant used last (freehand / polygon).
	activeToolId.set(id === 'lasso' ? get(lassoVariant) : id);
}
