<script lang="ts">
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import { Badge } from '$lib/components/ui/badge';
	import { Button } from '$lib/components/ui/button';
	import { Input } from '$lib/components/ui/input';
	import { TryChecks } from '$lib/components/try';
	import type { CheckResult } from '$lib/server/check';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const trying = $derived(data.trying);
	const editHref = $derived(
		trying &&
			resolve('/rubrics/[id]/v/[version]', { id: trying.id, version: String(trying.version) })
	);

	// Signed in, so score against the stored check set: the server reads its questions, not the page.
	async function score(text: string, _checks: unknown, signal: AbortSignal) {
		if (!trying) throw new Error('Pick a check set.');
		const url = resolve('/rubrics/[id]/v/[version]/try', {
			id: trying.id,
			version: String(trying.version)
		});
		const res = await fetch(url, {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify({ text }),
			signal
		});
		const body = (await res.json()) as CheckResult & { error?: string };
		if (!res.ok) throw new Error(body.error ?? `Scoring failed (${res.status}).`);
		return body;
	}
</script>

<svelte:head>
	<title>Preflyte · Checks</title>
</svelte:head>

{#if trying}
	<TryChecks checks={trying.checks} {score} passScore={trying.passScore}>
		<div class="flex flex-wrap items-center justify-between gap-2 text-sm">
			{#if data.rubrics.length > 1}
				<form method="GET" data-sveltekit-keepfocus data-sveltekit-noscroll>
					<select
						name="set"
						aria-label="Check set"
						class="h-8 max-w-48 truncate rounded-md border border-input bg-transparent px-2"
						onchange={(e) => e.currentTarget.form?.requestSubmit()}
					>
						{#each data.rubrics as r (r.id)}
							<option value={r.id} selected={r.id === trying.id}>{r.name}</option>
						{/each}
					</select>
					<noscript><button type="submit" class="ml-1 underline">Try</button></noscript>
				</form>
			{:else}
				<span class="font-medium">{trying.name}</span>
			{/if}
			{#if trying.status === 'draft'}<Badge variant="outline">draft</Badge>{/if}
			<a href={editHref} class="text-muted-foreground hover:text-foreground">
				{data.canEdit ? 'Edit' : 'See questions'} →
			</a>
		</div>
	</TryChecks>
{/if}

<section class="border-t py-12">
	<h2 class="text-lg font-semibold tracking-tight">Build your own checks</h2>

	{#if data.canEdit}
		<form method="POST" action="?/create" use:enhance class="mt-6 flex max-w-md gap-2">
			<Input
				name="name"
				placeholder="Name a check set, e.g. Agent-ready feature"
				required
				aria-label="Name"
			/>
			<Button type="submit">Create</Button>
		</form>
		{#if form?.error}<p class="mt-2 text-sm text-destructive">{form.error}</p>{/if}
	{/if}

	<ul class="mt-8 divide-y border-y">
		{#each data.rubrics as r (r.id)}
			{@const latest = r.draft ?? r.published}
			<li>
				<a
					href={resolve('/rubrics/[id]/v/[version]', {
						id: r.id,
						version: String((r.published ?? latest)?.version ?? 1)
					})}
					class="flex items-center justify-between py-4 hover:bg-muted/40"
				>
					<span class="font-medium">{r.name}</span>
					<span class="flex gap-2">
						{#if r.published}<Badge variant="secondary">v{r.published.version} live</Badge>{/if}
						{#if r.draft}<Badge variant="outline">v{r.draft.version} draft</Badge>{/if}
					</span>
				</a>
			</li>
		{:else}
			<li class="py-10 text-center text-sm text-muted-foreground">
				Nothing yet. Name your first one above.
			</li>
		{/each}
	</ul>
</section>
