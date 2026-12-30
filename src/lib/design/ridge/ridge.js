/**
 * The last twelve months as a mountain range at dusk: one summit per month,
 * its height exactly proportional to the commits, from zero. Full months are
 * painted in cut-paper patches; the month still running is a low-poly mesh.
 *
 * Run at build time by scripts/build-ornaments.mjs, which writes one SVG per
 * layout into static/ornaments. The files hold no text: values, months and
 * gridlines are page text placed by YearRidge.svelte from the same layout.js.
 */
import { RIDGE_ART, hasMesh, monthX, pitchOf, ridgeData } from './layout.js';
import {
	clamp,
	delaunay,
	hash,
	inside,
	lattice,
	lerp,
	noise,
	num,
	shape,
	smooth,
	toD
} from './paint.js';

/** @typedef {import('./paint.js').Pt} Pt */
/** @typedef {import('./layout.js').RidgeLayout} RidgeLayout */
/** @typedef {import('./layout.js').RidgeMonth} RidgeMonth */

/** Dusk palette: page tokens cannot reach into a separate image file. */
const INK = {
	/** Glow around the low sun: offset, colour, opacity. */
	glow: /** @type {[number, string, number][]} */ ([
		[0, '#e07a54', 0.72],
		[0.22, '#c96646', 0.61],
		[0.46, '#95493a', 0.4],
		[0.72, '#55302a', 0.21],
		[1, '#1d1d1b', 0]
	]),
	cloud: '#a9553d',
	/** Base coats, top and bottom, of the lit and the shaded face. */
	litFace: ['#14283c', '#224462'],
	shadeFace: ['#0f2133', '#173049'],
	foot: '#1a3853',
	/** Patches in paint order. */
	patches: {
		deep: '#0d1b2a',
		slate: '#2c4459',
		lit2: '#7d4236',
		lit: '#bb5238',
		ice: '#58708a',
		snow: '#e3b48f'
	},
	rim: '#f0b18a',
	facets: ['#0e2133', '#132c44', '#1a3a57', '#33495f', '#46596c'],
	line: '#f6d3a8',
	minor: '#94a0aa',
	node: '#fff0d2',
	shard: '#263c50'
};

/**
 * Per-layout drawing settings, in art units measured from the baseline (y up)
 * for the sky and in px for strokes. `grain` is the patch size.
 */
const STYLE = {
	wide: {
		grain: 0.5,
		stroke: 1.6,
		node: 2,
		facet: 0.62,
		rowHeight: 55,
		shard: 0.62,
		sun: { x: 1060, y: 10, rx: 640, ry: 430 },
		/** Left end of the cloud fade, as a fraction of the width. */
		fade: 0.4,
		/** Clouds: centre x, height, half length, half thickness. */
		clouds: [
			[790, 292, 130, 22],
			[870, 334, 95, 16],
			[1140, 214, 90, 15],
			[640, 220, 70, 9],
			[800, 220, 70, 9],
			[1160, 352, 70, 11]
		]
	},
	phone: {
		grain: 0.36,
		stroke: 1.1,
		node: 1.3,
		facet: 0.75,
		rowHeight: 52,
		shard: 0.28,
		sun: { x: 300, y: 0, rx: 240, ry: 250 },
		fade: 0.2,
		clouds: [
			[205, 194, 60, 11],
			[160, 158, 45, 7]
		]
	}
};

/** Flank reach, in pitches: painted months, and the mesh to either side. */
const REACH = { painted: 1.25, meshLeft: 1.2, meshRight: 1.05 };
/** A flank stays below this share of the neighbour's value at its tick. */
const CLEARANCE = 0.93;
/** Below this height (art units) a month has no room for patches. */
const FLAT = 9;
/**
 * Longest drawing, in characters (gzip leaves about 36%). The more tall months
 * a year has, the more patches it needs, so patches grow until the file fits
 * (by COARSER at least, so that it always ends). Measured before gzip, whose
 * output may differ between machines.
 */
const MAX_LENGTH = 120_000;
const COARSER = 1.05;
/** The two edge angles of the patches on rock, and of the clouds. */
const ROCK = { along: [15, 8.4], across: [2.6, 5.6] };
const CLOUD = { along: [18.75, -4.75], across: [7.5, -5.75], cos: 0.9553, sin: -0.2955 };

