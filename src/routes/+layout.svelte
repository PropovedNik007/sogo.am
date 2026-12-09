<script>
	import '../app.css';
	import { page } from '$app/state';
	import Header from '#lib/components/layout/Header.svelte';
	import Footer from '#lib/components/layout/Footer.svelte';
	import SiteEffects from '#lib/components/effects/SiteEffects.svelte';
	import PatternRail from '#lib/components/ui/PatternRail.svelte';
	import { railForRoute } from '#lib/design/rails/routes.js';
	import { cv } from '#lib/content/cv.js';
	import { absoluteUrl } from '#lib/seo/site.js';

	let { children } = $props();
	// route.id is base-independent; `base` is relative ('.') during prerender.
	let isRetro = $derived(page.route.id === '/retro');
	let rail = $derived(railForRoute(page.route.id));
</script>

<svelte:head>
	<meta name="author" content={cv.name} />
	<meta property="og:site_name" content={cv.name} />
	<meta name="theme-color" content="#151514" />
	<link rel="sitemap" type="application/xml" href={absoluteUrl('/sitemap.xml')} />
</svelte:head>

<div class="app" class:has-rail={Boolean(rail)}>
	{#if !isRetro}<Header />{/if}
	<!-- The section's rug runner down the right margin; weaves in again when
	     the section changes. -->
	{#if rail}
		{#key rail}<PatternRail name={rail} />{/key}
	{/if}
	<!-- Skip-link target: the header's first focusable link points at #main. -->
	<main id="main" tabindex="-1">
		{@render children()}
	</main>
	{#if !isRetro}<Footer />{/if}
	<!-- G-code view, layer-print headings and nozzle cursor; never on /retro. -->
	{#if !isRetro}<SiteEffects />{/if}
</div>

<style>
	.app {
		/* Own stacking context above the body's background, so the pattern
		   rail (z-index -1) paints behind the page's content but not behind
		   the page itself. */
		isolation: isolate;
		/* Lets the rail fade out against the footer's view timeline. */
		timeline-scope: --site-footer;
		display: flex;
		flex-direction: column;
		min-height: 100vh;
	}
	main {
		flex: 1;
	}
	main:focus {
		outline: none;
	}
</style>
