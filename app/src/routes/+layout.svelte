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

	let { children, data }: LayoutProps = $props();
	const current = $derived(data.me?.workspaces.find((w) => w.id === data.me?.workspaceId));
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
		<nav class="flex items-center gap-4 text-sm">
			{#if data.me}
				<a href={resolve('/rubrics')} class="text-muted-foreground hover:text-foreground">Checks</a>
				{#if data.me.workspaces.length > 1}
					<form method="POST" action="/workspace?/switch">
						<input type="hidden" name="back" value={page.url.pathname} />
						<select
							name="workspaceId"
							aria-label="Workspace"
							class="h-8 max-w-44 truncate rounded-md border border-input bg-transparent px-2"
							onchange={(e) => e.currentTarget.form?.requestSubmit()}
						>
							{#each data.me.workspaces as w (w.id)}
								<option value={w.id} selected={w.id === data.me.workspaceId}>{w.name}</option>
							{/each}
						</select>
					</form>
				{/if}
				<a
					href={resolve('/workspace')}
					class="flex items-center gap-2 text-muted-foreground hover:text-foreground"
					title={current ? `${current.name} settings` : 'Workspace'}
				>
					{#if data.me.image}
						<img src={data.me.image} alt="" class="size-7 rounded-full" />
					{:else}
						<span class="grid size-7 place-items-center rounded-full bg-muted text-xs">
							{data.me.name.slice(0, 1).toUpperCase()}
						</span>
					{/if}
					<span class="sr-only">Workspace settings</span>
				</a>
				<form method="POST" action="/logout">
					<button type="submit" class="text-muted-foreground hover:text-foreground">
						Sign out
					</button>
				</form>
			{:else if page.url.pathname !== '/login'}
				<a href={resolve('/login')} class="text-muted-foreground hover:text-foreground">Sign in</a>
			{/if}
		</nav>
	</header>
	<main class="mx-auto w-full max-w-5xl flex-1 px-6">
		{@render children()}
	</main>
</div>
