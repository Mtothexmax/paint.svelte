// Layer: components -> keyboard handling for the canvas. Pure functions over a
// caller-supplied API object (the component provides closures over its reactive
// state). The shortcuts are a data-driven table; guards encode priority.
import { isFloatStep } from '../../state/moveTransform';
import { get } from 'svelte/store';
import { documentRegistry } from '../../core/document/registry';
import { commands } from '../../services/commandRegistry';
import { dialog } from '../../services/dialogService';
import { activeToolId, foregroundColor } from '../../state/ui';
import {
	copySelection,
	cutSelection,
	hasClipboardImage,
	pasteAsNewLayer,
	setNextPasteTarget,
	systemClipboardHasImage
} from '../../services/clipboardService';
import { focusPasteCatcher, isPasteCatcher } from './pasteCatcher';
import {
	deleteSelection,
	deselect,
	fillSelection,
	invertSelection,
	selectAll
} from '../../services/selectionService';

/** State + action surface the key handlers run against (the component supplies
 * closures over its reactive state). */
export interface KeyApi {
	// gesture flags
	gradientDraft(): boolean;
	gradientDrawing(): boolean;
	lineDraft(): boolean;
	lineDrawing(): boolean;
	shapeDraft(): boolean;
	polyBuilding(): boolean;
	selecting(): boolean;
	moveFloating(): boolean;
	moveSelDragging(): boolean;
	spaceHeld(): boolean;
	setSpaceHeld(v: boolean): void;
	// actions
	cancelGradientDraft(): void;
	cancelLineDraft(): void;
	cancelShapeDraft(): void;
	cancelPolygon(): void;
	cancelSelectDrag(): void;
	dropMove(): void;
	cancelMove(): void;
	cancelMoveSelection(): void;
	finishPolygon(): void;
	finishLineDraft(): void;
	finishGradientDraft(): void;
	syncTransformUi(): void;
	nudgeSelection(dx: number, dy: number): void;
}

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
function escapeKey(a: KeyApi): void {
	if (a.gradientDraft()) {
		a.cancelGradientDraft();
		return;
	}
	if (a.lineDraft()) {
		a.cancelLineDraft();
		return;
	}
	if (a.shapeDraft()) {
		a.cancelShapeDraft();
		return;
	}
	if (a.polyBuilding()) {
		a.cancelPolygon();
		return;
	}
	if (a.selecting()) a.cancelSelectDrag();
	// Escape always ends with NO selection. A floating move is committed
	// first, exactly like Deselect (Paint.NET "Finish") — to throw it away,
	// use Undo.
	if (a.moveFloating()) a.dropMove();
	// A move-selection drag is also interrupted: the selection reverts to its
	// original position before the selection itself is dropped.
	if (a.moveSelDragging()) a.cancelMoveSelection();
	if (documentRegistry.active?.selection.active) deselect();
}

const CTRL_SHORTCUTS: Record<string, (e: KeyboardEvent, a: KeyApi) => boolean> = {
	z: (e) => {
		const doc = documentRegistry.active!;
		if (e.shiftKey) doc.history.redo();
		else doc.history.undo();
		documentRegistry.notifyChange(doc);
		return true;
	},
	y: () => {
		const doc = documentRegistry.active!;
		doc.history.redo();
		documentRegistry.notifyChange(doc);
		return true;
	},
	a: (_e, a) => {
		selectAll();
		a.syncTransformUi();
		return true;
	},
	d: () => {
		deselect();
		return true;
	},
	i: (e) => {
		if (e.shiftKey) commands.run('adjustments.invertColors');
		else invertSelection();
		return true;
	},
	c: (e) => (e.shiftKey ? false : (copySelection(), true)),
	x: (e) => (e.shiftKey ? false : (cutSelection(), true)),
	// Paste: the OS clipboard always wins, so Ctrl+V is normally left alone and
	// the browser's own 'paste' event does the work (that is the only way to
	// get an image out of Paint.NET / a screenshot). The internal clipboard is
	// only used when our last copy could NOT be mirrored to the system
	// clipboard — otherwise a stale in-app copy would shadow the real thing.
	v: () => (systemClipboardHasImage() || !hasClipboardImage() ? false : (pasteAsNewLayer(), true))
};