/**
 * @typedef {object} Peak
 * @property {number} i
 * @property {number} seed calendar month, so a mountain keeps its look as the window moves
 * @property {boolean} running
 * @property {number} x
 * @property {number} y summit
 * @property {number} h summit height above zero
 * @property {number} l reach of the left flank
 * @property {number} r reach of the right flank
 */

/**
 * Summits and flank reaches. A flank is concave, so any stretch of it lies
 * under the straight line from summit to foot; keeping that line below the
 * neighbour's value at the neighbour's tick means no slope, however it is
 * broken up later, reads as a higher value there.
 * @param {RidgeMonth[]} months
 * @param {RidgeLayout} layout
 * @returns {{ peaks: Peak[], base: number }}
 */
export function ridgePeaks(months, layout) {
	const { width, plot, head } = RIDGE_ART[layout];
	const base = plot + head;
	const pitch = pitchOf(layout);
	const scale = plot / Math.max(1, ...months.map((m) => m.value));
	/** @param {number} i @param {-1 | 1} dir */
	const reach = (i, dir) => {
		const { value, running } = months[i];
		const x = monthX(i) * width;
		// A month's first days are a small tent, not a line along the ground.
		const wanted = running
			? Math.min(
					pitch * (dir < 0 ? REACH.meshLeft : REACH.meshRight),
					pitch * 0.2 + value * scale * 2.5
				)
			: pitch * REACH.painted;
		const neighbour = months[i + dir];
		if (!neighbour) return Math.min(wanted, dir < 0 ? x : width - x);
		const share = value > 0 ? (neighbour.value * CLEARANCE) / value : 1;
		return share >= 1 ? wanted : Math.min(wanted, pitch / (1 - share));
	};
	const peaks = months.map((month, i) => ({
		i,
		seed: Number(month.month.slice(5)) - 1,
		running: month.running,
		x: monthX(i) * width,
		y: base - month.value * scale,
		h: month.value * scale,
		l: reach(i, -1),
		r: reach(i, 1)
	}));
	return { peaks, base };
}

/** Height of a mountain's flank at x. @param {Peak} p @param {number} x */
export function flankHeight(p, x) {
	const t = 1 - Math.abs(x - p.x) / (x < p.x ? p.l : p.r);
	return t <= 0 ? 0 : p.h * t * Math.sqrt(t);
}

/**
 * Half width of a mountain at height `h`: the inverse of flankHeight, found by
 * bisection to stay on exact arithmetic.
 * @param {Peak} p
 * @param {-1 | 1} dir
 * @param {number} h
 */
function halfWidth(p, dir, h) {
	const reach = dir < 0 ? p.l : p.r;
	let lo = 0;
	let hi = reach;
	for (let step = 0; step < 24; step++) {
		const mid = (lo + hi) / 2;
		if (flankHeight(p, p.x + dir * mid) > h) lo = mid;
		else hi = mid;
	}
	return lo;
}

/**
 * Broken skyline from the summit down one side. It only ever cuts into the
 * true flank, and leaves the summit itself alone.
 * @param {Peak} p
 * @param {-1 | 1} dir
 * @param {number} base
 * @returns {Pt[]}
 */
export function skyline(p, dir, base) {
	const seed = (dir < 0 ? 41 : 141) + p.seed;
	const end = p.x + dir * (dir < 0 ? p.l : p.r);
	/** @type {Pt[]} */
	const out = [[p.x, p.y]];
	let x = p.x;
	for (let k = 0; ; k++) {
		x += dir * lerp(3, 9, hash(k, 3, seed)) * Math.min(1.5, 0.6 + p.h / 160);
		if ((end - x) * dir <= 0) break;
		const cut =
			Math.min(7, p.h * 0.07) *
			smooth(0, 14, Math.abs(x - p.x)) *
			smooth(0, 14, Math.abs(end - x)) *
			(noise(x / 11, 0, seed) + hash(k, 7, seed) * 0.5);
		out.push([x, Math.min(base, base - flankHeight(p, x) + cut)]);
	}
	out.push([end, base]);
	return out;
}

/**
 * A full month: a lit face and a shaded face, each a base coat with
 * cut-paper patches clipped to it.
 * @param {Peak} p
 * @param {Peak[]} front mountains drawn later, which hide parts of this one
 * @param {number} base
 * @param {number} grain patch size
 */
