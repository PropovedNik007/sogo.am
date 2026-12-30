<script>
	import ToolpathOrnament from './ToolpathOrnament.svelte';

	/**
	 * `media` is one picture (an <img> with its width and height, alone or in a
	 * <picture>) that stands on the khachkar rule beside the text, or above it
	 * on small screens, so it needs the interlace ornament. From 100rem its
	 * right side stands free, so there it needs an edge of its own.
	 * @type {{
	 *   eyebrow: string,
	 *   title: string,
	 *   description?: string,
	 *   ornament?: 'interlace' | 'star' | null,
	 *   media?: import('svelte').Snippet,
	 *   children?: import('svelte').Snippet
	 * }}
	 */
	let {
		eyebrow,
		title,
		description = undefined,
		ornament = 'interlace',
		media = undefined,
		children = undefined
	} = $props();
</script>

<header class="page-intro" class:ruled={ornament === 'interlace'} class:with-media={Boolean(media)}>
	{#if ornament === 'star'}
		<div class="star-slot">
			<ToolpathOrnament preset="star" />
		</div>
	{/if}
	{#if media}<div class="media">{@render media()}</div>{/if}
	<p class="eyebrow">{eyebrow}</p>
	<h1>{title}</h1>
	{#if description}<p class="lede">{description}</p>{/if}
	{#if children}<div class="actions">{@render children()}</div>{/if}
</header>
{#if ornament === 'interlace'}
	<!-- A khachkar border across the shell: the divider between intro and page. -->
	<div class="intro-rule">
		<ToolpathOrnament preset="intro-band" tone="muted" fit="slice" opacity={0.4} />
	</div>
{/if}

<style>
	/* Every intro ends the same distance above the page content. With the
	   khachkar rule (interlace), the rule sits centred in that gap; star and
	   plain intros have no rule and keep the same total gap. */
	.page-intro {
		position: relative;
		isolation: isolate;
		max-width: 55rem;
		margin-bottom: calc(2 * var(--rule-space) + 2.5rem);
	}
	.page-intro.ruled {
		margin-bottom: var(--rule-space);
	}
	.page-intro,
	.intro-rule {
		--rule-space: clamp(var(--space-6), 3.5vw, 2.75rem);
	}
	h1 {
		margin-bottom: var(--space-5);
	}
	.lede {
		margin: 0;
	}
	.actions {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-3);
		margin-top: var(--space-6);
	}
	.intro-rule {
		position: relative;
		isolation: isolate;
		height: 2.5rem;
		margin-bottom: var(--rule-space);
		pointer-events: none;
	}
	.intro-rule :global(.toolpath-ornament) {
		--ornament-z: 0;
	}
	/* Star: beside the intro where the shell has room, otherwise faint in the
	   top-right corner, clear of the lede. */
	.star-slot {
		position: absolute;
		top: 0;
		right: 0;
		width: min(20rem, 48%);
		aspect-ratio: 1;
		pointer-events: none;
	}
	@media (max-width: 600px) {
		.star-slot {
			top: -1.25rem;
			width: 9rem;
		}
	}
	@media (min-width: 1240px) {
		.star-slot {
			top: 50%;
			right: auto;
			left: calc(100% + 1rem);
			/* Ends inside the shell, which is narrower beside a pattern rail. */
			width: min(
				20rem,
				calc(
					min(
							100vw - 2 * var(--shell-margin) - var(--rail-w) - var(--rail-gap),
							var(--content-width)
						) -
						55rem - 2rem
				)
			);
			translate: 0 -50%;
			/* Clear of the text here, so it can be a little stronger. */
			--ornament-opacity: 0.18;
		}
	}
	/* Media: a cut-out standing on a line, running to the window's right edge
	   or, where a page has one, to the pattern rail. --media-edge is the way
	   there from the shell's right side: 100cqw is the page's width (a page
	   with media makes its wrapper a size container; without one it falls back
	   to the viewport, which counts a classic scrollbar), and 100% is the
	   intro's own width wherever this is used. */
	.with-media {
		--media-w: min(40rem, 38vw + 6rem);
		--media-edge: calc((100cqw - 100% - var(--rail-w) - var(--rail-gap)) / 2);
		max-width: none;
	}
	.media {
		position: absolute;
		z-index: -1;
		right: calc(-1 * var(--media-edge));
		/* Down to the khachkar rule. */
		bottom: calc(-1 * var(--rule-space));
		width: var(--media-w);
		pointer-events: none;
	}
	.media :global(img) {
		display: block;
		width: 100%;
		height: auto;
	}
	@media (min-width: 960px) {
		.with-media > :not(.media) {
			max-width: min(42rem, calc(100% - var(--media-w) + var(--media-edge) - 2.5rem));
		}
	}
	/* Very wide: the window's edge is too far from the text, so the picture
	   ends with the shell. */
	@media (min-width: 100rem) {
		.with-media {
			--media-edge: 0px;
		}
	}
	/* Tablets: the title beside the picture, both on a hairline, and the copy
	   below it on the full width. The picture reaches up past the breadcrumb. */
	@media (max-width: 959.98px) {
		.with-media {
			--media-w: 54vw;
			display: grid;
			grid-template-rows: 1fr auto;
			grid-template-columns: 100%;
		}
		/* One column, though the hairline and the title share a row. */
		.with-media > *,
		.with-media::before {
			grid-column: 1;
		}
		.with-media::before {
			content: '';
			grid-row: 1 / 3;
			/* The picture's height (its ratio is 0.81) less the breadcrumb and
			   the page's top padding, which it may cover: it stops at the header. */
			min-height: calc(0.81 * var(--media-w) - 6.5rem);
			margin-right: calc(-1 * var(--media-edge));
			border-bottom: 1px solid var(--color-border-strong);
		}
		/* An absolutely positioned grid child takes its grid area as its box. */
		.media {
			grid-row: 1 / 3;
			bottom: 1px;
		}
		.with-media .eyebrow {
			grid-row: 1;
			align-self: end;
		}
		.with-media h1 {
			grid-row: 2;
			max-width: calc(100% - var(--media-w) + var(--media-edge) - 1.5rem);
		}
		.with-media .lede {
			margin-top: var(--space-5);
		}
	}
	/* Phones: the picture alone above the hairline, all the text below. */
	@media (max-width: 639.98px) {
		.with-media {
			--media-w: min(76vw, 19rem);
			grid-template-rows: auto;
		}
		.with-media::before {
			grid-row: 1;
			min-height: 9rem;
		}
		.media {
			grid-row: 1 / 2;
		}
		.with-media .eyebrow {
			grid-row: 2;
			margin-top: var(--space-4);
		}
		.with-media h1 {
			grid-row: 3;
			max-width: none;
		}
		.with-media .lede {
			margin-top: 0;
		}
	}
	/* Paper: the picture in the flow, so a page break cannot part it from the
	   line it stands on. */
	@media print {
		.with-media {
			display: block;
		}
		.with-media::before {
			content: none;
		}
		.media {
			position: static;
			width: 18rem;
			margin-bottom: var(--space-5);
			break-inside: avoid;
		}
	}
</style>
