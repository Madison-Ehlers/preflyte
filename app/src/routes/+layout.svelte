<script lang="ts">
	import './layout.css';
	import { resolve } from '$app/paths';
	import { browser, dev } from '$app/env';
	import { page } from '$app/state';
	import { inject, pageview } from '@vercel/analytics';
	import favicon from '$lib/assets/favicon.svg';
	import type { LayoutProps } from './$types';

	// @vercel/analytics/sveltekit still subscribes to $app/stores, which SvelteKit 3
	// removed (it throws app_stores_removed on load). Use the generic entry and
	// report page views from $app/state instead, as that wrapper does.
	if (browser) {
		inject({
			mode: dev ? 'development' : 'production',
			framework: 'sveltekit',
			disableAutoTrack: true
		});
	}

	$effect(() => {
		if (page.route.id) pageview({ route: page.route.id, path: page.url.pathname });
	});

	let { children }: LayoutProps = $props();
</script>

<svelte:head>
	<link rel="icon" href={favicon} />
	<title>Preflyte</title>
</svelte:head>

<div class="flex min-h-svh flex-col">
	<header class="mx-auto flex w-full max-w-5xl items-center justify-between px-6 py-5">
		<a href={resolve('/')} class="font-semibold tracking-tight">
			Preflyte <span class="text-muted-foreground">👍</span>
		</a>
		<nav class="flex gap-5 text-sm text-muted-foreground">
			<a href={resolve('/rubrics')} class="hover:text-foreground">Build your own checks</a>
		</nav>
	</header>
	<main class="mx-auto w-full max-w-5xl flex-1 px-6">
		{@render children()}
	</main>
</div>