function painted(p, front, base, grain) {
	const left = skyline(p, -1, base);
	const right = skyline(p, 1, base);
	/** The edge between the faces, wandering down from the summit. @type {Pt[]} */
	const rib = [];
	for (let q = 6; q >= 1; q--) {
		const drift = (hash(q, p.seed, 5) - 0.5 + 0.12 * q) * Math.min(p.h, 90) * 0.17;
		// Near a steep summit the drift would leave the mountain.
		const h = p.h * (1 - q / 6);
		const x = clamp(drift, -0.45 * halfWidth(p, -1, h), 0.45 * halfWidth(p, 1, h));
		rib.push([p.x + x, base - h]);
	}
	const litFace = toD([...left, ...rib]);
	const shadeFace = toD([...right, ...rib]);
	if (p.h < FLAT) {
		return {
			defs: '',
			body: shape(litFace, INK.patches.lit2) + shape(shadeFace, INK.foot)
		};
	}

	// Patches outside the silhouette or behind a nearer mountain are never
	// seen; leaving them out keeps the file small.
	const slack = 20 * grain;
	/** @param {Peak} m @param {number} x */
	const tallestNear = (m, x) =>
		Math.max(flankHeight(m, x - slack), flankHeight(m, x), flankHeight(m, x + slack));
	/** @param {Peak} m @param {number} x */
	const lowestNear = (m, x) =>
		Math.min(flankHeight(m, x - slack), flankHeight(m, x + slack)) - 10.5;
	/** @param {number} x @param {number} y */
	const visible = (x, y) =>
		(base - y < tallestNear(p, x) + slack || y < p.y + slack) &&
		!front.some((m) => base - y < lowestNear(m, x) - slack);

	/** @param {-1 | 1} face */
	const tone = (face) => (/** @type {number} */ x, /** @type {number} */ y) => {
		if (!visible(x, y)) return null;
		const altitude = clamp((base - y) / p.h);
		// Coordinates across and along the strata, which dip away from the summit.
		const dx = face * (p.x - x);
		const t = ((y - p.y) * 0.84 + dx * 0.54) / grain;
		const u = (dx * -0.84 + (y - p.y) * 0.54) / grain;
		const wave =
			(noise(u / 130, t / 60, 11 + p.seed) - 0.5) * 0.7 +
			(noise(u / 60, t / 14, 12 + p.seed) - 0.5) * 0.45 +
			(noise(u / 30, t / 5, 19) - 0.5) * 0.25;
		const phase = (((t / 92 + wave + 0.1) % 1) + 1) % 1;
		const snow = lerp(
			-0.2,
			0.62,
			smooth(0.35, 1, altitude * 0.55 + clamp((base - y) / 150) * 0.45)
		);
		if (phase < snow || (altitude > 0.9 && p.h > 40)) return face < 0 ? 'snow' : 'ice';
		if (face < 0) {
			if (phase > 0.52) return altitude < 0.3 ? 'lit2' : 'lit';
			return noise(u / 40, t / 8, 25) > 0.6 ? 'slate' : null;
		}
		if (phase > 0.78) return 'slate';
		if (noise(u / 40, t / 8, 26) > 0.62) return 'deep';
		return noise(u / 30, t / 7, 27) > 0.8 ? 'lit2' : null;
	};
	/** @param {-1 | 1} face */
	const patches = (face) => {
		const tones = lattice({
			a: [face * ROCK.along[0] * grain, ROCK.along[1] * grain],
			b: [face * ROCK.across[0] * grain, ROCK.across[1] * grain],
			jitter: 0.34,
			box:
				face < 0
					? [p.x - p.l - slack, p.y - slack, p.x + 24, base + slack]
					: [p.x - 24, p.y - slack, p.x + p.r + slack, base + slack],
			seed: (face < 0 ? 3 : 33) + p.seed,
			tone: tone(face)
		});
		return Object.entries(INK.patches)
			.map(([name, fill]) => shape(tones[name], fill))
			.join('');
	};
	const rim = toD(left.slice(0, Math.ceil(left.length * 0.7)), false);
	return {
		defs: `<clipPath id="l${p.i}"><path d="${litFace}"/></clipPath><clipPath id="r${p.i}"><path d="${shadeFace}"/></clipPath>`,
		body: [
			shape(shadeFace, 'url(#shade)'),
			`<g clip-path="url(#r${p.i})">${patches(1)}</g>`,
			shape(litFace, 'url(#lit)'),
			`<g clip-path="url(#l${p.i})">${patches(-1)}</g>`,
			`<path d="${rim}" fill="none" stroke="${INK.rim}" stroke-opacity=".7"/>`
		].join('')
	};
}

