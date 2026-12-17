<script lang="ts">
	import { browser } from '$app/environment';
	import { getLocale } from '$lib/i18n';
	import './layout.css';
	import favicon from '$lib/assets/favicon.svg';

	let { children } = $props();

	// For hyphenation, screen readers and the browser's own translation offer.
	if (browser) document.documentElement.lang = getLocale();
</script>

<svelte:head><link rel="icon" href={favicon} /></svelte:head>
{@render children()}
