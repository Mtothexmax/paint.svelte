// Layer: core (framework-free). Per-document undo/redo history.
// Entries carry plain undo/redo/dispose closures — the paint/effect layers
// create them (so core stays pixi-free). UI only observes this.

export interface HistoryEntry {
	label: string;
	/** amount of GPU/RAM bytes retained while this entry is in the stack (0 = metadata). */
	memoryBytes?: number;
	undo: () => void;
	redo: () => void;
	/** releases snapshots when trimmed / dropped. */
	dispose: () => void;
	/** Optional marker so a feature can find its own entries again (e.g.
	 * the steps of a floating Move Selected Pixels session). */
	tag?: unknown;
}

export const HistoryEvents = {
	change: 'change'
} as const;

export class HistoryStack {
	private entries: HistoryEntry[] = [];
	private index = -1;
	private maxEntries: number;
	private listeners = new Set<() => void>();
	/** The entry under the cursor when the document was last saved
	 * (`null` = saved / opened with nothing done yet). */
	private savedEntry: HistoryEntry | null = null;

	constructor(opts: { maxEntries?: number } = {}) {
		this.maxEntries = opts.maxEntries ?? 100;
	}

	get length(): number {
		return this.entries.length;
	}
	get cursor(): number {
		return this.index;
	}
	get canUndo(): boolean {
		return this.index >= 0;
	}
	get canRedo(): boolean {
		return this.index < this.entries.length - 1;
	}

	/** Remembers the current state as the saved one (see `isAtSaved`). */
	markSaved(): void {
		this.savedEntry = this.index >= 0 ? this.entries[this.index] : null;
	}

	/** True while undo/redo sits exactly at the last saved state. */
	get isAtSaved(): boolean {
		return (this.index >= 0 ? this.entries[this.index] : null) === this.savedEntry;
	}

	labels(): string[] {
		return this.entries.map((e) => e.label);
	}

	private emit() {
		for (const fn of this.listeners) fn();
	}

	subscribe(fn: () => void): () => void {
		this.listeners.add(fn);
		return () => this.listeners.delete(fn);
	}

	/** Adds a new entry; clears any redo branch above the cursor. */
	push(entry: HistoryEntry): void {
		// drop redo tail
		while (this.entries.length > this.index + 1) {
			const dropped = this.entries.pop()!;
			dropped.dispose();
		}
		this.entries.push(entry);
		this.index = this.entries.length - 1;
		// trim oldest if over the entry cap
		while (this.entries.length > this.maxEntries) {
			const oldest = this.entries.shift()!;
			oldest.dispose();
			this.index--;
		}
		this.emit();
	}

	undo(): boolean {
		if (!this.canUndo) return false;
		const entry = this.entries[this.index];
		entry.undo();
		this.index--;
		this.emit();
		return true;
	}

	redo(): boolean {
		if (!this.canRedo) return false;
		this.index++;
		this.entries[this.index].redo();
		this.emit();
		return true;
	}

	/** Entry `i` (0 = oldest), if any. */
	entryAt(i: number): HistoryEntry | null {
		return this.entries[i] ?? null;
	}

	/** The entry Undo would revert next, if any. */
	peekUndo(): HistoryEntry | null {
		return this.index >= 0 ? this.entries[this.index] : null;
	}

	/** The entry Redo would re-apply next, if any. */
	peekRedo(): HistoryEntry | null {
		return this.index + 1 < this.entries.length ? this.entries[this.index + 1] : null;
	}

	/** Removes (and disposes) every entry matching `pred`, keeping the cursor
	 * on the same remaining step. */
	removeWhere(pred: (e: HistoryEntry) => boolean): void {
		const kept: HistoryEntry[] = [];
		let index = -1;
		this.entries.forEach((e, i) => {
			if (pred(e)) {
				e.dispose();
				return;
			}
			kept.push(e);
			if (i <= this.index) index = kept.length - 1;
		});
		if (kept.length === this.entries.length) return;
		this.entries = kept;
		this.index = index;
		this.emit();
	}

	clear(): void {
		for (const e of this.entries) e.dispose();
		this.entries = [];
		this.index = -1;
		this.emit();
	}
}