/**
 * Points of the mesh: the summit, both edges row by row (always on or inside
 * the true flank), and a few loose points between them.
 * @param {Peak} p
 * @param {number} base
 * @param {RidgeLayout} layout
 * @returns {{ points: Pt[], hull: Pt[] }}
 */
export function meshPoints(p, base, layout) {
	const { facet, rowHeight } = STYLE[layout];
	const pitch = pitchOf(layout);
	const rows = clamp(Math.round(p.h / rowHeight), 1, 6);
	/** @type {Pt[]} */
	const left = [];
	/** @type {Pt[]} */
	const right = [];
	/** @type {Pt[]} */
	const loose = [];
	for (let k = 0; k < rows; k++) {
		// Shorter rows near the summit, where the mountain is narrow.
		const even = (k + 1) / rows;
		const t = even * lerp(0.76, 1, even);
		const foot = k === rows - 1;
		const h = foot ? 0 : p.h * (1 - t);
		const a = p.x - halfWidth(p, -1, h);
		const b = p.x + halfWidth(p, 1, h);
		if (foot) {
			left.push([a, base]);
			right.push([b, base]);
		} else {
			const shift = (hash(k, 1, 8) - 0.5) * p.h * 0.035;
			const hl = h - shift;
			const hr = h + shift - p.h * 0.035;
			const dent = (/** @type {number} */ s) =>
				hash(k, s, 31) * 0.16 * (b - a) * (t > 0.2 ? 1 : 0.3);
			left.push([p.x - halfWidth(p, -1, hl) + dent(3), base - hl]);
			right.push([p.x + halfWidth(p, 1, hr) - dent(5), base - hr]);
		}
		const count = Math.max(Math.round((b - a) / (pitch * facet)) - 1, !foot && t > 0.25 ? 1 : 0);
		const free = foot ? 0 : 1;
		for (let q = 1; q <= count; q++) {
			loose.push([
				lerp(a, b, q / (count + 1)) +
					free * ((hash(k, q, 21) - 0.5) * pitch * 0.3 + (k % 2 ? 5 : -5) * (pitch / 94)),
				base - h + free * (hash(k, q, 22) - 0.5) * p.h * 0.1
			]);
		}
	}
	/** @type {Pt} */
	const summit = [p.x, p.y];
	const hull = [summit, ...right, ...[...left].reverse()];
	// Two nodes side by side read as a smudge, so loose points keep a distance.
	const points = [summit, ...left, ...right];
	const spacing = pitch * 0.24;
	for (const [x, y] of loose) {
		const free = points.every(
			([px, py]) => (px - x) * (px - x) + (py - y) * (py - y) > spacing * spacing
		);
		if (free && (y >= base || inside([x, y], hull))) points.push([x, y]);
	}
	return { points, hull };
}

/**
 * The running month: faceted, with drawn edges, glowing nodes and a few loose
 * shards still on their way to the summit.
 * @param {Peak} p
 * @param {number} base
 * @param {RidgeLayout} layout
 */
