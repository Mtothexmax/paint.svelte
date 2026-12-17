// Layer: core (framework-free). Key combinations: read from an event, written
// as text ("Ctrl+Shift+K"), compared in one canonical form ("ctrl+shift+k").

/** Written names of keys whose event name differs or is a symbol. */
const NAMES: Record<string, string> = {
	del: 'delete',
	ins: 'insert',
	esc: 'escape',
	' ': 'space',
	'+': 'plus',
	meta: 'ctrl',
	cmd: 'ctrl'
};
const SHOWN: Record<string, string> = {
	ctrl: 'Ctrl',
	alt: 'Alt',
	shift: 'Shift',
	delete: 'Del',
	insert: 'Ins',
	escape: 'Esc',
	plus: '+',
	pageup: 'Page Up',
	pagedown: 'Page Down'
};
const MODIFIERS = ['ctrl', 'alt', 'shift'];
/** Pressed on their own these are no combination (yet). */
const MODIFIER_KEYS = new Set(['Control', 'Alt', 'Shift', 'Meta', 'AltGraph', 'CapsLock', 'NumLock', 'Dead', 'Process', 'Unidentified']);
/** Keys with a fixed job on the canvas and in windows. */
const RESERVED = new Set(['escape', 'enter', 'tab', 'space', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'contextmenu']);

const token = (key: string) => NAMES[key.toLowerCase()] ?? key.toLowerCase();

type KeyPress = Pick<KeyboardEvent, 'key' | 'ctrlKey' | 'metaKey' | 'altKey' | 'shiftKey'>;

/** The combination of a key press; '' while only modifiers are held. */
export function comboFromEvent(e: KeyPress): string {
	if (!e.key || MODIFIER_KEYS.has(e.key)) return '';
	const parts: string[] = [];
	if (e.ctrlKey || e.metaKey) parts.push('ctrl');
	if (e.altKey) parts.push('alt');
	if (e.shiftKey) parts.push('shift');
	return [...parts, token(e.key)].join('+');
}

/** "Ctrl+Shift+K" → "ctrl+shift+k" (any order and case of the modifiers). */
export function normalizeCombo(text: string): string {
	const t = text.trim();
	if (!t) return '';
	// The key itself may be "+": "Ctrl++" or just "+".
	const plus = t === '+' || t.endsWith('++');
	const parts = (plus ? t.slice(0, -1) : t).split('+').filter(Boolean).map((p) => token(p.trim()));
	if (plus) parts.push('plus');
	const key = parts.filter((p) => !MODIFIERS.includes(p)).pop();
	return key ? [...MODIFIERS.filter((m) => parts.includes(m)), key].join('+') : '';
}

/** The combination as people read it; `names` has the keys' names in their language. */
export function showCombo(combo: string, names: Record<string, string> = {}): string {
	return normalizeCombo(combo)
		.split('+')
		.filter(Boolean)
		.map((p) => names[p] ?? SHOWN[p] ?? p[0].toUpperCase() + p.slice(1))
		.join('+');
}

/** Whether a combination may be given to a command. */
export function isAssignable(combo: string): boolean {
	const key = combo.split('+').pop() ?? '';
	return !!key && !RESERVED.has(key);
}
