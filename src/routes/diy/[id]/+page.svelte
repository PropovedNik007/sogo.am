<script>
	import Article from '#lib/components/ui/Article.svelte';
	let { data } = $props();
	let extraMeta = $derived(
		/** @type {string[]} */ ([data.item.printer, data.item.material].filter(Boolean))
	);
</script>

<Article item={data.item} parentLabel="DIY" parentHref="/diy" {extraMeta} context={data.context} />
