/**
 * Drawing tools for the painted mountains: seeded value noise, compact path
 * strings, a cut-paper lattice and a small Delaunay triangulation.
 *
 * Pure and deterministic (only + − × ÷ and √ on integer-hash noise), so the
 * generated files do not change between machines or Node versions.
 */

/** @typedef {[number, number]} Pt */

/** Pseudo-random 0..1 from two integers and a seed. @param {number} ix @param {number} iy @param {number} seed */
export function hash(ix, iy, seed) {
	let h = (Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 1442695041)) | 0;
	h = Math.imul(h ^ (h >>> 13), 1274126177);
	h ^= h >>> 16;
	return (h >>> 0) / 4294967296;
}

/** Smooth value noise, 0..1. @param {number} x @param {number} y @param {number} seed */
export function noise(x, y, seed) {
	const ix = Math.floor(x);
	const iy = Math.floor(y);
	const fx = x - ix;
	const fy = y - iy;
	const sx = fx * fx * (3 - 2 * fx);
	const sy = fy * fy * (3 - 2 * fy);
	const top = lerp(hash(ix, iy, seed), hash(ix + 1, iy, seed), sx);
	const bottom = lerp(hash(ix, iy + 1, seed), hash(ix + 1, iy + 1, seed), sx);
	return lerp(top, bottom, sy);
}

/** @param {number} v */
export const clamp = (v, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));
/** @param {number} a @param {number} b @param {number} t */
export const lerp = (a, b, t) => a + (b - a) * t;
/** @param {number} a @param {number} b @param {number} v */
export function smooth(a, b, v) {
	const t = clamp((v - a) / (b - a));
	return t * t * (3 - 2 * t);
}

/** Shortest text of a number to one decimal: "0.5" → ".5". @param {number} v */
export const num = (v) => String(Math.round(v * 10) / 10).replace(/^(-?)0\./, '$1.');

/**
 * Relative path through points, in whole tenths so rounding never drifts.
 * @param {Pt[]} pts
 */
export function toD(pts, close = true) {
	const q = pts.map(([x, y]) => [Math.round(x * 10), Math.round(y * 10)]);
	let d = `M${num(q[0][0] / 10)} ${num(q[0][1] / 10)}l`;
	for (let i = 1; i < q.length; i++) {
		const dx = num((q[i][0] - q[i - 1][0]) / 10);
		const dy = num((q[i][1] - q[i - 1][1]) / 10);
		d += (i > 1 && dx[0] !== '-' ? ' ' : '') + dx + (dy[0] === '-' ? '' : ' ') + dy;
	}
	return d + (close ? 'z' : '');
}

/** One filled path, or nothing. @param {string | undefined} d @param {string} fill */
export const shape = (d, fill, extra = '') => (d ? `<path d="${d}" fill="${fill}"${extra}/>` : '');

/**
 * Cut-paper patches: classify the cells of a skewed lattice, then trace the
 * outline of each tone. The two lattice directions are the only two edge
 * angles, and they meet at an acute angle, so every edge ends in teeth.
 * @param {{ a: Pt, b: Pt, box: [number, number, number, number], seed: number,
 *   jitter: number, tone: (x: number, y: number) => string | null }} options
 * @returns {Record<string, string>} path data per tone
 */