function mesh(p, base, layout) {
	const { stroke, node, shard } = STYLE[layout];
	const { points, hull } = meshPoints(p, base, layout);
	// Points on one line have no triangulation: nudge them off it.
	const nudged = points.map(
		([x, y], i) =>
			/** @type {Pt} */ ([x + (hash(i, 1, 3) - 0.5) * 0.01, y + (hash(i, 2, 3) - 0.5) * 0.01])
	);
	/** @type {string[]} */
	const facets = INK.facets.map(() => '');
	/** Edge "i,j" → number of facets sharing it. @type {Map<string, number>} */
	const edges = new Map();
	for (const t of delaunay(nudged)) {
		const corners = t.map((i) => points[i]);
		const cx = (corners[0][0] + corners[1][0] + corners[2][0]) / 3;
		const cy = (corners[0][1] + corners[1][1] + corners[2][1]) / 3;
		if (!inside([cx, cy], hull)) continue;
		const light = hash(Math.round(cx), Math.round(cy), 5) + (cx < p.x ? 0.16 : -0.1);
		const level = [0.3, 0.55, 0.74, 0.92].filter((limit) => light >= limit).length;
		facets[level] += toD(corners);
		for (let k = 0; k < 3; k++) {
			const key = [t[k], t[(k + 1) % 3]].sort((a, b) => a - b).join();
			edges.set(key, (edges.get(key) ?? 0) + 1);
		}
	}
	let major = '';
	let minor = '';
	[...edges].forEach(([key, shared], i) => {
		const [a, b] = key.split(',').map((k) => points[Number(k)]);
		if (a[1] > base - 1 && b[1] > base - 1) return;
		const line = `M${num(a[0])} ${num(a[1])}L${num(b[0])} ${num(b[1])}`;
		if (shared === 2 && hash(i, 1, 77) < 0.2) minor += line;
		else major += line;
	});
	const nodes = points
		.slice(1)
		.filter((pt) => pt[1] < base - 1)
		.map(
			([x, y], i) =>
				`<circle cx="${num(x)}" cy="${num(y)}" r="${num(node + hash(i, 2, 9) * 0.8)}"/>`
		)
		.join('');
	// Shards shrink with the mountain, so a month's first days stay calm.
	const s = shard * clamp(p.h / (RIDGE_ART[layout].plot * 0.6));
	const shards =
		s < shard * 0.25
			? ''
			: [
					[26, 62, 62, 34, 52, 62],
					[62, 92, 86, 62, 83, 84],
					[84, 32, 105, 8, 100, 27],
					[96, 116, 116, 103, 110, 118]
				]
					.map((q) =>
						toD(
							[0, 2, 4].map((k) => /** @type {Pt} */ ([p.x + q[k] * s, p.y + (q[k + 1] - 22) * s]))
						)
					)
					.join('');
	return [
		shape(
			shards,
			INK.shard,
			` stroke="${INK.line}" stroke-width="${stroke}" stroke-linejoin="round"`
		),
		...facets.map((d, i) =>
			shape(d, INK.facets[i], ` stroke="${INK.facets[i]}" stroke-width=".7"`)
		),
		minor &&
			`<path d="${minor}" stroke="${INK.minor}" stroke-opacity=".45" stroke-width="${num(stroke * 0.55)}"/>`,
		`<path d="${major}" stroke="${INK.line}" stroke-width="${stroke}" stroke-linecap="round"/>`,
		`<g fill="${INK.node}">${nodes}</g>`
	].join('');
}

/** Torn clouds in the light of the low sun. @param {RidgeLayout} layout @param {number} base */
function clouds(layout, base) {
	const { grain, clouds: list } = STYLE[layout];
	const { width } = RIDGE_ART[layout];
	return lattice({
		a: [CLOUD.along[0] * grain, CLOUD.along[1] * grain],
		b: [CLOUD.across[0] * grain, CLOUD.across[1] * grain],
		jitter: 0.32,
		box: [0, 0, width + 10, base],
		seed: 55,
		tone(x, y) {
			let body = 0;
			for (const [cx, height, length, thickness] of list) {
				const dx = x - cx;
				const dy = y - (base - height);
				const u = (dx * CLOUD.cos + dy * CLOUD.sin) / length;
				const v = (-dx * CLOUD.sin + dy * CLOUD.cos) / thickness;
				body = Math.max(body, 1 - Math.sqrt(u * u + v * v));
			}
			if (body <= 0) return null;
			const u = (x * CLOUD.cos + y * CLOUD.sin) / grain;
			const v = (-x * CLOUD.sin + y * CLOUD.cos) / grain;
			const torn =
				body * 1.05 +
				(noise(u / 120, v / 19, 51) - 0.5) * 1.15 +
				(noise(u / 38, v / 6, 53) - 0.5) * 0.62;
			return torn > 0.4 ? 'cloud' : null;
		}
	}).cloud;
}

/**
 * One drawing of the range as an SVG file, sky included, ending at the
 * baseline (value zero).
 * @param {RidgeMonth[]} months
 * @param {RidgeLayout} layout
 */
