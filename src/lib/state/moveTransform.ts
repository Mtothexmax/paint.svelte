// Layer: state (Svelte adapter). The Move Selected Pixels transform session:
// one store publishes whether pixels are currently lifted (so the options
// strip can enable its Apply / Cancel buttons) and another carries the
// request back to the canvas, which owns the engine and clears it again.
//
// Same request-channel pattern as state/polygon.ts and state/text.ts — the
// options strip never touches the render engine directly.

import { get, writable } from 'svelte/store';

/** True while a lifted (floating) selection has an uncommitted transform. */
export const moveTransformFloating = writable(false);

export type MoveTransformAction = 'apply' | 'cancel';

/** Pending request from the options strip; the canvas performs it and resets. */
export const moveTransformAction = writable<MoveTransformAction | null>(null);

/** Commit the floating transform into the layer. */
export function requestMoveTransformApply(): void {
	moveTransformAction.set('apply');
}

/** Discard the floating transform (the pixels return to where they came from). */
export function requestMoveTransformCancel(): void {
	moveTransformAction.set('cancel');
}

/** Whether a history entry is a step of the floating transform session
 * (MoveEngine tags them; they only exist while that session floats). */
export function isFloatStep(entry: { tag?: unknown } | null | undefined): boolean {
	return !!entry && typeof (entry.tag as { floatSession?: unknown } | undefined)?.floatSession === 'number';
}

/** Paint.NET rule ("Finish Pixels"): any other doc / selection / layer
 * action first COMMITS a floating move — switching layers, applying an
 * effect, a new selection, another tab … Only undo / history travel and
 * Escape discard it (discardFloatingMove). Synchronous: the canvas performs
 * the drop before this returns. No-op when nothing floats. */
export function finishFloatingMove(): void {
	if (get(moveTransformFloating)) requestMoveTransformApply();
}

/** Puts floating pixels back where they came from (undo past the float). */
export function discardFloatingMove(): void {
	if (get(moveTransformFloating)) requestMoveTransformCancel();
}

/**
 * Paint.NET paste into the active layer: the canvas (which owns the move
 * engine) registers how to float `surfaceId` (owned by the receiver) at
 * `rect`. Returns false when it could not — the caller then falls back to a
 * new layer (surface already disposed).
 */
export interface PasteFloatHooks {
	label: string;
	undo(): void;
	redo(): void;
	cancel(): void;
	dispose(applied: boolean): void;
	copies(): string[];
}
type PasteFloatHandler = (
	surfaceId: string,
	rect: { x: number; y: number; width: number; height: number },
	hooks: PasteFloatHooks | null
) => boolean;
let pasteFloatHandler: PasteFloatHandler | null = null;

export function registerPasteFloat(handler: PasteFloatHandler | null): void {
	pasteFloatHandler = handler;
}

export function pasteFloatAvailable(): boolean {
	return !!pasteFloatHandler;
}

export function pasteAsFloat(
	surfaceId: string,
	rect: { x: number; y: number; width: number; height: number },
	hooks: PasteFloatHooks | null = null
): boolean {
	return pasteFloatHandler ? pasteFloatHandler(surfaceId, rect, hooks) : false;
}
