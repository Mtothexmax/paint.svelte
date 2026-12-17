// Layer: services. Global keyboard → command routing (plan A9). Ignores typing
// in editable targets and avoids hijacking while a modal dialog is open.

import { get } from 'svelte/store';
import { commands } from './commandRegistry';
import { commandForEvent } from './keymap';
import { dialog } from './dialogService';
import { isTextTarget } from '../components/canvas/keyboard';

let started = false;

/** Starts the global keydown handler. Safe to call once. Returns a cleanup. */
export function startShortcutService(): () => void {
	if (started) return () => {};
	started = true;

	const handler = (e: KeyboardEvent) => {
		// Never fire while a modal dialog is open.
		if (get(dialog).kind || e.defaultPrevented || isTextTarget(e.target)) return;
		const match = commandForEvent(e);
		if (!match) return;
		e.preventDefault();
		if (commands.isEnabled(match.id)) void commands.run(match.id);
	};
	window.addEventListener('keydown', handler);
	return () => {
		started = false;
		window.removeEventListener('keydown', handler);
	};
}
