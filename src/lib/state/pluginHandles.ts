// Layer: state. Points a script plugin shows on the picture while its window
// is open (set by plugins/session.ts, drawn by canvas/PluginHandles.svelte).

import { writable } from 'svelte/store';

export interface PluginHandles {
	/** Image coordinates. */
	points: { x: number; y: number }[];
	/** Lines between two points (indices). */
	lines: [number, number][];
	/** Tells the script; resolves once it has answered with its new points. */
	move: (index: number, x: number, y: number, done: boolean) => Promise<void>;
}
export const pluginHandles = writable<PluginHandles | null>(null);
