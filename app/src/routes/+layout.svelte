<script lang="ts">
	import './layout.css';
	import { resolve } from '$app/paths';
	import { browser, dev } from '$app/env';
	import { page } from '$app/state';
	import { inject, pageview } from '@vercel/analytics';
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
	<link rel="icon" href="/favicon.ico" sizes="48x48" />
	<link rel="icon" href="/favicon.png" type="image/png" />
	<link rel="apple-touch-icon" href="/apple-touch-icon.png" />
	<link rel="manifest" href="/manifest.webmanifest" />
	<meta name="theme-color" content="#0d111d" />
	<title>Preflyte</title>
</svelte:head>

<div class="flex min-h-svh flex-col">
	<header class="mx-auto flex w-full max-w-5xl items-center justify-between px-6 py-5">
		<a href={resolve('/')} class="flex items-center gap-2.5 font-semibold tracking-tight">
			<img src="/icon-192.png" alt="" class="size-8 rounded-md" />
			Preflyte
		</a>
	</header>
	<main class="mx-auto w-full max-w-5xl flex-1 px-6">
		{@render children()}
	</main>
</div>
