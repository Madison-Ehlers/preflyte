<script lang="ts">
	import { resolve } from '$app/paths';
	import { Runway } from '$lib/components/runway';
	import { TryChecks } from '$lib/components/try';
	import {
		labelFor,
		STARTER_CHECKS,
		type CheckDef,
		type CheckView,
		type TryState
	} from '$lib/preflight';
	import type { CheckResult } from '$lib/server/check';

	// Checks are the visitor's own for this visit: every page load starts from the three starters.
	const MAX_CHECKS = 8;
	const clone = (defs: CheckDef[]) => defs.map((d) => ({ ...d }));
	let checks = $state<CheckDef[]>(clone(STARTER_CHECKS));
	let editing = $state(false);
	let draft = $state('');

	function addCheck() {
		const question = draft.trim();
		if (!question || checks.length >= MAX_CHECKS) return;
		checks.push({
			id: crypto.randomUUID(),
			label: labelFor(question),
			question,
			weight: 1,
			threshold: 0.7,
			required: true
		});
		draft = '';
	}
	function removeCheck(i: number) {
		checks.splice(i, 1);
	}
	function resetChecks() {
		checks = clone(STARTER_CHECKS);
	}

	// The home page is public, so it scores through the public, rate-limited endpoint with the checks inline.
	async function score(text: string, live: CheckDef[], signal: AbortSignal) {
		const res = await fetch('/api/check', {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify({ text, checks: live }),
			signal
		});
		const data = (await res.json()) as CheckResult & { error?: string };
		if (!res.ok) throw new Error(data.error ?? `Scoring failed (${res.status}).`);
		return data;
	}

	const STEPS = [
		['Build your own checks', 'Plain questions your team already asks. Start from ours.'],
		['Check every flyte plan', "Each check shows the line that answers it, or what's missing."],
		['Run it from your agent', 'Your agent checks the flyte plan before it starts, not after.']
	];
	const CALL = `curl https://www.preflyte.app/api/score \\
  -H "Authorization: Bearer $PREFLYTE_KEY" \\
  -H "content-type: application/json" \\
  -d '{"title": "…", "body": "…"}'`;
	let copied = $state(false);
	async function copyCall() {
		await navigator.clipboard.writeText(CALL);
		copied = true;
		setTimeout(() => (copied = false), 1600);
	}
</script>

<svelte:head>
	<title>Preflyte · Cleared for takeoff</title>
</svelte:head>

<div class="relative isolate z-10">
	<div class="hero-copy pt-10 pb-4 text-center">
		<h1 class="text-4xl font-semibold tracking-tight sm:text-6xl">Cleared before takeoff.</h1>
		<p class="mt-3 text-muted-foreground">
			Paste a flyte plan: a ticket, prompt, task or bug. Every light is a check it has to pass
			before an agent starts.
		</p>
	</div>
	<TryChecks {checks} {score} hideDetail={editing}>
		{#snippet backdrop(r: { checks: CheckView[]; state: TryState })}
			<div class="pointer-events-none absolute inset-y-0 left-1/2 -z-10 w-screen -translate-x-1/2">
				<Runway checks={r.checks} tryState={r.state} />
			</div>
		{/snippet}
		{#if editing}
			<div class="pop-in flex flex-col gap-3 rounded-lg border p-3 text-sm">
				{#each checks as d, i (d.id)}
					<div class="flex flex-col gap-1.5 border-b pb-3 last:border-b-0">
						<div class="flex items-center gap-2">
							<input
								bind:value={d.label}
								aria-label="Label"
								class="w-full bg-transparent font-medium outline-none"
							/>
							<label class="flex items-center gap-1 text-xs text-muted-foreground">
								<input type="checkbox" bind:checked={d.required} class="accent-[var(--good)]" />
								required
							</label>
							<button
								class="px-1 text-muted-foreground hover:text-bad"
								aria-label="Remove {d.label}"
								onclick={() => removeCheck(i)}
							>
								×
							</button>
						</div>
						<textarea
							bind:value={d.question}
							rows="3"
							aria-label="Question"
							class="field-sizing-content resize-none rounded-md bg-muted/50 px-2 py-1.5 outline-none focus:bg-muted"
						></textarea>
					</div>
				{/each}
				<form
					class="flex gap-2"
					onsubmit={(e) => {
						e.preventDefault();
						addCheck();
					}}
				>
					<input
						bind:value={draft}
						placeholder="Add a check: ask a yes/no question"
						class="w-full rounded-md border bg-transparent px-2 py-1.5 outline-none focus:border-foreground/40"
					/>
					<button
						class="chip shrink-0"
						type="submit"
						disabled={!draft.trim() || checks.length >= MAX_CHECKS}
					>
						add
					</button>
				</form>
				<div class="flex justify-between text-xs">
					<button class="text-muted-foreground hover:text-foreground" onclick={resetChecks}>
						Reset to starter
					</button>
					<button class="font-medium hover:underline" onclick={() => (editing = false)}>
						Done
					</button>
				</div>
			</div>
		{:else}
			<button
				class="self-start text-sm text-muted-foreground hover:text-foreground"
				onclick={() => (editing = true)}
			>
				Build your own checks →
			</button>
		{/if}
	</TryChecks>
</div>

<section class="border-t py-20">
	<h2 class="mb-10 text-3xl font-semibold tracking-tight">Three lights to green.</h2>
	<ol class="steps relative grid gap-8 sm:grid-cols-3">
		{#each STEPS as [title, text], i (title)}
			<li>
				<span
					class="light mb-4 block size-7 rounded-full border-2 {i === 2
						? 'border-good'
						: 'border-runway'}"
				></span>
				<b class="block text-lg">{title}</b>
				<p class="text-muted-foreground">{text}</p>
			</li>
		{/each}
	</ol>
</section>

<section
	class="grid grid-cols-1 items-center gap-10 border-t py-20 md:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]"
>
	<div>
		<h2 class="mb-3 text-3xl font-semibold tracking-tight">Your agent asks Preflyte first.</h2>
		<p class="text-muted-foreground">
			Make a key on your <a href={resolve('/workspace')} class="underline">workspace page</a>.
			Before it starts, your agent sends the flyte plan and gets back each check, its answer, and
			what's missing.
		</p>
	</div>
	<div class="relative">
		<button class="chip absolute top-3 right-3 text-xs text-muted-foreground" onclick={copyCall}>
			{copied ? 'Copied' : 'Copy'}
		</button>
		<pre
			class="overflow-x-auto rounded-xl border bg-card p-5 pt-12 font-mono text-sm leading-relaxed">{CALL}</pre>
	</div>
</section>

<footer class="flex justify-between border-t py-8 text-sm text-muted-foreground">
	<span>Preflyte ✈️</span><span>Cleared for takeoff.</span>
</footer>

<style>
	.steps::before {
		content: '';
		position: absolute;
		top: 13px;
		left: 6%;
		right: 6%;
		border-top: 2px dashed color-mix(in oklch, var(--runway) 35%, transparent);
	}
	.light {
		background: var(--background);
		box-shadow: 0 0 14px currentColor;
		color: var(--runway);
	}
	.light.border-good {
		color: var(--good);
	}
	@media (max-width: 640px) {
		.steps::before {
			display: none;
		}
	}
	.pop-in {
		animation: rise 200ms ease-out;
	}
	@keyframes rise {
		from {
			opacity: 0;
			transform: translateY(8px) scale(0.98);
		}
	}
</style>
