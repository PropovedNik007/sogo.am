<script>
	import { absoluteUrl, jsonLdScript, SHARE_CARD } from './site.js';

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
	let imageUrl = $derived(absoluteUrl('/' + (image ?? SHARE_CARD.src)));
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
		<!-- The size and the words belong to the default card only: a page's own
		     image can be any size. -->
		{#if !image}
			<meta property="og:image:width" content={String(SHARE_CARD.width)} />
			<meta property="og:image:height" content={String(SHARE_CARD.height)} />
			<meta property="og:image:alt" content={SHARE_CARD.alt} />
		{/if}
		<meta name="twitter:card" content="summary_large_image" />
		{#if schema}{@html jsonLdScript(schema)}{/if}
	{/if}
</svelte:head>
