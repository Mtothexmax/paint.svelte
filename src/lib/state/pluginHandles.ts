// Layer: state. Points a script plugin shows on the picture while its window
// is open (set by plugins/session.ts, drawn by canvas/PluginHandles.svelte).

import { writable } from 'svelte/store';

export interface PluginHandles {
	/** Image coordinates. */
	points: { x: number; y: number }[];
	/** Lines between two points (indices). */
	lines: [number, number][];
	move: (index: number, x: number, y: number, done: boolean) => void;
}
export const pluginHandles = writable<PluginHandles | null>(null);
