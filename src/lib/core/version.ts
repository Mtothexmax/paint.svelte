// Layer: core (framework-free). Comparing version numbers.

/** [0, 3, 9] of "v0.3.9"; null for anything else (pre-releases included). */
export function parseVersion(text: string): number[] | null {
	const m = /^v?(\d+)\.(\d+)\.(\d+)$/.exec(text.trim());
	return m ? [+m[1], +m[2], +m[3]] : null;
}

export function isNewer(candidate: string, current: string): boolean {
	const a = parseVersion(candidate);
	const b = parseVersion(current);
	if (!a || !b) return false;
	const i = a.findIndex((n, at) => n !== b[at]);
	return i >= 0 && a[i] > b[i];
}
