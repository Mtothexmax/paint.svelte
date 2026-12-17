// Layer: components/canvas. Keeps the keyboard focus where typing and pasting
// work: in the open text draft, else in the hidden paste catcher.
import { focusPasteCatcher, registerPasteCatcher } from './pasteCatcher';
import type { TextDraft } from './textDraft.svelte';

/** Own the focus so image pastes reach us — including via the browser's own
 * Edit > Paste menu item, which targets whatever has focus. Whenever focus
 * falls back to <body> we take it again; a real input (text tool, dialogs)
 * keeps it. Until `signal` aborts. */
export function keepCanvasFocus(catcher: HTMLTextAreaElement, text: TextDraft, signal: AbortSignal): void {
	registerPasteCatcher(catcher);
	signal.addEventListener('abort', () => registerPasteCatcher(null));
	focusPasteCatcher();
	// …but NOT while the user is working inside a dialog. Clicking
	// non-focusable dialog content (an error message, a label) drops
	// focus to <body>, and re-taking it moves the caret into the paste
	// catcher — which COLLAPSES the text selection the user is dragging.
	// That is why no text in any dialog could be selected/copied.
	// The origin of the gesture decides: inside `.m-dialog` we stand
	// down for as long as that dialog is open.
	let pointerInDialog = false;
	const notePointerOrigin = (e: PointerEvent) => {
		const el = e.target as Element | null;
		pointerInDialog = !!el?.closest?.('.m-dialog');
	};
	const idle = () =>
		setTimeout(() => {
			if (pointerInDialog && document.querySelector('.m-dialog')) return;
			// Phone font sheet: focusing the draft would open the keyboard over it.
			if (document.querySelector('.fontdrop-sheet .m-sheet.on')) return;
			// With a text draft open, typing belongs to the draft: after
			// clicking e.g. Bold/Italic in the toolbar, focus goes back to
			// it. Real inputs (font size, font search) keep their focus.
			if (text.draft && text.area) {
				const a = document.activeElement as HTMLElement | null;
				const typingElsewhere =
					!!a && a !== text.area && a !== catcher &&
					(a.tagName === 'INPUT' || a.tagName === 'TEXTAREA' || a.tagName === 'SELECT' || a.isContentEditable);
				if (!typingElsewhere && a !== text.area) text.area.focus({ preventScroll: true });
				return;
			}
			focusPasteCatcher();
		}, 0);
	const onWindowFocus = () => {
		if (text.draft) text.area?.focus();
		else focusPasteCatcher();
	};
	// An open text draft owns the keyboard. Font activation for the
	// text tool (Local Font Access) can blur/refocus the window, and the
	// catcher's re-grab then swallowed every typed key — the text
	// "never appeared". Whatever moves focus into the catcher while a
	// draft is open, hand it straight back to the draft.
	const onFocusIn = (e: FocusEvent) => {
		if (text.draft && text.area && e.target === catcher) {
			queueMicrotask(() => text.area?.focus({ preventScroll: true }));
		}
	};
	document.addEventListener('focusin', onFocusIn, { capture: true, signal });
	document.addEventListener('pointerdown', notePointerOrigin, { capture: true, signal });
	document.addEventListener('focusout', idle, { signal });
	// Clicks too: closing a dialog removes the focused node, which
	// drops focus to <body> without firing 'focusout'.
	document.addEventListener('click', idle, { capture: true, signal });
	window.addEventListener('focus', onWindowFocus, { signal });
}
