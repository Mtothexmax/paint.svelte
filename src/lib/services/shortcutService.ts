// Layer: services. Global keyboard → command routing (plan A9). Ignores typing
// in editable targets and avoids hijacking while a modal dialog is open.

import { commands } from './commandRegistry';
import { dialog } from './dialogService';
import { get } from 'svelte/store';
import { cycleBrushSize } from '../state/ui';
import { isPasteCatcher } from '../components/canvas/pasteCatcher';

function isEditable(target: EventTarget | null): boolean {
	// The canvas keeps focus on a hidden textarea so image pastes arrive (see
	// pasteCatcher.ts). It is not a text field: shortcuts must still fire —
	// without this, Ctrl+W / Ctrl+O / Ctrl+S did nothing while it had focus.
	if (isPasteCatcher(target)) return false;
	if (!(target instanceof HTMLElement)) return false;
	const el = target;
	if (el.tagName === 'TEXTAREA') return true;
	if (el.isContentEditable) return true;
	if (el.tagName === 'INPUT') {
		// Only real text-ish inputs should block shortcuts. Range sliders,
		// checkboxes, color and buttons keep their keyboard focus but must NOT
		// swallow e.g. Ctrl+Z / Ctrl+Y.
		const type = (el as HTMLInputElement).type;
		return (
			type === 'text' ||
			type === 'search' ||
			type === 'number' ||
			type === 'email' ||
			type === 'url' ||
			type === 'password' ||
			type === 'tel'
		);
	}
	return false;
}

function keyToken(key: string): string {
	if (key.length === 1) return key.toLowerCase();
	// Normalise a handful of common named keys for matching against display strings.
	const map: Record<string, string> = {
		' ': 'space',
		'=': '=',
		'+': '+',
		'-': '-',
		'0': '0',
		'1': '1',
		Escape: 'escape',
		Delete: 'delete',
		Backspace: 'backspace'
	};
	return map[key] ?? key.toLowerCase();
}

function comboFromEvent(e: KeyboardEvent): string {
	const parts: string[] = [];
	if (e.ctrlKey || e.metaKey) parts.push('ctrl');
	if (e.altKey) parts.push('alt');
	if (e.shiftKey) parts.push('shift');
	if (e.key !== 'Control' && e.key !== 'Alt' && e.key !== 'Shift' && e.key !== 'Meta') {
		parts.push(keyToken(e.key));
	}
	return parts.join('+');
}

function comboFromShortcut(shortcut: string): string {
	return shortcut
		.split('+')
		.map((p) => p.trim())
		.map((p) => {
			const lower = p.toLowerCase();
			if (lower === 'ctrl' || lower === 'meta') return 'ctrl';
			if (lower === 'alt') return 'alt';
			if (lower === 'shift') return 'shift';
			return keyToken(p);
		})
		.join('+');
}

let started = false;

/** Starts the global keydown handler. Safe to call once. Returns a cleanup. */
export function startShortcutService(): () => void {
	if (started) return () => {};
	started = true;

	const handler = (e: KeyboardEvent) => {
		// Never fire while a modal dialog is open.
		if (get(dialog).kind) return;
		if (isEditable(e.target)) return;
		// brush size keys
		if (!e.ctrlKey && !e.metaKey && !e.altKey) {
			if (e.key === '[' || e.key === ']') {
				e.preventDefault();
				cycleBrushSize(e.key === '[' ? -1 : 1);
				return;
			}
		}
		const combo = comboFromEvent(e);
		const match = commands
			.all()
			.find((def) => [def.shortcut, ...(def.altShortcuts ?? [])].some((s) => s && comboFromShortcut(s) === combo));
		if (!match) return;
		e.preventDefault();
		if (commands.isEnabled(match.id)) {
			void commands.run(match.id);
		}
	};
	window.addEventListener('keydown', handler);
	return () => {
		window.removeEventListener('keydown', handler);
	};
}