export function handleKeyDown(e: KeyboardEvent, a: KeyApi): void {
	const typing = isTextTarget(e.target);
	const modal = !!get(dialog).kind;
	// Ctrl/⌘+V (or Shift+Insert) must land on an EDITABLE node or Chrome will
	// not emit a 'paste' event for image content at all. Hand focus to the
	// hidden catcher first — synchronously, so it is in place by the time the
	// browser runs the paste command as the default action of this event.
	if (!typing && !modal && (e.ctrlKey || e.metaKey) && !e.altKey) {
		const isV = e.key.toLowerCase() === 'v';
		if (isV || (e.shiftKey && e.key === 'Insert')) {
			// Holding the keys down must paste ONCE, not on every key repeat
			// (cancelling the keydown also cancels the browser's paste).
			if (e.repeat) {
				e.preventDefault();
				e.stopPropagation();
				return;
			}
			// Ctrl+V floats into the active layer, Ctrl+Shift+V adds a layer.
			setNextPasteTarget(isV && e.shiftKey ? 'newLayer' : 'layer');
			focusPasteCatcher();
		}
	}
	// Escape cancels an in-progress selection drag AND clears an active
	// selection (Paint.NET behaviour). Guarded against typing inputs and open
	// modal dialogs so it never steals Escape from them.
	if (e.key === 'Escape' && !typing && !modal) {
		escapeKey(a);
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
	if (arrow && !typing && !modal && !isArrowControl(e.target) && !a.selecting() && documentRegistry.active) {
		e.preventDefault();
		e.stopPropagation();
		const step = e.ctrlKey || e.metaKey ? 10 : 1;
		a.nudgeSelection(arrow[0] * step, arrow[1] * step);
		return;
	}
	// Ctrl+C / X / A / D / I while pixels float: place them first (Pinta),
	// then run the command on the result — so a copy after moving a pasted
	// image copies it where it is NOW and remembers that spot for the next
	// paste (instead of being swallowed by the guard below).
	if (a.moveFloating() && !typing && !modal && (e.ctrlKey || e.metaKey) && !e.altKey) {
		const key = e.key.toLowerCase();
		if (key !== 'z' && key !== 'y' && key !== 'v' && CTRL_SHORTCUTS[key]) a.dropMove();
	}
	// While a floating selection exists the document is in a transient state —
	// no other keyboard action may interleave. Escape and Enter drop it;
	// everything else waits until the selection is dropped.
	if (a.moveFloating()) {
		if (e.key === 'Enter' && !typing && !modal) {
			e.preventDefault();
			a.dropMove();
		}
		// Undo / redo step through the transform's own history steps; undo
		// past the first one puts the pixels back where they were.
		const key = e.key.toLowerCase();
		if ((e.ctrlKey || e.metaKey) && (key === 'z' || key === 'y') && !typing && !modal) {
			e.preventDefault();
			const doc = documentRegistry.active;
			if (!doc) return;
			if (key === 'y' || e.shiftKey) {
				if (isFloatStep(doc.history.peekRedo())) doc.history.redo();
			} else if (isFloatStep(doc.history.peekUndo())) {
				doc.history.undo();
			} else {
				a.cancelMove();
			}
			documentRegistry.notifyChange(doc);
		}
		return;
	}
	// Enter finishes an in-progress polygon-lasso selection.
	if (a.polyBuilding() && e.key === 'Enter' && !typing && !modal) {
		e.preventDefault();
		a.finishPolygon();
		return;
	}
	// Enter commits an editable line draft (not while still drawing it).
	if (a.lineDraft() && !a.lineDrawing() && e.key === 'Enter' && !typing && !modal) {
		e.preventDefault();
		a.finishLineDraft();
		return;
	}
	// Enter commits a finished gradient line (not while still drawing it).
	if (a.gradientDraft() && !a.gradientDrawing() && e.key === 'Enter' && !typing && !modal) {
		e.preventDefault();
		a.finishGradientDraft();
		return;
	}
	// Undo / Redo and the selection commands — handled here directly
	// (layout-robust on every keyboard) so a brush stroke can always be
	// reverted with Ctrl+Z / Ctrl+Y and selections via Ctrl+A/D/I. The
	// stopPropagation below is required: the commands also carry shortcut
	// strings for the menu, and without it the global shortcut service would
	// run them a second time.
	if (!typing && (e.ctrlKey || e.metaKey) && !e.altKey && !modal && documentRegistry.active) {
		const handled = CTRL_SHORTCUTS[e.key.toLowerCase()]?.(e, a);
		if (handled) {
			e.preventDefault();
			e.stopPropagation();
			return;
		}
	}
	// Delete erases the selection content on the active layer (no modifiers;
	// guarded against typing in inputs and open dialogs).
	if (!typing && !modal && !e.ctrlKey && !e.metaKey && !e.altKey && e.key === 'Delete') {
		if (documentRegistry.active?.selection.active) {
			e.preventDefault();
			e.stopPropagation();
			deleteSelection();
			return;
		}
	}
	// Backspace fills the active layer (or the current selection, when one
	// exists) with the foreground colour.
	if (!typing && !modal && !e.ctrlKey && !e.metaKey && !e.altKey && e.key === 'Backspace') {
		e.preventDefault();
		e.stopPropagation();
		fillSelection(get(foregroundColor));
		return;
	}
	// Single-key tool shortcuts (Paint.NET style): B = brush.
	if (!typing && !modal && !e.ctrlKey && !e.metaKey && !e.altKey && !e.repeat) {
		const tool = TOOL_KEYS[e.key.toLowerCase()];
		if (tool) {
			e.preventDefault();
			activeToolId.set(tool);
			return;
		}
	}
	if (e.code === 'Space' && !typing) {
		a.setSpaceHeld(true);
		e.preventDefault();
	}
}

/** Letter → tool id for the single-key tool shortcuts. */
const TOOL_KEYS: Record<string, string> = {
	b: 'brush'
};

export function handleKeyUp(e: KeyboardEvent, a: KeyApi): void {
	if (e.code === 'Space') a.setSpaceHeld(false);
}