export function lattice({ a, b, box, seed, jitter, tone }) {
	const det = a[0] * b[1] - a[1] * b[0];
	const corners = [
		[box[0], box[1]],
		[box[2], box[1]],
		[box[2], box[3]],
		[box[0], box[3]]
	].map(([x, y]) => [(x * b[1] - y * b[0]) / det, (y * a[0] - x * a[1]) / det]);
	const i0 = Math.floor(Math.min(...corners.map((c) => c[0]))) - 1;
	const i1 = Math.ceil(Math.max(...corners.map((c) => c[0]))) + 1;
	const j0 = Math.floor(Math.min(...corners.map((c) => c[1]))) - 1;
	const j1 = Math.ceil(Math.max(...corners.map((c) => c[1]))) + 1;
	/** @param {number} i @param {number} j @returns {Pt} */
	const vertex = (i, j) => {
		const u = i + (hash(i, j, seed) - 0.5) * 2 * jitter;
		const v = j + (hash(i, j, seed + 1) - 0.5) * 2 * jitter;
		return [u * a[0] + v * b[0], u * a[1] + v * b[1]];
	};
	/** @type {Map<string, Set<string>>} */
	const cells = new Map();
	for (let i = i0; i < i1; i++) {
		for (let j = j0; j < j1; j++) {
			const x = (i + 0.5) * a[0] + (j + 0.5) * b[0];
			const y = (i + 0.5) * a[1] + (j + 0.5) * b[1];
			if (x < box[0] || x > box[2] || y < box[1] || y > box[3]) continue;
			const t = tone(x, y);
			if (!t) continue;
			const set = cells.get(t) ?? new Set();
			cells.set(t, set.add(`${i},${j}`));
		}
	}
	/** @type {Record<string, string>} */
	const out = {};
	for (const [t, set] of cells) {
		// Edges with a different tone on the other side, by start vertex.
		/** @type {Map<string, Pt[]>} */
		const next = new Map();
		/** @param {Pt} from @param {Pt} to */
		const edge = (from, to) => {
			const list = next.get(from.join()) ?? [];
			list.push(to);
			next.set(from.join(), list);
		};
		for (const key of set) {
			const [i, j] = key.split(',').map(Number);
			if (!set.has(`${i},${j - 1}`)) edge([i, j], [i + 1, j]);
			if (!set.has(`${i + 1},${j}`)) edge([i + 1, j], [i + 1, j + 1]);
			if (!set.has(`${i},${j + 1}`)) edge([i + 1, j + 1], [i, j + 1]);
			if (!set.has(`${i - 1},${j}`)) edge([i, j + 1], [i, j]);
		}
		let d = '';
		for (const [key, list] of next) {
			while (list.length) {
				const start = key.split(',').map(Number);
				let current = /** @type {Pt} */ (start);
				/** @type {Pt[]} */
				const loop = [];
				for (;;) {
					loop.push(vertex(...current));
					const following = next.get(current.join())?.pop();
					if (!following || (following[0] === start[0] && following[1] === start[1])) break;
					current = following;
				}
				if (loop.length > 2) d += toD(loop);
			}
		}
		out[t] = d;
	}
	return out;
}

/**
 * Delaunay triangles (Bowyer–Watson) as index triples; meant for a few dozen
 * points.
 * @param {Pt[]} points
 * @returns {[number, number, number][]}
 */
export function delaunay(points) {
	const count = points.length;
	/** @type {Pt[]} */
	const pts = [...points, [-9000, -9000], [12000, -9000], [1500, 14000]];
	/** Circumcircle: centre and squared radius. @param {[number, number, number]} t */
	const circle = (t) => {
		const [a, b, c] = t.map((i) => pts[i]);
		const d = 2 * (a[0] * (b[1] - c[1]) + b[0] * (c[1] - a[1]) + c[0] * (a[1] - b[1]));
		const sq = (/** @type {Pt} */ p) => p[0] * p[0] + p[1] * p[1];
		const x = (sq(a) * (b[1] - c[1]) + sq(b) * (c[1] - a[1]) + sq(c) * (a[1] - b[1])) / d;
		const y = (sq(a) * (c[0] - b[0]) + sq(b) * (a[0] - c[0]) + sq(c) * (b[0] - a[0])) / d;
		return { t, x, y, r: (a[0] - x) * (a[0] - x) + (a[1] - y) * (a[1] - y) };
	};
	let triangles = [circle([count, count + 1, count + 2])];
	for (let i = 0; i < count; i++) {
		const [px, py] = pts[i];
		const bad = new Set(
			triangles.filter((c) => (px - c.x) * (px - c.x) + (py - c.y) * (py - c.y) < c.r)
		);
		/** Edges of the hole: those used by exactly one removed triangle. */
		/** @type {Map<string, [number, number] | null>} */
		const edges = new Map();
		for (const { t } of bad) {
			for (let k = 0; k < 3; k++) {
				const e = /** @type {[number, number]} */ ([t[k], t[(k + 1) % 3]]);
				const key = [...e].sort((a, b) => a - b).join();
				edges.set(key, edges.has(key) ? null : e);
			}
		}
		triangles = triangles.filter((c) => !bad.has(c));
		for (const e of edges.values()) if (e) triangles.push(circle([...e, i]));
	}
	return triangles.map((c) => c.t).filter((t) => t.every((i) => i < count));
}

/** Point in polygon (even–odd). @param {Pt} point @param {Pt[]} polygon */
export function inside([x, y], polygon) {
	let hit = false;
	for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
		const [ax, ay] = polygon[i];
		const [bx, by] = polygon[j];
		if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) hit = !hit;
	}
	return hit;
}
