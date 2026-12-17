// Layer: core. Sub-modes of the "Move Selected Pixels" tool. Kept in core so
// both the state layer (options strip) and the render layer (MoveEngine and
// its mode modules) can use the same vocabulary without importing each other.

/** Sub-modes of the Move-Pixels tool.
 * - `move`    — translate the floating selection (the move logic).
 * - `rotate`  — rotate / scale about the pivot (the former "transform" logic).
 * - `distort` — free 4-corner warp (see render/move/distortLogic).
 * - `warp`    — Photoshop-style mesh warp: a 4×4 Bézier control net. */

import { m } from '../i18n';

export type MoveToolMode = 'move' | 'rotate' | 'distort' | 'warp';

/** All sub-modes in display order. */
export const MOVE_TOOL_MODES: readonly MoveToolMode[] = ['move', 'rotate', 'distort', 'warp'];

/** Human readable labels for the options strip. */
export const MOVE_TOOL_MODE_LABELS: Record<MoveToolMode, string> = {
	move: m.move(),
	rotate: m.rotate(),
	distort: m.distort(),
	warp: m.warp()
};

export function isMoveToolMode(v: unknown): v is MoveToolMode {
	return v === 'move' || v === 'rotate' || v === 'distort' || v === 'warp';
}
