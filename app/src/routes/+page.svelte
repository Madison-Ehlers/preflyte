<script lang="ts">
	import { TryChecks } from '$lib/components/try';
	import { labelFor, STARTER_CHECKS, type CheckDef } from '$lib/preflight';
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
</script>

<svelte:head>
	<title>Preflyte · Consider it done</title>
</svelte:head>

<TryChecks {checks} {score} hideDetail={editing}>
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

<style>
	.chip {
		border-radius: 999px;
		border: 1px solid var(--border);
		padding: 0.125rem 0.625rem;
	}
	.chip:hover {
		color: var(--foreground);
		border-color: color-mix(in oklch, var(--foreground) 30%, transparent);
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
