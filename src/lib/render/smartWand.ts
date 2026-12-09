// Layer: render (pure CPU, no Pixi). "Smart" magic wand: the classic
// seed-colour flood fill, but the colour difference is measured perceptually —
// CIE Lab and the CIEDE2000 colour difference (ΔE00) — instead of in RGB.
//
// No smoothing, no region statistics: a pixel belongs to the selection when
// its ΔE00 to the clicked pixel is within the tolerance (and, in contiguous
// mode, it is 4-connected to the click). Because ΔE00 is close to how
// different two colours LOOK, the same tolerance behaves alike for dark and
// light, saturated and grey colours, where RGB distance over-reacts to some
// hues and under-reacts to others (dark shades, blues, near-greys).
//
// Alpha: the colour difference counts only as much as both pixels are
// visible, and an alpha difference adds on top (fully transparent pixels are
// all the same "colour").

const SRGB_TO_LINEAR = (() => {
	const t = new Float32Array(256);
	for (let i = 0; i < 256; i++) {
		const c = i / 255;
		t[i] = c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
	}
	return t;
})();

// Lab's cube-root curve as a lookup table (linear interpolation; error far
// below ΔE 0.01) — Math.cbrt three times per pixel is a large part of the cost.
const LAB_F_SIZE = 8192;
const LAB_F_MAX = 1.1;
const LAB_F = (() => {
	const t = new Float64Array(LAB_F_SIZE + 2);
	for (let i = 0; i <= LAB_F_SIZE + 1; i++) {
		const v = (i / LAB_F_SIZE) * LAB_F_MAX;
		t[i] = v > 0.008856 ? Math.cbrt(v) : 7.787 * v + 16 / 116;
	}
	return t;
})();

function labF(t: number): number {
	const p = (t <= 0 ? 0 : t >= LAB_F_MAX ? LAB_F_MAX : t) * (LAB_F_SIZE / LAB_F_MAX);
	const i = p | 0;
	return LAB_F[i] + (LAB_F[i + 1] - LAB_F[i]) * (p - i);
}

/** sRGB bytes → CIE Lab (D65), written to out[0..2]. */
export function toLab(r8: number, g8: number, b8: number, out: Float64Array): void {
	linearToLab(SRGB_TO_LINEAR[r8], SRGB_TO_LINEAR[g8], SRGB_TO_LINEAR[b8], out);
}

/** sRGB byte → linear-light value 0..1. */
export const srgbToLinear: Float32Array = SRGB_TO_LINEAR;

/** Linear-light RGB (0..1) → CIE Lab (D65), written to out[0..2]. */
export function linearToLab(r: number, g: number, b: number, out: Float64Array): void {
	const fx = labF((0.4124564 * r + 0.3575761 * g + 0.1804375 * b) / 0.95047);
	const fy = labF(0.2126729 * r + 0.7151522 * g + 0.072175 * b);
	const fz = labF((0.0193339 * r + 0.119192 * g + 0.9503041 * b) / 1.08883);
	out[0] = 116 * fy - 16;
	out[1] = 500 * (fx - fy);
	out[2] = 200 * (fy - fz);
}

const DEG = Math.PI / 180;
const POW25_7 = Math.pow(25, 7);
const COS30 = Math.cos(30 * DEG);
const SIN30 = Math.sin(30 * DEG);
const COS6 = Math.cos(6 * DEG);
const SIN6 = Math.sin(6 * DEG);
const COS63 = Math.cos(63 * DEG);
const SIN63 = Math.sin(63 * DEG);
/** Largest S_L (at L = 0 or 100): ΔE00 ≥ |ΔL| / SL_MAX, a cheap reject. */
const SL_MAX = 1 + (0.015 * 2500) / Math.sqrt(20 + 2500);

/** CIEDE2000 colour difference (Sharma, Wu & Dalal 2005), kL = kC = kH = 1. */
export function deltaE00(L1: number, a1: number, b1: number, L2: number, a2: number, b2: number): number {
	const C1 = Math.hypot(a1, b1);
	const C2 = Math.hypot(a2, b2);
	const Cm = (C1 + C2) / 2;
	const Cm2 = Cm * Cm;
	const Cm7 = Cm2 * Cm2 * Cm2 * Cm;
	const G = 0.5 * (1 - Math.sqrt(Cm7 / (Cm7 + POW25_7)));
	const a1p = (1 + G) * a1;
	const a2p = (1 + G) * a2;
	const C1p = Math.hypot(a1p, b1);
	const C2p = Math.hypot(a2p, b2);
	let h1p = b1 === 0 && a1p === 0 ? 0 : Math.atan2(b1, a1p);
	if (h1p < 0) h1p += 2 * Math.PI;
	let h2p = b2 === 0 && a2p === 0 ? 0 : Math.atan2(b2, a2p);
	if (h2p < 0) h2p += 2 * Math.PI;

	const dLp = L2 - L1;
	const dCp = C2p - C1p;
	let dhp = 0;
	if (C1p * C2p !== 0) {
		dhp = h2p - h1p;
		if (dhp > Math.PI) dhp -= 2 * Math.PI;
		else if (dhp < -Math.PI) dhp += 2 * Math.PI;
	}
	const dHp = 2 * Math.sqrt(C1p * C2p) * Math.sin(dhp / 2);

	const Lmp = (L1 + L2) / 2;
	const Cmp = (C1p + C2p) / 2;
	let hmp = h1p + h2p;
	if (C1p * C2p !== 0) {
		if (Math.abs(h1p - h2p) > Math.PI) hmp += hmp < 2 * Math.PI ? 2 * Math.PI : -2 * Math.PI;
		hmp /= 2;
	}
	// T from cos/sin of h̄' alone (multiple-angle identities instead of four
	// more cosines).
	const c1 = Math.cos(hmp);
	const s1 = Math.sin(hmp);
	const c2 = 2 * c1 * c1 - 1;
	const s2 = 2 * s1 * c1;
	const c3 = c1 * (4 * c1 * c1 - 3);
	const s3 = s1 * (3 - 4 * s1 * s1);
	const c4 = 2 * c2 * c2 - 1;
	const s4 = 2 * s2 * c2;
	const T =
		1 -
		0.17 * (c1 * COS30 + s1 * SIN30) +
		0.24 * c2 +
		0.32 * (c3 * COS6 - s3 * SIN6) -
		0.2 * (c4 * COS63 + s4 * SIN63);
	const dTheta = 30 * DEG * Math.exp(-(((hmp / DEG - 275) / 25) ** 2));
	const Cmp2 = Cmp * Cmp;
	const Cmp7 = Cmp2 * Cmp2 * Cmp2 * Cmp;
	const RC = 2 * Math.sqrt(Cmp7 / (Cmp7 + POW25_7));
	const Lm50 = (Lmp - 50) ** 2;
	const SL = 1 + (0.015 * Lm50) / Math.sqrt(20 + Lm50);
	const SC = 1 + 0.045 * Cmp;
	const SH = 1 + 0.015 * Cmp * T;
	const RT = -Math.sin(2 * dTheta) * RC;
	const l = dLp / SL;
	const c = dCp / SC;
	const h = dHp / SH;
	return Math.sqrt(l * l + c * c + h * h + RT * c * h);
}

