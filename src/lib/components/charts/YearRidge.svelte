<script>
	import { staticPath } from '#lib/paths.js';
	import { MONTH_LABELS, formatMonth } from '#lib/github/stats.js';
	import {
		RIDGE_ART,
		hasMesh,
		labelHeadroom,
		labelLifts,
		monthX,
		ridgeData,
		ridgeTicks
	} from '#lib/design/ridge/layout.js';

	/**
	 * The last 12 months as a mountain range: one summit per month, measured
	 * from zero, and the running month as a mesh. The range itself is a static
	 * SVG drawn at build time from the same snapshots (scripts/build-ornaments.mjs);
	 * summit dots, values, months and gridlines are page content placed over it,
	 * so the panel still reads as a chart before or without the image. The list
	 * of months is its own text equivalent. Renders nothing when the window
	 * holds no commits.
	 *
	 * data: orgActivity(...), derived on the server.
	 * span: "Jan – Dec 2026" for a first and last month.
	 * @type {{
	 *   data: import('#lib/github/org-stats.js').OrgActivityData,
	 *   span: (first: string | null, last: string | null) => string,
	 *   headingLevel?: number
	 * }}
	 */
	let { data, span, headingLevel = 4 } = $props();

	const uid = $props.id();

	let ridge = $derived(ridgeData(data.combined, data.partial));
	let months = $derived(ridge.months);
	let values = $derived(months.map((m) => m.value));
	let lifts = $derived(labelLifts(values));
	let ticks = $derived(ridgeTicks(values));
	let through = $derived(months.at(-1)?.running ? data.partial?.through : undefined);
	let meshed = $derived(hasMesh(months.at(-1), ridge.max));
	let hasIncomplete = $derived(months.some((m) => m.incomplete));

	/** The file name never changes, so the address carries what the drawing shows. */
	let version = $derived(`${months.at(-1)?.month}-${ridge.total}`);
	const art = (/** @type {keyof typeof RIDGE_ART} */ layout) =>
		`${staticPath(RIDGE_ART[layout].file)}?v=${version}`;
	const height = (/** @type {keyof typeof RIDGE_ART} */ layout) =>
		RIDGE_ART[layout].plot + RIDGE_ART[layout].head;

	const name = (/** @type {string} */ month) => MONTH_LABELS[Number(month.slice(5)) - 1];
	/** The year under the first month and under every January. */
	const showsYear = (/** @type {string} */ month, /** @type {number} */ i) =>
		(i === 0 && !month.endsWith('-12')) || month.endsWith('-01');
	/** "to 3 Jan" is wider than a column: it takes its own row next to a year. */
	let stacked = $derived(months.slice(-2).some((m) => m.month.endsWith('-01')));

	/** @param {import('#lib/design/ridge/layout.js').RidgeMonth} m */
	const describe = (m) =>
		`${formatMonth(m.month)}${m.running ? ` (to ${through})` : ''}: ${m.value.toLocaleString('en-US')} ${m.value === 1 ? 'commit' : 'commits'}${m.incomplete ? ', incomplete' : ''}`;
</script>

