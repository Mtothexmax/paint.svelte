import { describe, expect, it } from 'vitest';
import { comboFromEvent, isAssignable, normalizeCombo, showCombo } from '../../src/lib/core/keys';

const press = (key: string, mods = '') => ({ key, ctrlKey: mods.includes('c'), altKey: mods.includes('a'), shiftKey: mods.includes('s'), metaKey: mods.includes('m') });

describe('key combinations', () => {
	it('match however they are written', () => {
		expect(comboFromEvent(press('K', 'cs'))).toBe(normalizeCombo('Shift+Ctrl+k'));
		expect(comboFromEvent(press('Delete'))).toBe(normalizeCombo('Del'));
		expect(comboFromEvent(press('z', 'm'))).toBe(normalizeCombo('Ctrl+Z'));
		expect(comboFromEvent(press('+', 'c'))).toBe(normalizeCombo('Ctrl++'));
		expect(comboFromEvent(press('-', 'c'))).toBe(normalizeCombo('Ctrl+-'));
		expect(comboFromEvent(press('Control', 'c'))).toBe('');
	});
	it('are shown the way they are written in menus', () => {
		for (const text of ['Ctrl+Shift+K', 'Ctrl++', 'Ctrl+-', 'Ctrl+=', 'Del', '[', 'F5', 'Ctrl+Alt+V']) expect(showCombo(normalizeCombo(text))).toBe(text);
	});
	it('keep the fixed keys free', () => {
		expect(isAssignable('escape')).toBe(false);
		expect(isAssignable('ctrl+enter')).toBe(false);
		expect(isAssignable('ctrl+k')).toBe(true);
	});
});
