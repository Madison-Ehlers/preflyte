<script lang="ts">
	import { enhance } from '$app/forms';
	import { Button } from '$lib/components/ui/button';
	import { Input } from '$lib/components/ui/input';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
</script>

<svelte:head><title>Sign in · Preflyte</title></svelte:head>

<div class="mx-auto max-w-sm py-24 text-center">
	<h1 class="text-2xl font-semibold tracking-tight">Sign in</h1>

	{#if !data.configured}
		<p class="mt-6 text-sm text-muted-foreground">Sign-in isn’t set up on this server yet.</p>
	{:else}
		{#if data.github}
			<form method="POST" action="?/github" class="mt-8">
				<input type="hidden" name="next" value={data.next} />
				<Button type="submit" size="lg" class="w-full">
					<svg viewBox="0 0 16 16" aria-hidden="true" class="size-4 fill-current">
						<path
							d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z"
						/>
					</svg>
					Continue with GitHub
				</Button>
			</form>
		{/if}

		{#if data.password}
			<form method="POST" action="?/password" use:enhance class="mt-8 space-y-2 text-left">
				<p class="text-xs text-muted-foreground">Local development only</p>
				<input type="hidden" name="next" value={data.next} />
				<Input name="email" type="email" placeholder="Email" required aria-label="Email" />
				<Input
					name="password"
					type="password"
					placeholder="Password (8+ characters)"
					minlength={8}
					required
					aria-label="Password"
				/>
				<Button type="submit" variant="outline" class="w-full">Sign in</Button>
			</form>
		{/if}
	{/if}

	{#if form?.error}<p class="mt-4 text-sm text-destructive">{form.error}</p>{/if}
</div>
