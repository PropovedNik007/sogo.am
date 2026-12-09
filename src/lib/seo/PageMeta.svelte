<script>
	import { cv } from '#lib/content/cv.js';
	import { absoluteUrl, jsonLdScript, PROFILE_IMAGE } from './site.js';

	/** @type {{
	 *   path: string,
	 *   title: string,
	 *   description: string,
	 *   image?: string,
	 *   type?: 'website' | 'profile' | 'article',
	 *   noindex?: boolean,
	 *   schema?: unknown
	 * }} */
	let { path, title, description, image, type = 'website', noindex = false, schema } = $props();

	let url = $derived(absoluteUrl(path));
	let imageUrl = $derived(absoluteUrl('/' + (image ?? PROFILE_IMAGE)));
</script>

<svelte:head>
	<title>{title}</title>
	<meta name="description" content={description} />
	<link rel="canonical" href={url} />
	{#if noindex}
		<meta name="robots" content="noindex" />
	{:else}
		<meta name="robots" content="max-image-preview:large" />
		<meta property="og:url" content={url} />
		<meta property="og:type" content={type} />
		<meta property="og:title" content={title} />
		<meta property="og:description" content={description} />
		<meta property="og:image" content={imageUrl} />
		{#if !image}<meta property="og:image:alt" content={`Portrait of ${cv.name}`} />{/if}
		<meta name="twitter:card" content={image ? 'summary_large_image' : 'summary'} />
		{#if schema}{@html jsonLdScript(schema)}{/if}
	{/if}
</svelte:head>
