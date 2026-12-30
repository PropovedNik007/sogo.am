<script module>
	/**
	 * One drawing of a subject: its files by pixel width, the shape of the
	 * largest one, and the widest it is ever shown (px).
	 * @typedef {{ file: string, widths: number[], width: number, height: number, max: number }} Drawing
	 */

	/**
	 * `wide` stands on the khachkar rule; `corner` is cropped for the spot
	 * beside the title, where it may run off the window's right edge.
	 * @satisfies {Record<string, { wide: Drawing, corner: Drawing }>}
	 */
	const SUBJECTS = {
		hiking: {
			wide: { file: 'hiking', widths: [820, 1640], width: 1640, height: 812, max: 820 },
			corner: { file: 'hiking-corner', widths: [480, 960], width: 960, height: 475, max: 440 }
		},
		boxing: {
			wide: { file: 'boxing', widths: [540, 1053], width: 1053, height: 808, max: 527 },
			corner: { file: 'boxing-corner', widths: [480, 980], width: 980, height: 710, max: 320 }
		},
		diy: {
			wide: { file: 'diy', widths: [540, 1039], width: 1039, height: 843, max: 520 },
			corner: { file: 'diy-corner', widths: [480, 843], width: 843, height: 843, max: 260 }
		}
	};
</script>

<script>
	import { staticPath } from '#lib/paths.js';

	/**
	 * The painted subject of a section, turning into a low-poly mesh on its
	 * right side. It stands on PageIntro's khachkar rule and reaches for the
	 * pattern rail (or the window's edge where there is none), at most 3rem past
	 * the rule; up to 1024px, where the description needs the full width, a
	 * smaller crop sits beside the title instead.
	 *
	 * Purely decorative. It positions itself inside its nearest positioned
	 * ancestor, which should wrap exactly the Breadcrumb and a ruled PageIntro at
	 * the top of a `.shell.page`, and also set `isolation: isolate` so the
	 * `z-index: -1` keeps the art behind that ancestor's text.
	 *
	 * @type {{ subject: keyof typeof SUBJECTS }}
	 */
	let { subject } = $props();
	let { wide, corner } = $derived(SUBJECTS[subject]);

	/** @param {Drawing} drawing */
	const srcset = ({ file, widths }) =>
		widths.map((w) => `${staticPath(`images/art/${file}-${w}.webp`)} ${w}w`).join(', ');
</script>

<div class="subject-art" data-subject={subject} aria-hidden="true">
	<!-- Keyed: between two disciplines the old drawing goes at once instead of
	     staying up while the next one loads. -->
	{#key subject}
		<picture>
			<source
				media="(max-width: 1024px)"
				srcset={srcset(corner)}
				sizes="{corner.max}px"
				width={corner.width}
				height={corner.height}
			/>
			<img
				class="scroll-drift"
				src={staticPath(`images/art/${wide.file}-${wide.widths[0]}.webp`)}
				srcset={srcset(wide)}
				sizes="{wide.max}px"
				width={wide.width}
				height={wide.height}
				alt=""
				decoding="async"
			/>
		</picture>
	{/key}
</div>

<style>
	/* The frame is the room the art may use: from the end of the text to
	   --edge, and from the header down to the rule. The image shrinks
	   to fit it, so a longer description or larger text never meets the art. */
	.subject-art {
		/* From the ancestor's right edge to the rail, or to the window's edge.
		   Percentages resolve against the shell. 100vw counts a classic
		   scrollbar (up to 17px), which has to come off or the page would
		   scroll sideways; the shell's own margin is exact wherever the shell
		   is narrower than --content-width. The rule ends with the shell, so on
		   very wide windows the art stops just past it, short of the rail. */
		--edge: min(
			max(var(--shell-margin) - var(--rail-clear, 0px), (100vw - 17px - var(--rail-w) - 100%) / 2),
			3rem
		);
		/* Same as .page's top padding (app.css). */
		--page-top: clamp(3.5rem, 8vw, 7rem);
		/* PageIntro's khachkar rule. */
		--rule-h: 2.5rem;
		position: absolute;
		z-index: -1;
		top: calc(-1 * var(--page-top));
		right: calc(-1 * var(--edge));
		bottom: var(--rule-h);
		width: calc(100% + var(--edge) - var(--text-w));
		/* clip, not hidden: no scroll container, so sticky and the scroll
		   timelines outside keep the page as their scroller. */
		overflow: clip;
		pointer-events: none;
		user-select: none;
		/* The description's max-width plus a gap: these two have hard edges. */
		--text-w: 43rem;
	}
	/* The peak fades out on its left, so it may reach under the description. */
	[data-subject='hiking'] {
		--text-w: 28rem;
	}
	img {
		position: absolute;
		right: 0;
		bottom: 0;
		width: auto;
		max-width: 100%;
		height: auto;
		max-height: 100%;
		/* Sinks behind the rule, which the frame cuts it off at. */
		--drift-y: var(--rule-h);
		--drift-range: 60vh;
	}
	@media (min-width: 80rem) {
		.subject-art {
			--rail-clear: 6px;
		}
	}
	/* Very wide: no rail beside the peak to end against, so its cropped right
	   side fades out too. */
	@media (min-width: 94rem) {
		[data-subject='hiking'] img {
			-webkit-mask-image: linear-gradient(to left, transparent, #000 14%);
			mask-image: linear-gradient(to left, transparent, #000 14%);
		}
	}
	/* Beside the title: --text-w clears the breadcrumb and eyebrow, and the
	   foot stays above the description. No rule to sink behind, so it is still. */
	@media (max-width: 1024px) {
		.subject-art {
			--text-w: 10.5rem;
			bottom: auto;
			height: calc(var(--page-top) + 8rem);
		}
		[data-subject='diy'] {
			--text-w: 12.5rem;
		}
		[data-subject='hiking'] {
			--text-w: 5rem;
		}
		img {
			animation: none;
		}
	}
	@media (max-width: 600px) {
		.subject-art {
			/* The slimmer gutter of narrow screens (tokens.css). */
			--edge: 0.625rem;
		}
	}
	/* G-code view dims it like every image, but the dashed outline would draw a
	   box around its transparent margins, behind the text. */
	:global(html[data-gcode='on']) .subject-art img {
		outline: none;
	}
	/* Painted for a dark page. */
	@media print {
		.subject-art {
			display: none;
		}
	}
</style>
