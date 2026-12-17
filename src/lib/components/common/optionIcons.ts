// Layer: components/common. Icons of the IconSplitButton options: the inside of
// a 24 × 24 <svg> drawn in the text colour (2 px lines, no fill). Drawn, not
// Unicode signs: each phone's font shows those in another size, some tiny.

const FILLED = 'fill="currentColor" stroke="none"';
const square = (x: number, y: number) => `<path ${FILLED} d="M${x} ${y}h4v4h-4z"/>`;
const dot = (x: number) => `<circle ${FILLED} cx="${x}" cy="12" r="1.7"/>`;
const HEAD_LEFT = 'M3 12l8-5.5v11z';
const HEAD_RIGHT = 'M21 12l-8-5.5v11z';

export const OPTION_ICONS = {
	/** Stairs: hard pixel edges. */
	pixel: `<path ${FILLED} d="M4 20v-4h4v-4h4V8h4V4h4v16z"/>`,
	smooth: `<circle cx="12" cy="12" r="8.5"/><path ${FILLED} d="M12 3.5a8.5 8.5 0 0 0 0 17z"/>`,

	freeRatio: '<path d="M4 9V5h4M16 5h4v4M20 15v4h-4M8 19H4v-4"/>',
	fixedRatio: '<rect x="3" y="5" width="18" height="14" rx="1.5"/><path d="M7 12V9h3M17 12v3h-3"/>',
	fixedSize: `<rect x="3" y="5" width="18" height="14" rx="1.5"/><path ${FILLED} d="M7 9h10v6H7z"/>`,

	solid: '<path d="M3 12h18"/>',
	dashed: '<path d="M3 12h4.5M9.75 12h4.5M16.5 12H21"/>',
	dotted: dot(4.5) + dot(9.5) + dot(14.5) + dot(19.5),

	startPlain: `<path d="M11 12h10"/><path ${FILLED} opacity="0.3" d="${HEAD_LEFT}"/>`,
	startArrow: `<path d="M11 12h10"/><path ${FILLED} d="${HEAD_LEFT}"/>`,
	endPlain: `<path d="M3 12h10"/><path ${FILLED} opacity="0.3" d="${HEAD_RIGHT}"/>`,
	endArrow: `<path d="M3 12h10"/><path ${FILLED} d="${HEAD_RIGHT}"/>`,

	noAlpha: `<rect ${FILLED} x="4" y="4" width="16" height="16" rx="2"/>`,
	alpha: `<rect x="3" y="3" width="18" height="18" rx="2"/>${square(4, 4)}${square(12, 4)}${square(8, 8)}${square(16, 8)}${square(4, 12)}${square(12, 12)}${square(8, 16)}${square(16, 16)}`
};