export function renderRidge(months, layout) {
	let { grain } = STYLE[layout];
	let svg = drawing(months, layout, grain);
	while (svg.length > MAX_LENGTH) {
		grain *= Math.max(COARSER, Math.sqrt(svg.length / MAX_LENGTH));
		svg = drawing(months, layout, grain);
	}
	return svg;
}

/**
 * @param {RidgeMonth[]} months
 * @param {RidgeLayout} layout
 * @param {number} grain patch size of the painted months
 */
function drawing(months, layout, grain) {
	const { width, plot } = RIDGE_ART[layout];
	const { peaks, base } = ridgePeaks(months, layout);
	const { sun, fade } = STYLE[layout];
	const max = Math.max(...months.map((m) => m.value));
	// Tall mountains first: a lower month is never hidden behind a higher one.
	const order = peaks
		.filter((p) => (p.running ? hasMesh(months[p.i], max) : p.h > 0))
		.sort((a, b) => b.h - a.h || a.i - b.i);
	const drawn = order.map((p, at) =>
		p.running
			? { defs: '', body: mesh(p, base, layout) }
			: painted(p, order.slice(at + 1), base, grain)
	);
	const face = (/** @type {string} */ id, /** @type {string[]} */ [top, bottom]) =>
		`<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x2="0" y1="${num(base - plot * 0.46)}" y2="${base}"><stop stop-color="${top}"/><stop offset="1" stop-color="${bottom}"/></linearGradient>`;
	const sky = `width="${width}" height="${base}"`;
	return [
		`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${base}" width="${width}" height="${base}">`,
		'<!-- Generated by scripts/build-ornaments.mjs from src/lib/design/ridge; do not edit. -->',
		'<defs>',
		`<radialGradient id="glow" gradientUnits="userSpaceOnUse" cx="0" cy="0" r="1" gradientTransform="translate(${sun.x} ${base - sun.y}) scale(${sun.rx} ${sun.ry})">`,
		...INK.glow.map(
			([offset, colour, alpha]) =>
				`<stop offset="${offset}" stop-color="${colour}" stop-opacity="${alpha}"/>`
		),
		'</radialGradient>',
		`<linearGradient id="cloud" gradientUnits="userSpaceOnUse" x2="${width}"><stop offset="${fade}" stop-color="${INK.cloud}" stop-opacity=".06"/><stop offset=".72" stop-color="${INK.cloud}" stop-opacity=".5"/><stop offset="1" stop-color="${INK.cloud}" stop-opacity=".62"/></linearGradient>`,
		face('lit', INK.litFace),
		face('shade', INK.shadeFace),
		// Paper grain, faded out toward the caption and the quiet left side.
		'<filter id="paper" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB"><feTurbulence type="fractalNoise" baseFrequency=".82" numOctaves="2" seed="7"/><feColorMatrix values="0 0 0 0 1  0 0 0 0 .92  0 0 0 0 .8  2.6 0 0 0 -1.28"/></filter>',
		`<linearGradient id="fadeX" x2="1" y2=".25"><stop offset="${fade}" stop-color="#fff" stop-opacity="0"/><stop offset=".7" stop-color="#fff"/></linearGradient>`,
		'<linearGradient id="fadeY" x2="0" y2="1"><stop/><stop offset=".45" stop-opacity="0"/></linearGradient>',
		`<mask id="grain"><rect ${sky} fill="url(#fadeX)"/><rect ${sky} fill="url(#fadeY)"/></mask>`,
		...drawn.map((d) => d.defs),
		'</defs>',
		`<rect ${sky} fill="url(#glow)"/>`,
		shape(clouds(layout, base), 'url(#cloud)'),
		...drawn.map((d) => d.body),
		`<g mask="url(#grain)"><rect ${sky} filter="url(#paper)" opacity=".13"/></g>`,
		'</svg>\n'
	].join('');
}

/**
 * Both drawings, ready to write into static/.
 * @param {Pick<import('#lib/github/org-stats.js').OrgActivityData, 'combined' | 'partial'>} activity
 * @returns {{ file: string, svg: string }[]}
 */
export function ridgeFiles({ combined, partial }) {
	const { months } = ridgeData(combined, partial);
	return /** @type {RidgeLayout[]} */ (Object.keys(RIDGE_ART)).map((layout) => ({
		file: RIDGE_ART[layout].file,
		svg: renderRidge(months, layout)
	}));
}
