// Layer: components -> keyboard handling for the canvas. Only keys with a fixed job on the canvas; every other key runs the
// command it belongs to (services/shortcutService.ts).
import { get } from 'svelte/store';
import { documentRegistry } from '../../core/document/registry';
import { commandForEvent } from '../../services/keymap';
import { dialog } from '../../services/dialogService';
import {
	hasClipboardImage,
	pasteAsNewLayer,
	setNextPasteTarget,
	systemClipboardHasImage
} from '../../services/clipboardService';
import { focusPasteCatcher, isPasteCatcher } from './pasteCatcher';
import type { CanvasTools } from './canvasTools.svelte';
import { deselect } from '../../services/selectionService';

export function isTextTarget(target: EventTarget | null): boolean {
	// The hidden paste catcher is a textarea purely so the browser will emit
	// image 'paste' events — it must never count as "the user is typing".
	if (isPasteCatcher(target)) return false;
	if (!(target instanceof HTMLElement)) return false;
	if (target.tagName === 'TEXTAREA') return true;
	if (target.tagName === 'INPUT') {
		const t = (target as HTMLInputElement).type;
		return ['text', 'search', 'number', 'email', 'url', 'password', 'tel'].includes(t);
	}
	return target.isContentEditable;
}

/**
 * Controls that consume arrow keys themselves: a focused <select> steps its
 * options (e.g. the layer blend-mode dropdown), FilterSlider's track
 * ([role="slider"]) handles its own arrows, native range inputs adjust.
 * The canvas listener runs in the capture phase on window — without this
 * guard the arrows never reach the control: they get preventDefaulted into
 * a selection nudge instead. Text inputs are covered by isTextTarget above.
 */
function isArrowControl(target: EventTarget | null): boolean {
	if (!(target instanceof HTMLElement)) return false;
	return !!target.closest('select, input[type="range"], [role="slider"]');
}

/** Escape cancels an in-progress selection drag AND clears an active selection
 * (Paint.NET behaviour). Order matters: gradient -> line -> shape -> polygon ->
 * selection drag, then the floating-selection move, then the drop. */
function escapeKey(tools: CanvasTools): void {
	if (tools.gradient.draft) {
		tools.gradient.cancel();
		return;
	}
	if (tools.line.draft) {
		tools.line.cancel();
		return;
	}
	if (tools.shape.draft) {
		tools.shape.cancel();
		return;
	}
	if (tools.polygon.building) {
		tools.polygon.cancel();
		return;
	}
	if (tools.selection.active) tools.selection.cancel();
	// Escape always ends with NO selection. A floating move is committed
	// first, exactly like Deselect (Paint.NET "Finish") — to throw it away,
	// use Undo.
	if (tools.move.floating) tools.move.drop();
	// A move-selection drag is also interrupted: the selection reverts to its
	// original position before the selection itself is dropped.
	if (tools.move.selectionEngine?.dragging) tools.move.cancelSelectionMove();
	if (documentRegistry.active?.selection.active) deselect();
}

/**
 * Paste. The OS clipboard always wins, so Ctrl+V is normally left alone and
 * the browser's own 'paste' event does the work (that is the only way to get
 * an image out of Paint.NET / a screenshot). The internal copy is only used
 * when it could NOT be mirrored to the system clipboard — otherwise a stale
 * in-app copy would shadow the real thing.
 *
 * The browser does that for its own keys only; on any other keys Paste runs
 * as a normal command. Returns whether the event is dealt with.
 */
function pasteKey(e: KeyboardEvent): boolean {
	const key = e.key.toLowerCase();
	const native = (e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && key === 'v';
	const insert = e.shiftKey && !e.ctrlKey && !e.metaKey && !e.altKey && e.key === 'Insert';
	const command = commandForEvent(e)?.id;
	if (!insert && !(native && command === 'edit.paste')) {
		// Ctrl+V has another job now, or none: no paste event either.
		if (native && !command) e.preventDefault();
		return false;
	}
	// One key press, one paste: the shortcut service must not paste again.
	e.stopPropagation();
	// Holding the keys down must paste ONCE, not on every key repeat
	// (cancelling the keydown also cancels the browser's paste).
	if (e.repeat) {
		e.preventDefault();
		return true;
	}
	setNextPasteTarget('layer');
	// Ctrl/⌘+V must land on an EDITABLE node or Chrome will not emit a 'paste'
	// event for image content at all. Hand focus to the hidden catcher first —
	// synchronously, so it is in place by the time the browser runs the paste
	// command as the default action of this event.
	focusPasteCatcher();
	if (documentRegistry.active && !systemClipboardHasImage() && hasClipboardImage()) {
		e.preventDefault();
		pasteAsNewLayer();
	}
	return true;
}

export function handleKeyDown(e: KeyboardEvent, tools: CanvasTools): void {
	const typing = isTextTarget(e.target);
	const modal = !!get(dialog).kind;
	if (!typing && !modal && pasteKey(e)) return;
	// Escape cancels an in-progress selection drag AND clears an active
	// selection (Paint.NET behaviour). Guarded against typing inputs and open
	// modal dialogs so it never steals Escape from them.
	if (e.key === 'Escape' && !typing && !modal) {
		escapeKey(tools);
		return;
	}
	// Arrow keys nudge the selection (Move Selected Pixels / Move Selection
	// tools): 1 px per press, 10 px with Ctrl/⌘. Placed before the floating
	// guard so a floating selection always moves — like Paint.NET, where the
	// floating pixels follow the arrows regardless of what lifted them.
	const ARROW_STEP: Record<string, [number, number]> = {
		ArrowLeft: [-1, 0],
		ArrowRight: [1, 0],
		ArrowUp: [0, -1],
		ArrowDown: [0, 1]
	};
	const arrow = ARROW_STEP[e.key];
	if (arrow && !typing && !modal && !isArrowControl(e.target) && !tools.selection.active && documentRegistry.active) {
		e.preventDefault();
		e.stopPropagation();
		const step = e.ctrlKey || e.metaKey ? 10 : 1;
		tools.move.nudge(arrow[0] * step, arrow[1] * step);
		return;
	}
	// Enter places floating pixels. All other keys run commands (shortcut
	// service), which place or step back the float themselves as needed.
	if (tools.move.floating) {
		if (e.key === 'Enter' && !typing && !modal) {
			e.preventDefault();
			tools.move.drop();
		}
		return;
	}
	// Enter finishes an in-progress polygon-lasso selection.
	if (tools.polygon.building && e.key === 'Enter' && !typing && !modal) {
		e.preventDefault();
		tools.polygon.finish();
		return;
	}
	// Enter commits an editable line draft (not while still drawing it).
	if (tools.line.draft && !tools.line.draft.drawing && e.key === 'Enter' && !typing && !modal) {
		e.preventDefault();
		tools.line.finish();
		return;
	}
	// Enter commits a finished gradient line (not while still drawing it).
	if (tools.gradient.draft && !tools.gradient.draft.drawing && e.key === 'Enter' && !typing && !modal) {
		e.preventDefault();
		tools.gradient.finish();
		return;
	}
	if (e.code === 'Space' && !typing) {
		tools.spaceHeld = true;
		e.preventDefault();
	}
}

export function handleKeyUp(e: KeyboardEvent, tools: CanvasTools): void {
	if (e.code === 'Space') tools.spaceHeld = false;
}
