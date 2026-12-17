// Layer: state. The tools by name, and choosing one.

import { m } from '../i18n';
import { get } from 'svelte/store';
import { activeToolId, lassoVariant } from './ui';

/** In the order of the Paint.NET toolbar, row by row (two columns). */
export const TOOLS = [
	{ id: 'select-rect', label: m.rectangle_select() },
	{ id: 'move-pixels', label: m.move_selected_pixels() },
	{ id: 'lasso', label: m.lasso_select() },
	{ id: 'move-selection', label: m.move_selection() },
	{ id: 'select-ellipse', label: m.ellipse_select() },
	{ id: 'zoom', label: m.zoom() },
	{ id: 'wand', label: m.magic_wand() },
	{ id: 'pan', label: m.pan() },
	{ id: 'bucket', label: m.paint_bucket() },
	{ id: 'gradient', label: m.gradient() },
	{ id: 'brush', label: m.paintbrush() },
	{ id: 'eraser', label: m.eraser() },
	{ id: 'pencil', label: m.pencil() },
	{ id: 'eyedropper', label: m.color_picker() },
	{ id: 'clone-stamp', label: m.clone_stamp() },
	{ id: 'recolor', label: m.recolor() },
	{ id: 'text', label: m.text() },
	{ id: 'line', label: m.line_curve() },
	{ id: 'shape', label: m.shapes() }
] as const;

export type ToolId = (typeof TOOLS)[number]['id'];

export function pickTool(id: ToolId): void {
	// The Lasso button opens the lasso variant used last (freehand / polygon).
	activeToolId.set(id === 'lasso' ? get(lassoVariant) : id);
}