/** Tolerance 0–100 % → the ΔE00 a pixel may differ by. Quadratic, so the low
 * end (where ΔE ≈ 1–2 is "just noticeable") has fine control:
 * 10 % → 1, 25 % → 6.3, 50 % → 25, 100 % → 100. */
export function toleranceToDeltaE(tolerance: number): number {
	const t = Math.max(0, Math.min(100, tolerance)) / 100;
	return 100 * t * t;
}

/**
 * The wand mask (255 = selected, 0 = not) for a click at (sx, sy): pixels whose ΔE00 to
 * the clicked pixel is within the tolerance — connected to the click
 * ('contiguous') or anywhere ('global').
 */
export function smartWandMask(
	straight: Uint8ClampedArray,
	width: number,
	height: number,
	sx: number,
	sy: number,
	tolerance: number,
	mode: 'contiguous' | 'global'
): Uint8Array {
	const n = width * height;
	const mask = new Uint8Array(n);
	sx = Math.floor(sx);
	sy = Math.floor(sy);
	if (sx < 0 || sy < 0 || sx >= width || sy >= height) return mask;

	const limit = toleranceToDeltaE(tolerance);
	const words = new Uint32Array(straight.buffer, straight.byteOffset, n);
	const seed = sy * width + sx;
	const so = seed * 4;
	const refA = straight[so + 3] / 255;
	const ref = new Float64Array(3);
	toLab(straight[so], straight[so + 1], straight[so + 2], ref);
	const lab = new Float64Array(3);

	// Direct-mapped cache colour → ΔE: flat areas and few-colour images repeat
	// the same RGBA value over and over.
	const CACHE = 1 << 18;
	const cacheKey = new Uint32Array(CACHE);
	const cacheVal = new Float32Array(CACHE).fill(-1);

	const within = (i: number): boolean => {
		const key = words[i];
		const slot = (Math.imul(key, 0x9e3779b1) >>> 16) & (CACHE - 1);
		let d: number;
		if (cacheVal[slot] >= 0 && cacheKey[slot] === key) {
			d = cacheVal[slot];
		} else {
			const o = i * 4;
			const a = straight[o + 3] / 255;
			const da = (a - refA) * 100;
			const vis = Math.min(a, refA);
			let dc = 0;
			if (Math.abs(da) > limit) {
				d = Math.abs(da);
			} else {
				if (vis > 0) {
					toLab(straight[o], straight[o + 1], straight[o + 2], lab);
					// ΔE00 ≥ |ΔL|/SL ≥ |ΔL|/SL_MAX (the RT cross term never makes the
					// chroma/hue part negative): skip the full formula when the
					// lightness alone is already too far off.
					const lower = (Math.abs(lab[0] - ref[0]) / SL_MAX) * vis;
					dc = lower > limit ? lower : deltaE00(ref[0], ref[1], ref[2], lab[0], lab[1], lab[2]) * vis;
				}
				d = Math.sqrt(dc * dc + da * da);
			}
			cacheKey[slot] = key;
			cacheVal[slot] = d;
		}
		return d <= limit;
	};

	if (limit >= 100) {
		// 100 %: everything (contiguous or not, the whole layer is connected).
		mask.fill(255);
		return mask;
	}

	if (mode === 'global') {
		for (let i = 0; i < n; i++) if (within(i)) mask[i] = 255;
		return mask;
	}

	// Contiguous: 4-connected flood fill. 2 = visited, rejected.
	const stack = new Int32Array(n);
	let top = 0;
	stack[top++] = seed;
	mask[seed] = 255;
	while (top > 0) {
		const i = stack[--top];
		const x = i % width;
		if (x > 0) visit(i - 1);
		if (x < width - 1) visit(i + 1);
		if (i >= width) visit(i - width);
		if (i < n - width) visit(i + width);
	}
	function visit(j: number): void {
		if (mask[j]) return;
		if (within(j)) {
			mask[j] = 255;
			stack[top++] = j;
		} else mask[j] = 2;
	}
	for (let i = 0; i < n; i++) if (mask[i] === 2) mask[i] = 0;
	return mask;
}
