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
	alpha: `<rect x="3" y="3" width="18" height="18" rx="2"/>${square(4, 4)}${square(12, 4)}${square(8, 8)}${square(16, 8)}${square(4, 12)}${square(12, 12)}${square(8, 16)}${square(16, 16)}`,

	/** Brush tips (Brush tool). */
	brushRound: `<circle ${FILLED} cx="12" cy="12" r="7"/>`,
	brushPencil: '<path d="M4 20l1.5-5.5L15.5 4.5l4 4-10 10z"/><path d="M13.5 6.5l4 4"/>',
	brushInk: '<path d="M12 3l5.5 8L12 21l-5.5-10z"/><path d="M12 11v5"/>',
	brushCalligraphy: `<path ${FILLED} d="M4 18.5c4-.5 5-11 10-13l2.5 2.5c-5 2-6 12.5-10.5 13z"/>`,
	brushAirbrush: `<circle cx="12" cy="12" r="8" opacity="0.35"/><circle cx="12" cy="12" r="4.5" opacity="0.65"/><circle ${FILLED} cx="12" cy="12" r="2"/>`,
	brushCharcoal: `<path ${FILLED} d="M3 16l3-3 2 1.5 3-3.5 2 1 3-3.5 2 1.5 3-3 .5 4-3 2.5-2-1-3 3-2-1-3 3-2.5-1.5L3.5 19z"/>`,
	brushSpray: [[6, 8], [11, 5], [16, 7], [9, 12], [14, 11], [18, 13], [7, 16], [12, 17], [16, 18], [12, 9]].map(([x, y]) => `<circle ${FILLED} cx="${x}" cy="${y}" r="1.2"/>`).join(''),
	brushBristle: '<path d="M3 7c6-2 12 2 18 0M3 12c6-2 12 2 18 0M3 17c6-2 12 2 18 0"/>',
	brushExposure: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1"/>',
	brushWarp: '<path d="M13 12a1 1 0 1 1-2 0 3 3 0 1 1 6 0 5 5 0 1 1-10 0 7 7 0 1 1 14 0"/>'
};
