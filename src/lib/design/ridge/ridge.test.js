import { readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import orgsJson from '#lib/github/orgs.json';
import githubJson from '#lib/github/github.json';
import { orgActivity, shiftMonth } from '#lib/github/org-stats.js';
import {
	MESH_MIN_SHARE,
	RIDGE_ART,
	RIDGE_MONTHS,
	RIDGE_PHONE_MAX,
	hasMesh,
	labelLifts,
	monthX,
	ridgeData,
	ridgeTicks
} from './layout.js';
import { hash } from './paint.js';
import { meshPoints, renderRidge, ridgeFiles, ridgePeaks, skyline } from './ridge.js';

/** @typedef {import('./layout.js').RidgeLayout} RidgeLayout */
/** @typedef {import('./paint.js').Pt} Pt */

const LAYOUTS = /** @type {RidgeLayout[]} */ (['wide', 'phone']);
/** The published snapshots: they change with every refresh, so no test may expect given values. */
const activity = orgActivity(
	/** @type {import('#lib/github/org-stats.js').OrgSnapshot} */ (/** @type {unknown} */ (orgsJson)),
	/** @type {import('#lib/github/stats.js').Snapshot} */ (/** @type {unknown} */ (githubJson))
);

/** Twelve months ending in `last`, the newest one running unless told otherwise. */
const series = (/** @type {number[]} */ values, running = true, last = '2027-03') =>
	ridgeData(
		values.map((value, i) => ({
			month: shiftMonth(last, i - values.length + 1),
			public: 0,
			private: value
		})),
		running ? { month: last } : null
	).months;

/** A few awkward years: any month tallest, empty months, all equal, one commit. */
const YEARS = [
	[3, 34, 90, 100, 139, 422, 181, 129, 470, 747, 624, 1751],
	[1751, 3, 34, 90, 100, 139, 422, 181, 129, 470, 747, 40],
	[1200, 1250, 1230, 1190, 1260, 1240, 1210, 1280, 1300, 1220, 1270, 1290],
	[900, 1000, 450, 1100, 600, 1300, 800, 500, 1200, 700, 1000, 900],
	[0, 0, 0, 900, 0, 0, 2, 0, 1800, 1, 0, 0],
	[0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1],
	[7, 7, 7, 7, 7, 7, 7, 7, 7, 7, 7, 7],
	...Array.from({ length: 40 }, (_, year) =>
		Array.from({ length: 12 }, (_, i) => {
			const v = hash(i, year, 91);
			return v < 0.15 ? 0 : Math.round(v * v * v * 2400);
		})
	)
];

/** Highest y of a polyline at x, as a height above the baseline. */
const heightAt = (
	/** @type {Pt[]} */ line,
	/** @type {number} */ x,
	/** @type {number} */ base
) => {
	let top = 0;
	for (let i = 1; i < line.length; i++) {
		const [[ax, ay], [bx, by]] = [line[i - 1], line[i]];
		if (x < Math.min(ax, bx) || x > Math.max(ax, bx)) continue;
		const y = ax === bx ? Math.min(ay, by) : ay + ((by - ay) * (x - ax)) / (bx - ax);
		top = Math.max(top, base - y);
	}
	return top;
};

describe('ridgeData', () => {
	it('is the last twelve months of the combined public and private series', () => {
		const { months, total, max } = ridgeData(activity.combined, activity.partial);
		expect(months.map((m) => m.month)).toEqual(
			activity.combined.slice(-RIDGE_MONTHS).map((row) => row.month)
		);
		expect(total).toBe(months.reduce((sum, m) => sum + m.value, 0));
		expect(max).toBe(Math.max(...months.map((m) => m.value)));
		expect(months.filter((m) => m.running).map((m) => m.month)).toEqual(
			activity.partial ? [activity.partial.month] : []
		);
	});

	it('handles an empty snapshot and a series that was not collected', () => {
		expect(ridgeData([], null)).toEqual({ months: [], max: 0, total: 0 });
		const { months } = ridgeData(
			[
				{ month: '2027-01', public: 4, private: 5 },
				{ month: '2027-02', public: 6, private: null }
			],
			null
		);
		expect(months).toEqual([
			{ month: '2027-01', value: 9, running: false, incomplete: false },
			{ month: '2027-02', value: 6, running: false, incomplete: true }
		]);
	});
});

describe('summits', () => {
	it.each(LAYOUTS)('are proportional to the commits from zero (%s)', (layout) => {
		const { width, plot } = RIDGE_ART[layout];
		for (const values of YEARS) {
			const { peaks, base } = ridgePeaks(series(values), layout);
			const max = Math.max(...values);
			peaks.forEach((p, i) => {
				expect(p.x).toBeCloseTo(monthX(i) * width, 9);
				expect((base - p.y) / plot).toBeCloseTo(values[i] / max, 9);
			});
		}
	});

	it.each(LAYOUTS)('no slope rises above another month at its tick (%s)', (layout) => {
		for (const values of YEARS) {
			const { peaks, base } = ridgePeaks(series(values), layout);
			const outlines = peaks.map((p) => {
				if (!p.running) return [...skyline(p, -1, base).reverse(), ...skyline(p, 1, base)];
				const { hull } = meshPoints(p, base, layout);
				return [...hull, hull[0]];
			});
			for (const p of peaks) {
				const top = Math.max(...outlines.map((line) => heightAt(line, p.x, base)));
				expect(top).toBeCloseTo(p.h, 6);
			}
		}
	});
});

describe('renderRidge', () => {
	it('draws a mesh only for a month still running', () => {
		for (const layout of LAYOUTS) {
			expect(renderRidge(series(YEARS[0]), layout)).toContain('<circle');
			expect(renderRidge(series(YEARS[0], false), layout)).not.toContain('<circle');
		}
	});

	it('draws a short running month as a mesh too, once hasMesh says so', () => {
		const tallest = 1000;
		const least = tallest * MESH_MIN_SHARE;
		for (const layout of LAYOUTS) {
			for (const value of [0, 1, least - 1, least, least + 1, 60, 250, tallest]) {
				const months = series([...Array(10).fill(0), tallest, value]);
				const svg = renderRidge(months, layout);
				expect(hasMesh(months[11], tallest)).toBe(value >= least);
				// The drawn edges of the facets, which even the smallest mesh has.
				expect(svg.includes('stroke="#f6d3a8"'), `${value} ${layout}`).toBe(value >= least);
				expect(svg).not.toContain('id="l11"');
			}
		}
	});

	it('never has a mesh for a full month or an empty window', () => {
		expect(hasMesh(series([5, 5], false)[1], 5)).toBe(false);
		expect(hasMesh(series([0, 0])[1], 0)).toBe(false);
		expect(hasMesh(undefined, 0)).toBe(false);
	});

	it('gives valid drawings for awkward years and for no data', () => {
		for (const values of [...YEARS.slice(0, 10), []]) {
			for (const layout of LAYOUTS) {
				const svg = renderRidge(series(values), layout);
				expect(svg).not.toMatch(/NaN|undefined|Infinity/);
				expect(svg).not.toContain('<text');
			}
		}
	});

	it('is deterministic', () => {
		expect(ridgeFiles(activity)).toEqual(ridgeFiles(activity));
	});

	it.each(LAYOUTS)('stays light enough for the page, also in a steady year (%s)', (layout) => {
		for (const values of YEARS.slice(0, 7)) {
			for (const running of [true, false]) {
				const svg = renderRidge(series(values, running), layout);
				expect(gzipSync(svg).length, `${values}`).toBeLessThan(50_000);
			}
		}
	});

	it('is published for both layouts (run scripts/build-ornaments.mjs)', () => {
		const root = fileURLToPath(new URL('../../../../', import.meta.url));
		for (const { width, plot, head, file } of Object.values(RIDGE_ART)) {
			expect(readFileSync(`${root}static/${file}`, 'utf8')).toContain(
				`viewBox="0 0 ${width} ${plot + head}"`
			);
		}
	});
});

describe('labels', () => {
	/** Widths in CSS px on the narrowest phone, at which the offsets are set. */
	const width = 300;
	const plot = (RIDGE_ART.phone.plot / RIDGE_ART.phone.width) * width;

	it('never overlap, also as the panel grows', () => {
		for (const values of YEARS) {
			const max = Math.max(...values);
			const lifts = labelLifts(values);
			for (const zoom of [1, 1.3, 1.9]) {
				const box = values.map((v, i) => ({
					x: monthX(i) * width * zoom,
					y: (v / max) * plot * zoom + lifts[i],
					half: (String(v).length * 6.5) / 2
				}));
				for (let i = 0; i < box.length; i++) {
					for (let k = 0; k < i; k++) {
						const beside = Math.abs(box[i].x - box[k].x) >= box[i].half + box[k].half;
						const stacked = Math.abs(box[i].y - box[k].y) >= 12;
						expect(beside || stacked, `${values} at ${i}, ${k}`).toBe(true);
					}
				}
			}
		}
	});

	it('leaves labels on their summits when there is room', () => {
		expect(labelLifts([3, 34, 90, 422, 181])).toEqual([0, 0, 0, 0, 0]);
	});

	it('uses a few round gridlines and moves their labels off a tall first summit', () => {
		expect(ridgeTicks(YEARS[0]).every((t) => t.side === 'left')).toBe(true);
		expect(ridgeTicks([1751, ...Array(11).fill(20)]).map((t) => [t.value, t.side])).toEqual([
			[500, 'right'],
			[1000, 'right'],
			[1500, 'right']
		]);
		expect(ridgeTicks(Array(12).fill(1000)).every((t) => t.side === null)).toBe(true);
		expect(ridgeTicks(Array(12).fill(0))).toEqual([]);
		for (const values of YEARS) {
			const ticks = ridgeTicks(values);
			expect(ticks.length).toBeGreaterThan(0);
			expect(ticks.length).toBeLessThanOrEqual(4);
			expect(ticks.every((t) => Number.isInteger(t.value) && t.value <= Math.max(...values))).toBe(
				true
			);
		}
	});

	it('switches layout at the width YearRidge.svelte uses', () => {
		const component = readFileSync(
			fileURLToPath(new URL('../../components/charts/YearRidge.svelte', import.meta.url)),
			'utf8'
		);
		const widths = [...component.matchAll(/max-width: (\d+)px/g)].map(([, px]) => Number(px));
		expect(widths).toEqual([RIDGE_PHONE_MAX, RIDGE_PHONE_MAX]);
	});
});