{#if ridge.total > 0}
	<figure class="chart-panel ridge" aria-labelledby="{uid}-title">
		<figcaption>
			<svelte:element this={`h${headingLevel}`} id="{uid}-title" class="panel-title surface-title"
				>Last 12 months</svelte:element
			>
			<span class="panel-note"
				>{span(months[0].month, months[months.length - 1].month)}: {ridge.total.toLocaleString(
					'en-US'
				)}
				{ridge.total === 1 ? 'commit' : 'commits'}. Each summit is one month{#if through}; {meshed
						? 'the mesh is the month to date'
						: 'the last month is to date'}
					<span class="date">(to {through})</span>{/if}.</span
			>
		</figcaption>

		<div
			class="scene"
			class:two-rows={through && stacked}
			style:--plot="{RIDGE_ART.wide.width} / {RIDGE_ART.wide.plot}"
			style:--plot-phone="{RIDGE_ART.phone.width} / {RIDGE_ART.phone.plot}"
			style:--headroom="{labelHeadroom(values, lifts) / 16}rem"
		>
			<!-- Lines sit under the art (it is translucent in the sky), labels over it. -->
			{#each ticks as tick (tick.value)}
				<div class="gridline" style:bottom="{(tick.value / ridge.max) * 100}%" aria-hidden="true">
					{#if tick.side}<span class={tick.side}>{tick.value.toLocaleString('en-US')}</span>{/if}
				</div>
			{/each}
			<picture>
				<source
					media="(max-width: 600px)"
					srcset={art('phone')}
					width={RIDGE_ART.phone.width}
					height={height('phone')}
				/>
				<img
					class="art"
					src={art('wide')}
					width={RIDGE_ART.wide.width}
					height={height('wide')}
					alt=""
					loading="lazy"
					decoding="async"
				/>
			</picture>
			<ol class="months">
				{#each months as m, i (m.month)}
					<li
						class:running={m.running}
						style:--x="{monthX(i) * 100}%"
						style:--y="{(m.value / ridge.max) * 100}%"
						style:--lift="{lifts[i] / 16}rem"
					>
						<span class="visually-hidden">{describe(m)}</span>
						<span class="dot" aria-hidden="true"></span>
						<span class="value" aria-hidden="true"
							>{m.value.toLocaleString('en-US')}{m.incomplete ? '*' : ''}</span
						>
						<span class="month" aria-hidden="true">
							<span
								>{name(m.month).slice(0, 1)}<span class="rest">{name(m.month).slice(1)}</span></span
							>
							{#if showsYear(m.month, i)}<span class="sub">’{m.month.slice(2, 4)}</span>{/if}
							{#if m.running}<span class="sub through">to {through}</span>{/if}
						</span>
					</li>
				{/each}
			</ol>
		</div>
		{#if hasIncomplete}
			<p class="footnote">
				* Public or private commits were not collected yet for this month; the chart below shows
				which.
			</p>
		{/if}
	</figure>
{/if}

<style>
	.ridge {
		/* The range runs to the panel's edges; the text keeps the panel inset. */
		position: relative;
		isolation: isolate;
		overflow: hidden;
		margin-bottom: var(--space-6);
		padding: 0;
	}
	figcaption {
		position: relative;
		z-index: 2;
		padding: var(--panel-pad) var(--panel-pad) 0;
	}
	.panel-title {
		margin: 0 0 var(--space-1);
	}
	.panel-note,
	.footnote {
		display: block;
		max-width: 46rem;
		margin: 0;
		color: var(--color-text-muted);
		font-size: var(--card-meta-size);
		line-height: 1.5;
	}
	.date {
		white-space: nowrap;
	}
	.footnote {
		padding: 0 var(--panel-pad) var(--panel-pad);
	}

	/* The box spans zero to the tallest summit exactly, so a percentage of its
	   height is a value; the sky above it is part of the image only. */
	.scene {
		--axis-row: calc(var(--text-xs) * 1.35);

		position: relative;
		aspect-ratio: var(--plot);
		margin: calc(2.25rem + var(--headroom)) 0
			calc(var(--space-2) + var(--axis-row) * 2 + var(--space-4));
		border-bottom: 1px solid var(--color-border-strong);
		font-variant-numeric: tabular-nums;
	}
	.scene.two-rows {
		margin-bottom: calc(var(--space-2) + var(--axis-row) * 3 + var(--space-4));
	}
	.art {
		position: absolute;
		z-index: 1;
		bottom: 0;
		left: 0;
		width: 100%;
		max-width: none;
		height: auto;
		pointer-events: none;
	}
	.gridline {
		position: absolute;
		right: 0;
		left: 0;
		border-top: 1px dashed color-mix(in srgb, var(--color-text) 20%, transparent);
	}
	/* Numbers over the art: a tight halo of the panel colour keeps them
	   readable where a slope or the glow passes behind. */
	.gridline span,
	.value {
		text-shadow:
			0 0 2px var(--color-bg-raised),
			0 0 2px var(--color-bg-raised),
			0 0 3px var(--color-bg-raised),
			0 0 3px var(--color-bg-raised),
			0 0 5px var(--color-bg-raised);
	}
	.gridline span {
		position: absolute;
		z-index: 2;
		bottom: 2px;
		color: var(--color-text);
		font-size: var(--text-xs);
		line-height: 1.2;
	}
	.gridline .left {
		left: var(--panel-pad);
	}
	.gridline .right {
		right: var(--space-2);
	}

	.months {
		position: absolute;
		z-index: 2;
		inset: 0;
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.months li {
		position: absolute;
		top: 0;
		bottom: 0;
		left: var(--x);
		width: 0;
	}
	/* Summit: a warm point with a soft glow, the same size at every width. */
	.dot {
		position: absolute;
		bottom: var(--y);
		left: 0;
		width: 1.75rem;
		height: 1.75rem;
		background: radial-gradient(
			circle closest-side,
			#fff0d2 0 24%,
			rgb(240 154 125 / 0.5) 27%,
			rgb(240 154 125 / 0.12) 58%,
			transparent
		);
		translate: -50% 50%;
	}
	.running .dot {
		width: 2.5rem;
		height: 2.5rem;
	}
	.value {
		position: absolute;
		bottom: calc(var(--y) + 0.6rem);
		left: 0;
		color: var(--color-heading);
		font-size: var(--text-sm);
		line-height: 1.2;
		white-space: nowrap;
		translate: -50%;
	}
	.running .value {
		bottom: calc(var(--y) + 0.8rem);
		font-size: var(--text-md);
	}
	.month {
		position: absolute;
		top: 100%;
		left: 0;
		display: flex;
		flex-direction: column;
		align-items: center;
		padding-top: var(--space-2);
		color: var(--color-text);
		font-size: var(--text-xs);
		line-height: 1.35;
		white-space: nowrap;
		translate: -50%;
	}
	.month::before {
		position: absolute;
		top: 0;
		width: 1px;
		height: 0.3rem;
		background: var(--color-text-muted);
		content: '';
	}
	.running .month {
		color: var(--color-heading);
	}
	.sub {
		color: var(--color-text-muted);
	}

	/* Keep in step with RIDGE_PHONE_MAX in layout.js. */
	@media (max-width: 600px) {
		.scene {
			aspect-ratio: var(--plot-phone);
		}
		.rest {
			display: none;
		}
		.dot {
			width: 1.15rem;
			height: 1.15rem;
		}
		.running .dot {
			width: 1.6rem;
			height: 1.6rem;
		}
		.value {
			bottom: calc(var(--y) + 0.45rem + var(--lift));
			font-size: 0.6875rem;
		}
		.running .value {
			bottom: calc(var(--y) + 0.6rem + var(--lift));
			font-size: var(--text-sm);
		}
		/* The last column is close to the panel's edge. */
		.through {
			margin-right: var(--space-2);
		}
	}
	/* The panel is a picture as much as text: print it as it looks. */
	@media print {
		.ridge {
			break-inside: avoid;
			print-color-adjust: exact;
		}
	}
</style>
