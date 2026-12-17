// Layer: services. The user's own keyboard shortcuts (File ▸ Settings ▸
// Shortcuts): what they changed, on top of each command's default keys.

import { writable } from 'svelte/store';
import { m } from '../i18n';
import { comboFromEvent, normalizeCombo, showCombo } from '../core/keys';
import { getSettings, saveSettings } from './settingsService';
import { commands, type CommandDef } from './commandRegistry';

const KEY = 'shortcuts';

/** Command id → its only combination now ('' = none). Not listed = default. */
export type Keymap = Record<string, string>;

/** "Undo (Ctrl+Z)" for a button's tooltip; pass `$keymapVersion` to keep it
 * current. */
export function withKeys(text: string, id: string, _version?: number): string {
	const keys = commands.shortcut(id);
	return keys ? `${text} (${keys})` : text;
}

const load = (): Keymap =>
	Object.fromEntries(Object.entries(getSettings<Keymap>(KEY, {})).filter((e) => typeof e[1] === 'string'));

let custom: Keymap = typeof localStorage === 'undefined' ? {} : load();
/** Changes whenever a shortcut does (for the settings page). */
export const keymapVersion = writable(0);

function change(next: Keymap): void {
	custom = next;
	saveSettings(KEY, custom);
	keymapVersion.update((n) => n + 1);
}

/** Every combination that runs the command, the one shown in menus first. */
export function combosOf(def: CommandDef): string[] {
	const own = custom[def.id];
	if (own !== undefined) return own ? [own] : [];
	return [def.shortcut, ...(def.altShortcuts ?? [])].filter((s) => !!s).map((s) => normalizeCombo(s!));
}

const KEY_NAMES = {
	ctrl: m.key_ctrl(),
	alt: m.key_alt(),
	shift: m.key_shift(),
	delete: m.key_delete(),
	insert: m.key_insert(),
	home: m.key_home(),
	end: m.key_end(),
	pageup: m.key_page_up(),
	pagedown: m.key_page_down(),
	backspace: m.key_backspace()
};
/** A combination as it is written on the keyboard of the app's language. */
export const showKeys = (combo: string): string => showCombo(combo, KEY_NAMES);

commands.shortcutSource = (def) => {
	const [first] = combosOf(def);
	return first && showKeys(first);
};

/** The command a combination runs, if any. */
export function commandFor(combo: string): CommandDef | undefined {
	return combo ? commands.all().find((def) => combosOf(def).includes(combo)) : undefined;
}
export const commandForEvent = (e: KeyboardEvent) => commandFor(comboFromEvent(e));

/** Gives `combo` to the command ('' = no shortcut). A command that had it
 * loses it and is returned. */
export function assignShortcut(id: string, combo: string): CommandDef | null {
	const next = { ...custom };
	const other = commandFor(combo);
	if (other && other.id !== id) {
		// It keeps another default combination, if it has one left.
		next[other.id] = combosOf(other).find((c) => c !== combo) ?? '';
	}
	next[id] = combo;
	change(next);
	return other && other.id !== id ? other : null;
}

export const isCustomShortcut = (id: string) => custom[id] !== undefined;
export const hasCustomShortcuts = () => Object.keys(custom).length > 0;

/** Back to the default keys; a command that was given them loses them. */
export function resetShortcut(id: string): void {
	const next = { ...custom };
	delete next[id];
	const def = commands.get(id);
	const taken = def
		? Object.entries(next).filter(([, combo]) => combo && [def.shortcut, ...(def.altShortcuts ?? [])].some((s) => s && normalizeCombo(s) === combo))
		: [];
	for (const [other] of taken) next[other] = '';
	change(next);
}

export const resetAllShortcuts = () => change({});
