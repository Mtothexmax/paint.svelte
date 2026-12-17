// Layer: components/canvas. A pointer lets go of the canvas, or the browser
// takes it away: whatever it was doing is finished or dropped.
import { cloneStrokeOffset } from '../../state/clone';
import type { CanvasTools } from './canvasTools.svelte';

export function handleEndPointer(e: PointerEvent, tools: CanvasTools): void {
	tools.zoomRightHeld = false;
	let busy = false;
	for (const stroke of [tools.clone, tools.recolor, tools.brush]) {
		if (!stroke.owns(e)) continue;
		stroke.finish();
		if (stroke === tools.clone) cloneStrokeOffset.set(null);
		busy = true;
	}
	// The release of the first drag only opens the points of the line or
	// gradient (no commit yet).
	if (tools.line.release(e)) busy = true;
	if (tools.gradient.release(e)) busy = true;
	if (tools.shape.owns(e)) {
		tools.shape.finish();
		busy = true;
	}
	if (tools.move.endDrag(e)) busy = true;
	if (tools.endPan(e)) busy = true;
	if (tools.selection.owns(e)) {
		tools.selection.finish(e);
		busy = true;
	}
	if (busy) tools.view.releasePointer(e);
}

export function handleCancelPointer(e: PointerEvent, tools: CanvasTools): void {
	tools.zoomRightHeld = false;
	for (const stroke of [tools.clone, tools.recolor, tools.brush]) {
		if (!stroke.owns(e)) continue;
		stroke.cancel();
		if (stroke === tools.clone) cloneStrokeOffset.set(null);
	}
	tools.line.interrupt(e);
	tools.gradient.interrupt(e);
	if (tools.shape.owns(e)) tools.shape.cancel();
	tools.move.cancelDrag(e);
	if (tools.selection.owns(e)) tools.selection.cancel();
	tools.endPan(e);
}
