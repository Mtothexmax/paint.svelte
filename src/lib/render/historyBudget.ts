const MB = 1024 * 1024;

/** Graphics memory (bytes) the undo histories may use on this device. */
export function historyBudget(deviceMemoryGb: number | undefined, touchDevice: boolean): number {
	// Browsers report 0.25 … 8 (GB); some do not tell at all.
	const gb = deviceMemoryGb ?? (touchDevice ? 4 : 6);
	const budget = gb * 192 * MB * (touchDevice ? 0.5 : 1);
	return Math.max(128 * MB, Math.min(1536 * MB, budget));
}
