<script lang="ts">
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import { Badge } from '$lib/components/ui/badge';
	import { Button } from '$lib/components/ui/button';
	import { Input } from '$lib/components/ui/input';
	import { Label } from '$lib/components/ui/label';
	import { Textarea } from '$lib/components/ui/textarea';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	let rubricId = $state('');
	let kind = $state('issue');
	let title = $state('');
	let body = $state('');
	let parentTitle = $state('');
	let parentBody = $state('');
	let scoring = $state(false);

	// Pick the demo definition of done by default, or the only one there is.
	$effect(() => {
		if (!rubricId && data.rubrics.length) rubricId = data.rubrics[0].id;
	});
	// After "Add the demo definition of done", switch to it.
	$effect(() => {
		if (form && 'seeded' in form && form.seeded) rubricId = form.seeded;
	});

	function load(sample: (typeof data.samples)[keyof typeof data.samples]) {
		kind = sample.kind;
		title = sample.title;
		body = sample.body;
	}

	const pct = (v: number | null) => (v === null ? '–' : `${Math.round(v * 100)}%`);
	const labelFor = (key: string) => key.replaceAll('_', ' ');
	const result = $derived(form && 'result' in form ? form.result : null);
	const preview = $derived(form && 'preview' in form ? form.preview : null);
	const error = $derived(form && 'error' in form ? form.error : null);
</script>

<div class="py-12">
	<h1 class="text-2xl font-semibold tracking-tight">Try it</h1>
	<p class="mt-2 max-w-xl text-sm text-muted-foreground">
		Paste a ticket and score it against a definition of done. This is the same call the API and the
		MCP server make.
	</p>

	{#if !data.hasKey}
		<p class="mt-6 max-w-xl rounded-md border border-amber-500/40 bg-amber-500/10 p-3 text-sm">
			<strong>No JEV key configured.</strong> Scoring is off, but you can still see the request we
			would send. Add <code>JEV_API_KEY</code> to <code>app/.env</code>, run
			<code>npm run jev:check</code>, and restart the server.
		</p>
	{/if}

	{#if !data.rubrics.length}
		<div class="mt-10 max-w-xl rounded-md border p-6">
			<p class="font-medium">You don't have a published definition of done yet.</p>
			<p class="mt-1 text-sm text-muted-foreground">
				Create a ready-made one from the question library (six questions, pass at 70), or
				<a href={resolve('/rubrics')} class="underline">build your own</a>.
			</p>
			<form method="POST" action="?/seed" use:enhance class="mt-4">
				<Button type="submit">Create the demo definition of done</Button>
			</form>
		</div>
	{:else}
		<div class="mt-10 grid gap-10 lg:grid-cols-2">
			<form
				method="POST"
				action="?/score"
				use:enhance={() => {
					scoring = true;
					return async ({ update }) => {
						await update({ reset: false });
						scoring = false;
					};
				}}
				class="space-y-5"
			>
				<div class="flex flex-wrap items-center gap-2">
					<span class="text-sm text-muted-foreground">Start from</span>
					<Button
						type="button"
						variant="outline"
						size="sm"
						onclick={() => load(data.samples.strong)}
					>
						A strong ticket
					</Button>
					<Button
						type="button"
						variant="outline"
						size="sm"
						onclick={() => load(data.samples.vague)}
					>
						A vague ticket
					</Button>
				</div>

				<div class="grid gap-4 sm:grid-cols-[1fr_9rem]">
					<div class="space-y-2">
						<Label for="rubricId">Definition of done</Label>
						<select
							id="rubricId"
							name="rubricId"
							bind:value={rubricId}
							class="h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm shadow-xs"
						>
							{#each data.rubrics as r (r.id)}
								<option value={r.id}>{r.name} (v{r.version})</option>
							{/each}
						</select>
						{#if !data.hasDemo}
							<button
								type="submit"
								formaction="?/seed"
								formnovalidate
								class="text-xs text-muted-foreground underline"
							>
								Add the demo definition of done
							</button>
						{/if}
					</div>
					<div class="space-y-2">
						<Label for="kind">Kind</Label>
						<select
							id="kind"
							name="kind"
							bind:value={kind}
							class="h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm shadow-xs"
						>
							<option value="issue">issue</option>
							<option value="subtask">subtask</option>
							<option value="epic">epic</option>
							<option value="milestone">milestone</option>
						</select>
					</div>
				</div>

				<div class="space-y-2">
					<Label for="title">Title</Label>
					<Input
						id="title"
						name="title"
						bind:value={title}
						placeholder="Add an Export CSV button"
					/>
				</div>
				<div class="space-y-2">
					<Label for="body">Description</Label>
					<Textarea
						id="body"
						name="body"
						bind:value={body}
						rows={10}
						placeholder="Paste the ticket body, acceptance criteria and all."
					/>
				</div>

				<details class="text-sm">
					<summary class="cursor-pointer text-muted-foreground">
						Add a parent epic (optional)
					</summary>
					<div class="mt-3 space-y-3">
						<Input name="parentTitle" bind:value={parentTitle} placeholder="Parent title" />
						<Textarea
							name="parentBody"
							bind:value={parentBody}
							rows={4}
							placeholder="Parent description"
						/>
					</div>
				</details>

				<Button type="submit" disabled={scoring || !title.trim()}>
					{scoring ? 'Scoring…' : 'Score it'}
				</Button>
			</form>

			<div aria-live="polite">
				{#if error}
					<p class="text-sm text-destructive">{error}</p>
				{/if}
				{#if preview}
					<pre
						class="mt-3 max-h-96 overflow-auto rounded-md border bg-muted/40 p-3 text-xs">{preview}</pre>
				{/if}

				{#if result}
					<div class="flex items-baseline gap-3">
						<span class="text-5xl font-semibold tracking-tight">{result.score}</span>
						<span class="text-sm text-muted-foreground">/ 100, pass at {result.passScore}</span>
						<Badge variant={result.passed ? 'secondary' : 'destructive'}>
							{result.passed ? 'Ready to start' : 'Not ready'}
						</Badge>
					</div>
					<p class="mt-1 text-xs text-muted-foreground">
						Rubric v{result.rubricVersion} · {result.jevModel}
					</p>
					<ul class="mt-6 divide-y border-y">
						{#each result.rows as row (row.key)}
							<li class="py-3">
								<div class="flex items-center justify-between gap-3">
									<span class="text-sm font-medium capitalize">{labelFor(row.key)}</span>
									<span class="flex items-center gap-2">
										{#if row.required}<Badge variant="outline">required</Badge>{/if}
										<Badge variant={row.passed ? 'secondary' : 'destructive'}>
											{row.passed ? 'pass' : 'fail'}
										</Badge>
									</span>
								</div>
								<div class="mt-2 h-1.5 w-full rounded-full bg-muted">
									<div
										class="h-full rounded-full {row.passed ? 'bg-primary' : 'bg-destructive'}"
										style="width: {Math.round((row.value ?? 0) * 100)}%"
									></div>
								</div>
								<p class="mt-1.5 text-xs text-muted-foreground">
									{pct(row.value)} (needs {pct(row.threshold)}){row.confidence !== null
										? ` · confidence ${pct(row.confidence)}`
										: ''} · weight {row.weight}
								</p>
								<p class="mt-1 text-xs text-muted-foreground">{row.instructions}</p>
							</li>
						{/each}
					</ul>
				{:else if !error && !preview}
					<p class="text-sm text-muted-foreground">
						Results appear here. Try the strong and the vague example to see the difference.
					</p>
				{/if}
			</div>
		</div>
	{/if}
</div>
