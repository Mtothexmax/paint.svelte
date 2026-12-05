// Layer: components/canvas. Lazy loader for the tool code (see toolCode.ts).
//
// The canvas prefetches it as soon as the renderer is up, so in practice it is
// loaded long before the first stroke. Pointer handlers are synchronous,
// though: `toolCodeOrLoad()` returns null while the chunk is still in flight
// (the press is then ignored and loading is kicked off) — this can only
// happen in the first moments after startup.

export type ToolCode = typeof import('./toolCode');

let loaded: ToolCode | null = null;
let pending: Promise<ToolCode> | null = null;

/** Loads the tool code once; later calls return the same promise. */
export function loadToolCode(): Promise<ToolCode> {
	pending ??= import('./toolCode').then(
		(m) => (loaded = m),
		(err) => {
			pending = null; // allow a retry
			throw err;
		}
	);
	return pending;
}

/** The tool code if loaded; otherwise starts loading and returns null. */
export function toolCodeOrLoad(): ToolCode | null {
	if (!loaded) void loadToolCode().catch((err) => console.error('[tools] failed to load tool code:', err));
	return loaded;
}
