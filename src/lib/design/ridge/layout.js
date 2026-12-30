/**
 * Shared layout of the "Last 12 months" mountain range: which months it shows
 * and where every summit, label and gridline sits. The art generator
 * (ridge.js, run by scripts/build-ornaments.mjs) and the component
 * (YearRidge.svelte) both read it, so the painted summits and the page's text
 * can only agree. No drawing code here: this module ships to the browser.
 */

/** Months in the window; it always ends with the newest month of the data. */
export const RIDGE_MONTHS = 12;

/**
 * The two drawings, in art units. `plot` is the height from zero to the
 * tallest summit; `head` is the sky above it, which runs up behind the
 * caption. Both use the same horizontal fractions (see monthX).
 */
export const RIDGE_ART = Object.freeze({
	wide: { file: 'ornaments/year-ridge.svg', width: 1216, plot: 328, head: 110 },
	phone: { file: 'ornaments/year-ridge-phone.svg', width: 370, plot: 206, head: 64 }
});

/** @typedef {keyof typeof RIDGE_ART} RidgeLayout */

/** Width at and below which the phone drawing is used; keep the media queries in YearRidge.svelte in step. */
export const RIDGE_PHONE_MAX = 600;

/** First summit and distance between summits, as fractions of the width. */
const FIRST_X = 0.07;
const PITCH = 0.0759;

/** Horizontal position of month `i`, as a fraction of the width. @param {number} i */
export const monthX = (i) => FIRST_X + i * PITCH;

/** Distance between two summits, in art units. @param {RidgeLayout} layout */
export const pitchOf = (layout) => PITCH * RIDGE_ART[layout].width;

/**
 * @typedef {object} RidgeMonth
 * @property {string} month YYYY-MM
 * @property {number} value commits, public and private
 * @property {boolean} running month to date (drawn as the mesh)
 * @property {boolean} incomplete one of the two series was not collected
 */

/**
 * The last twelve months of the combined series.
 * @param {{ month: string, public: number | null, private: number | null }[]} combined
 * @param {{ month: string } | null | undefined} partial the month still running, if any
 * @returns {{ months: RidgeMonth[], max: number, total: number }}
 */
export function ridgeData(combined, partial) {
	const rows = combined.slice(-RIDGE_MONTHS);
	const months = rows.map((row, i) => ({
		month: row.month,
		value: (row.public ?? 0) + (row.private ?? 0),
		running: i === rows.length - 1 && partial?.month === row.month,
		incomplete: row.public == null || row.private == null
	}));
	return {
		months,
		max: Math.max(0, ...months.map((m) => m.value)),
		total: months.reduce((sum, m) => sum + m.value, 0)
	};
}

/** Share of the tallest month below which a mesh would be hidden by its own summit dot. */
export const MESH_MIN_SHARE = 0.03;

/**
 * Whether a month is drawn as the mesh. In the first days of a month there is
 * nothing to see yet, and the caption must not point to it.
 * @param {RidgeMonth | undefined} month
 * @param {number} max commits of the tallest month
 */
export const hasMesh = (month, max) =>
	Boolean(month?.running && month.value > 0 && month.value >= max * MESH_MIN_SHARE);

/* --------------------------------------------------------------- labels */

/**
 * Label metrics in CSS pixels on the narrowest phone (a 300px panel), where
 * labels are tightest. Everything scales apart from there as the panel grows,
 * so offsets that clear a neighbour here clear it at every width.
 */
const NARROW = { width: 300, digit: 6.9, comma: 3, line: 14, gap: 8, tickEnd: 46 };
const NARROW_PLOT = (RIDGE_ART.phone.plot / RIDGE_ART.phone.width) * NARROW.width;

/** @param {number} value */
const labelWidth = (value) =>
	[...value.toLocaleString('en-US')].reduce(
		(sum, char) => sum + (char === ',' ? NARROW.comma : NARROW.digit),
		0
	);

/**
 * How far (CSS px) each value label is raised above its summit so it does not
 * run into a neighbour's. The higher of two labels always gives way upwards,
 * so an offset found at the narrowest width never fails at a wider one. Equal
 * neighbours alternate.
 * @param {number[]} values
 * @returns {number[]}
 */
export function labelLifts(values) {
	const max = Math.max(1, ...values);
	const y = values.map((v) => (v / max) * NARROW_PLOT);
	const lifts = values.map(() => 0);
	/** @type {number[]} */
	const placed = [];
	const order = values.map((_, i) => i).sort((a, b) => y[a] - y[b] || (a % 2) - (b % 2) || a - b);
	for (const i of order) {
		for (const k of placed) {
			const apart = Math.abs(monthX(i) - monthX(k)) * NARROW.width;
			if (apart >= (labelWidth(values[i]) + labelWidth(values[k])) / 2 + 2) continue;
			lifts[i] = Math.max(lifts[i], Math.ceil(y[k] + lifts[k] + NARROW.line - y[i]));
		}
		placed.push(i);
	}
	return lifts;
}

/**
 * Room (CSS px) that raised labels need above the tallest summit.
 * @param {number[]} values
 * @param {number[]} lifts
 */
export function labelHeadroom(values, lifts) {
	const max = Math.max(1, ...values);
	return Math.max(0, ...values.map((v, i) => Math.ceil((v / max - 1) * NARROW_PLOT + lifts[i])));
}

/**
 * Round gridline values, and the side each label fits on: left unless one of
 * the first summits or its label is in the way, then right, else no label
 * (every summit carries its own value).
 * @param {number[]} values
 * @returns {{ value: number, side: 'left' | 'right' | null }[]}
 */
export function ridgeTicks(values) {
	const max = Math.max(0, ...values);
	if (max < 1) return [];
	const magnitude = 10 ** Math.floor(Math.log10(max));
	const step = Math.max(
		1,
		Math.ceil([0.25, 0.5, 1, 2, 2.5].map((m) => m * magnitude).find((s) => max / s <= 4) ?? max)
	);
	const lifts = labelLifts(values);
	/** @param {number[]} near @param {number} tick */
	const clear = (near, tick) =>
		near.every(
			(i) =>
				values[i] === undefined ||
				((values[i] - tick) / max) * NARROW_PLOT + lifts[i] + NARROW.gap + NARROW.line <= 0
		);
	// The summits whose labels can share the tick label's columns.
	const near = values
		.map((_, i) => i)
		.filter((i) => monthX(i) * NARROW.width - labelWidth(values[i]) / 2 < NARROW.tickEnd);
	const far = values
		.map((_, i) => i)
		.filter(
			(i) =>
				(1 - monthX(i)) * NARROW.width - labelWidth(values[i]) / 2 < NARROW.tickEnd ||
				i === values.length - 1
		);
	const ticks = [];
	for (let value = step; value <= max; value += step) {
		ticks.push({
			value,
			side: /** @type {'left' | 'right' | null} */ (
				clear(near, value) ? 'left' : clear(far, value) ? 'right' : null
			)
		});
	}
	return ticks;
}
