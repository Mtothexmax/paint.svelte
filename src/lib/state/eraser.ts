// Layer: state (Svelte adapter). Eraser variant: the normal eraser removes
// everything under the brush; the smart eraser (a background eraser) removes
// only what matches the colour under the brush centre and decides the edge
// pixels with a Random Walker, so edges come out soft and clean. Size,
// opacity, hardness and spacing are the brush settings; the smart eraser adds
// a tolerance. Persisted in localStorage.

import { writable, get } from 'svelte/store';

export type EraserMode = 'normal' | 'smart';

export const eraserMode = writable<EraserMode>('normal');
export const eraserTolerance = writable(35); // percent 0..100

const KEY = 'paint.svelte.eraserSettings.v1';

if (typeof window !== 'undefined') {
	try {
		const raw = localStorage.getItem(KEY);
		if (raw) {
			const p = JSON.parse(raw) as { mode?: unknown; tolerance?: unknown };
			if (p.mode === 'normal' || p.mode === 'smart') eraserMode.set(p.mode);
			if (typeof p.tolerance === 'number' && Number.isFinite(p.tolerance)) {
				eraserTolerance.set(Math.max(0, Math.min(100, Math.round(p.tolerance))));
			}
		}
	} catch {
		/* storage unavailable — ignore */
	}
	const write = () => {
		try {
			localStorage.setItem(KEY, JSON.stringify({ mode: get(eraserMode), tolerance: get(eraserTolerance) }));
		} catch {
			/* ignore */
		}
	};
	eraserMode.subscribe(write);
	eraserTolerance.subscribe(write);
}
