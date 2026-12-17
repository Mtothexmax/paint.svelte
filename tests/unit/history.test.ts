import { describe, expect, it } from 'vitest';
import { HistoryStack, type HistoryEntry } from '../../src/lib/core/history/HistoryStack';
import { historyBudget } from '../../src/lib/render/historyBudget';

/** A step that writes its moves into `log`. */
function step(label: string, log: string[]): HistoryEntry {
	return {
		label,
		undo: () => log.push(`undo ${label}`),
		redo: () => log.push(`redo ${label}`),
		dispose: (applied) => log.push(`dispose ${label} ${applied ? 'done' : 'undone'}`)
	};
}

describe('HistoryStack', () => {
	it('walks back and forth', () => {
		const log: string[] = [];
		const h = new HistoryStack();
		h.push(step('a', log));
		h.push(step('b', log));
		expect(h.undo()).toBe(true);
		expect(h.undo()).toBe(true);
		expect(h.undo()).toBe(false);
		expect(h.redo()).toBe(true);
		expect(log).toEqual(['undo b', 'undo a', 'redo a']);
		expect([h.cursor, h.canUndo, h.canRedo]).toEqual([0, true, true]);
	});

	it('drops undone steps, newest first, when something new happens', () => {
		const log: string[] = [];
		const h = new HistoryStack();
		for (const l of ['a', 'b', 'c']) h.push(step(l, log));
		h.undo();
		h.undo();
		log.length = 0;
		h.push(step('d', log));
		expect(log).toEqual(['dispose c undone', 'dispose b undone']);
		expect(h.labels()).toEqual(['a', 'd']);
	});

	it('drops the oldest step, as done, over the limit', () => {
		const log: string[] = [];
		const h = new HistoryStack({ maxEntries: 2 });
		for (const l of ['a', 'b', 'c']) h.push(step(l, log));
		expect(log).toEqual(['dispose a done']);
		expect([h.labels(), h.cursor]).toEqual([['b', 'c'], 1]);
	});

	it('keeps the last steps when memory is needed', () => {
		const h = new HistoryStack();
		for (const l of ['a', 'b', 'c', 'd']) h.push(step(l, []));
		expect(h.dropOldest(3)).toBe(true);
		expect(h.dropOldest(3)).toBe(false);
		expect(h.labels()).toEqual(['b', 'c', 'd']);
		h.undo();
		expect(h.dropOldest(3)).toBe(false); // the undone step does not count
	});

	it('knows the saved state', () => {
		const h = new HistoryStack();
		h.push(step('a', []));
		h.markSaved();
		h.push(step('b', []));
		expect(h.isAtSaved).toBe(false);
		h.undo();
		expect(h.isAtSaved).toBe(true);
	});

	it('does not take a later state for the saved one once that was dropped', () => {
		const h = new HistoryStack({ maxEntries: 2 }); // saved = nothing done yet
		for (const l of ['a', 'b', 'c']) h.push(step(l, []));
		h.undo();
		h.undo();
		expect(h.isAtSaved).toBe(false);
		// Saved right after the step that gets dropped: that is the new start.
		const k = new HistoryStack({ maxEntries: 2 });
		k.push(step('a', []));
		k.markSaved();
		k.push(step('b', []));
		k.push(step('c', []));
		k.undo();
		k.undo();
		expect(k.isAtSaved).toBe(true);
	});

	it('clears undone steps first and tells done from undone', () => {
		const log: string[] = [];
		const h = new HistoryStack();
		for (const l of ['a', 'b', 'c', 'd']) h.push(step(l, log));
		h.undo();
		h.undo();
		log.length = 0;
		h.clear();
		expect(log).toEqual(['dispose d undone', 'dispose c undone', 'dispose a done', 'dispose b done']);
		expect(h.isAtSaved).toBe(false);
	});
});

describe('historyBudget', () => {
	const MB = 1024 * 1024;
	it('grows with the memory and is smaller on touch devices', () => {
		expect(historyBudget(8, false)).toBe(1536 * MB);
		expect(historyBudget(8, true)).toBe(768 * MB);
		expect(historyBudget(0.5, true)).toBe(128 * MB);
		expect(historyBudget(undefined, false)).toBeGreaterThan(historyBudget(undefined, true));
	});
});
