<script>
	import { staticPath } from '#lib/paths.js';

	/**
	 * Dusk over Ararat behind the home page's Explore section: Sis on the
	 * left, Masis on the right, painted on its left flank and a low-poly mesh
	 * on its right one, with ridges that run on behind the cards.
	 *
	 * Purely decorative, and still. It hangs from the top edge of its nearest
	 * positioned ancestor (the box around the cards), so the summits always
	 * clear the cards. The parent section sets `--scene-unit`, the length of
	 * one drawing unit, keeps enough room above that box, and clips the sides.
	 *
	 * Where the page has a pattern rail (PatternRail.svelte) the scene fades
	 * out just before it: the runner is translucent, so anything under it
	 * would show through the weave. A fade rather than a cut, because the
	 * rail itself leaves as the footer arrives.
	 *
	 * `z-index: -2` keeps it behind the cards and the rail (-1). That only
	 * works while no element between this one and `.app` makes a stacking
	 * context or paints a background.
	 */

	/** @param {string} name @param {number[]} widths */
	const srcset = (name, widths) =>
		widths.map((width) => `${staticPath(`images/art/${name}-${width}.webp`)} ${width}w`).join(', ');
</script>

<picture class="scene" aria-hidden="true">
	<source
		media="(max-width: 620px)"
		srcset={srcset('explore-phone', [960, 1920])}
		sizes="min(164vw, 656px)"
		width="640"
		height="520"
	/>
	<img
		src={staticPath('images/art/explore-2560.webp')}
		srcset={srcset('explore', [1600, 2560, 3840])}
		sizes="clamp(1280px, 178vw, 2560px)"
		width="2560"
		height="860"
		alt=""
		loading="lazy"
		decoding="async"
	/>
</picture>

<style>
	/* In drawing units: the wide drawing is 2560 x 860, with the shell's left
	   edge at --shell-x and the cards' top edge at y 500. */
	.scene {
		--shell-x: 592;
		position: absolute;
		z-index: -2;
		top: calc(-500 * var(--scene-unit));
		left: calc(-1 * var(--shell-x) * var(--scene-unit));
		width: calc(2560 * var(--scene-unit));
		height: calc(860 * var(--scene-unit));
		/* clip, not hidden: no scroll container for the page's view timelines. */
		overflow: clip;
		pointer-events: none;
		user-select: none;
		/* The sky comes up out of the page and the ridges sink back into it. */
		--melt: linear-gradient(180deg, transparent, #000 12%, #000 66%, transparent 97%);
		--sides: linear-gradient(#000, #000);
		-webkit-mask-image: var(--melt), var(--sides);
		-webkit-mask-composite: source-in;
		mask-image: var(--melt), var(--sides);
		mask-composite: intersect;
	}
	img {
		display: block;
		width: calc(2560 * var(--scene-unit));
		max-width: none;
		height: auto;
	}
	/* The phone drawing is 640 x 520, centred on the pair of summits (x 335),
	   with the cards' top edge at y 376. */
	@media (max-width: 620px) {
		.scene {
			top: calc(-376 * var(--scene-unit));
			left: calc(50% - 335 * var(--scene-unit));
			width: calc(640 * var(--scene-unit));
			height: calc(520 * var(--scene-unit));
		}
		img {
			width: calc(640 * var(--scene-unit));
		}
	}
	/* Beside the rail (tokens.css has the same condition). */
	@media (min-width: 80rem) {
		:global(html[data-js] .has-rail) .scene {
			/* A little to the left, so the last nodes of the mesh stay clear
			   of the fade. */
			--shell-x: 636;
			/* From the shell's right edge to the rail: the shell is centred in
			   what the rail leaves. 100vw counts a classic scrollbar (up to
			   17px), which has to come off or the art would pass the rail. */
			--to-rail: max(
				var(--shell-margin),
				(100vw - 17px - var(--rail-w) - var(--rail-gap) - 100%) / 2
			);
			/* Longer as the margin beside the shell grows, so the end of the art
			   still looks soft once the rail has left. */
			--sides: linear-gradient(270deg, transparent, #000 clamp(3.5rem, 38vw - 31rem, 15rem));
			/* At the rail, or with the end of the drawing if that comes first. */
			right: max(-1 * var(--to-rail), 100% - (2560 - var(--shell-x)) * var(--scene-unit));
			width: auto;
		}
	}
	/* Windows about as wide as the drawing see its sides, so those melt as well. */
	@media (min-width: 2400px) {
		.scene,
		:global(html[data-js] .has-rail) .scene {
			--sides: linear-gradient(90deg, transparent, #000 12% 88%, transparent);
		}
	}
	/* The G-code plate view is line work only. */
	:global(html[data-gcode='on']) .scene {
		display: none;
	}
	@media print {
		.scene {
			display: none;
		}
	}
</style>
