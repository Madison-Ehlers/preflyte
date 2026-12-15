<script lang="ts">
	import { onMount, tick } from 'svelte';
	import {
		labelFor,
		segments,
		PASS_SCORE,
		STARTER_CHECKS,
		type CheckDef,
		type Span
	} from '$lib/preflight';
	import { SAMPLES } from '$lib/samples';
	import type { CheckResult } from '$lib/server/check';

	// Checks are the user's own: start from three, edit freely, kept in this browser.
	const STORE = 'preflyte.checks.v2';
	const MAX_CHECKS = 8;
	const clone = (defs: CheckDef[]) => defs.map((d) => ({ ...d }));
	let checks = $state<CheckDef[]>(clone(STARTER_CHECKS));
	let editing = $state(false);
	let draft = $state('');
	let loaded = false;

	onMount(() => {
		try {
			const saved = JSON.parse(localStorage.getItem(STORE) ?? 'null') as CheckDef[] | null;
			if (Array.isArray(saved)) checks = saved.filter((d) => typeof d?.question === 'string');
		} catch {
			// Ignore a corrupt entry and keep the starter checks.
		}
		loaded = true;
	});
	$effect(() => {
		const json = JSON.stringify(checks);
		if (loaded) localStorage.setItem(STORE, json);
	});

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
		hovered = pinned = null;
	}
	function resetChecks() {
		checks = clone(STARTER_CHECKS);
	}

	let text = $state('');
	let hovered = $state<number | null>(null);
	let pinned = $state<number | null>(null);
	let ringHover = $state(false);
	let copied = $state(false);
	let textarea: HTMLTextAreaElement | undefined = $state();

	// Scoring: JEV, through /api/check. Ask once typing pauses; drop answers to older text.
	const words = (t: string) => t.match(/[A-Za-z0-9']+/g)?.length ?? 0;
	const live = $derived(
		checks
			.filter((c) => c.question.trim())
			.map(({ id, question, weight, threshold, required }) => ({
				id,
				question,
				weight,
				threshold,
				required
			}))
	);
	const askKey = $derived(JSON.stringify({ text, checks: live }));
	let scored = $state<{ key: string; result: CheckResult } | null>(null);
	let status = $state<'idle' | 'scoring' | 'error'>('idle');
	let errorText = $state('');

	$effect(() => {
		const key = askKey;
		if (words(text) < 3 || !live.length || scored?.key === key) {
			status = 'idle';
			return;
		}
		const ctrl = new AbortController();
		const run = async () => {
			status = 'scoring';
			try {
				const res = await fetch('/api/check', {
					method: 'POST',
					headers: { 'content-type': 'application/json' },
					body: key,
					signal: ctrl.signal
				});
				const data = (await res.json()) as CheckResult & { error?: string };
				if (!res.ok) throw new Error(data.error ?? `Scoring failed (${res.status}).`);
				scored = { key, result: data };
				status = 'idle';
			} catch (e) {
				if (ctrl.signal.aborted) return;
				errorText = e instanceof Error ? e.message : String(e);
				status = 'error';
			}
		};
		const timer = setTimeout(() => void run(), 900);
		return () => {
			clearTimeout(timer);
			ctrl.abort();
		};
	});

	type View = {
		def: CheckDef;
		value: number | null;
		passed: boolean;
		answer: string;
		spans: Span[];
	};
	const empty = $derived(words(text) < 3);
	const fresh = $derived(scored?.key === askKey);
	const result = $derived.by(() => {
		const byId = new Map((scored?.result.checks ?? []).map((c) => [c.id, c]));
		let earned = 0;
		let possible = 0;
		const views: View[] = checks.map((def) => {
			const r = empty ? undefined : byId.get(def.id);
			const value = r?.value ?? null;
			earned += def.weight * (value ?? 0);
			possible += def.weight;
			return {
				def,
				value,
				passed: r?.passed ?? false,
				answer: value === null ? '…' : `${value >= 0.5 ? 'Yes' : 'No'} · ${value.toFixed(2)}`,
				spans: fresh
					? (r?.evidence ?? []).map((e) => ({ ...e, tone: r?.passed ? 'good' : 'bad' }))
					: []
			};
		});
		const has = !empty && !!scored && views.some((v) => v.value !== null);
		const score = has ? scored!.result.score : 0;
		const passed = has && fresh && scored!.result.passed;
		const state: 'empty' | 'draft' | 'close' | 'done' = !has
			? 'empty'
			: passed
				? 'done'
				: score >= 50
					? 'close'
					: 'draft';
		return {
			checks: views,
			score,
			passed,
			state,
			earned: Math.round(earned * 100) / 100,
			possible
		};
	});
	const focus = $derived(hovered ?? pinned);
	const focusCheck = $derived(focus === null ? null : (result.checks[focus] ?? null));
	const nextFix = $derived(
		result.checks.find((c) => !c.passed && c.def.required) ?? result.checks.find((c) => !c.passed)
	);

	// With a card hovered, light up the lines JEV pointed to. Otherwise mark the lines behind failing checks.
	const spans = $derived(
		focusCheck
			? focusCheck.spans
			: result.checks.flatMap((c) => c.spans.filter((s) => s.tone === 'bad'))
	);
	// One HTML string, so no template whitespace can shift the highlights out of line with the textarea.
	const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
	const mirror = $derived(
		segments(text, spans)
			.map((s) => (s.tone ? `<mark class="hl-${s.tone}">${esc(s.text)}</mark>` : esc(s.text)))
			.join('') + '&#8203;'
	);

	const STATE_LABEL = {
		empty: 'Waiting',
		draft: 'Needs work',
		close: 'Almost',
		done: 'Done'
	} as const;

	// Ring geometry
	const R = 52;
	const C = 2 * Math.PI * R;
	const passArc = (PASS_SCORE / 100) * C;

	function grow() {
		if (!textarea) return;
		textarea.style.height = 'auto';
		textarea.style.height = `${textarea.scrollHeight}px`;
	}

	async function load(sample: { title: string; body: string }) {
		text = `${sample.title}\n\n${sample.body}`;
		await tick();
		grow();
	}

	/** Start a section for a failing check at the end of the text and put the cursor there. */
	async function fix(check: View) {
		if (!textarea) return;
		text = text.replace(/\s+$/, '') + `\n\n${check.def.label}:\n- `;
		await tick();
		grow();
		textarea.focus();
		textarea.setSelectionRange(text.length, text.length);
	}

	async function copy() {
		await navigator.clipboard.writeText(text);
		copied = true;
		setTimeout(() => (copied = false), 1600);
	}

	// Mouse: a soft spotlight that follows the pointer, and cards that tilt toward it.
	let glow: HTMLDivElement | undefined = $state();
	function spotlight(e: PointerEvent) {
		glow?.style.setProperty('--mx', `${e.clientX}px`);
		glow?.style.setProperty('--my', `${e.clientY}px`);
	}
	function tilt(e: PointerEvent) {
		const el = e.currentTarget as HTMLElement;
		const r = el.getBoundingClientRect();
		const x = (e.clientX - r.left) / r.width - 0.5;
		const y = (e.clientY - r.top) / r.height - 0.5;
		el.style.transform = `perspective(600px) rotateX(${(-y * 10).toFixed(2)}deg) rotateY(${(x * 12).toFixed(2)}deg) translateZ(4px)`;
		el.style.setProperty('--gx', `${(x + 0.5) * 100}%`);
		el.style.setProperty('--gy', `${(y + 0.5) * 100}%`);
	}
	function untilt(e: PointerEvent) {
		(e.currentTarget as HTMLElement).style.transform = '';
	}

	const pct = (v: number) => `${Math.round(v * 100)}%`;
</script>

<svelte:head>
	<title>Preflyte · Consider it done</title>
</svelte:head>

<svelte:window onpointermove={spotlight} />
<div bind:this={glow} class="spotlight pointer-events-none fixed inset-0 -z-10"></div>

<div class="relative pb-16">
	<div class="relative mx-auto grid max-w-5xl gap-10 pt-6 lg:grid-cols-[1fr_20rem]">
		<!-- Prompt -->
		<section>
			<div
				class="editor relative rounded-xl border bg-card/60 backdrop-blur transition-colors {result.state ===
				'done'
					? 'border-good/60'
					: ''}"
			>
				<div class="grid">
					<!-- eslint-disable-next-line svelte/no-at-html-tags -- built from escaped text only -->
					<div aria-hidden="true" class="mirror col-start-1 row-start-1">{@html mirror}</div>
					<textarea
						bind:this={textarea}
						bind:value={text}
						oninput={grow}
						placeholder="What do you want done?"
						spellcheck="false"
						class="field col-start-1 row-start-1 min-h-72 resize-none bg-transparent outline-none placeholder:text-muted-foreground/60"
					></textarea>
				</div>
			</div>

			<div class="mt-3 flex items-center gap-2 text-xs text-muted-foreground">
				<span>Try</span>
				<button class="chip" onclick={() => load(SAMPLES.vague)}>vague</button>
				<button class="chip" onclick={() => load(SAMPLES.strong)}>ready</button>
				{#if text}
					<button
						class="chip ml-auto"
						onclick={() => {
							text = '';
							void tick().then(grow);
						}}
					>
						clear
					</button>
				{/if}
			</div>

			<!-- Done -->
			{#if result.state === 'done'}
				<div
					class="done mt-8 flex flex-wrap items-center justify-between gap-4 rounded-xl border border-good/40 bg-good/10 px-6 py-5"
				>
					<p class="text-2xl font-semibold tracking-tight sm:text-3xl">
						Consider it done <span class="thumb inline-block">👍</span>
					</p>
					<button
						class="rounded-md bg-good px-4 py-2 text-sm font-medium text-black hover:brightness-110"
						onclick={copy}
					>
						{copied ? 'Copied' : 'Copy prompt'}
					</button>
				</div>
			{/if}
		</section>

		<!-- Score -->
		<aside class="flex flex-col gap-6">
			<!-- svelte-ignore a11y_no_static_element_interactions -->
			<div
				class="relative mx-auto"
				onpointerenter={() => (ringHover = true)}
				onpointerleave={() => (ringHover = false)}
			>
				<svg viewBox="0 0 120 120" class="size-44 -rotate-90">
					<circle cx="60" cy="60" r={R} class="fill-none stroke-muted" stroke-width="8" />
					<!-- pass mark -->
					<circle
						cx="60"
						cy="60"
						r={R}
						class="fill-none stroke-foreground/30"
						stroke-width="10"
						stroke-dasharray="1.2 {C}"
						stroke-dashoffset={-passArc}
					/>
					<circle
						cx="60"
						cy="60"
						r={R}
						class="fill-none ring {result.state === 'done'
							? 'stroke-good'
							: result.state === 'close'
								? 'stroke-amber-400'
								: 'stroke-bad'}"
						stroke-width="8"
						stroke-linecap="round"
						stroke-dasharray="{(result.score / 100) * C} {C}"
					/>
				</svg>
				<div class="absolute inset-0 flex flex-col items-center justify-center">
					<span
						class="text-4xl font-semibold tabular-nums transition-opacity {fresh ||
						result.state === 'empty'
							? ''
							: 'opacity-40'}"
					>
						{result.score}
					</span>
					<span class="text-xs tracking-wide text-muted-foreground uppercase">
						{status === 'scoring' ? 'Scoring…' : STATE_LABEL[result.state]}
					</span>
				</div>
				{#if ringHover}
					<div
						class="pop absolute top-full left-1/2 z-10 mt-2 w-64 -translate-x-1/2 rounded-lg border bg-popover p-3 text-xs shadow-xl"
					>
						<p class="font-mono text-muted-foreground">
							Σ weight × answer = {result.earned} / {result.possible}
						</p>
						<p class="mt-1">
							Passes at <b>{PASS_SCORE}</b>, and every <b>required</b> check must pass.
						</p>
					</div>
				{/if}
			</div>

			<div class="grid gap-2">
				{#each result.checks as c, i (c.def.id)}
					<button
						class="card group relative overflow-hidden rounded-lg border bg-card/70 p-3 text-left transition-[transform,border-color] duration-150 ease-out
							{focus === i ? 'border-foreground/40' : ''}"
						onpointermove={tilt}
						onpointerenter={() => (hovered = i)}
						onpointerleave={(e) => {
							untilt(e);
							hovered = null;
						}}
						onfocus={() => (pinned = i)}
						onblur={() => (pinned = null)}
						onclick={() => !c.passed && fix(c)}
					>
						<span class="flex items-center justify-between gap-2">
							<span class="text-sm font-medium">{c.def.label}</span>
							<span
								class="dot size-2.5 rounded-full {result.state === 'empty'
									? 'bg-muted-foreground/30'
									: c.passed
										? 'bg-good'
										: c.def.required
											? 'bg-bad'
											: 'bg-amber-400'}"
							></span>
						</span>
						<!-- answer vs threshold -->
						<span class="relative mt-2.5 block h-1 rounded-full bg-muted">
							<span
								class="bar absolute inset-y-0 left-0 rounded-full {c.passed
									? 'bg-good'
									: 'bg-foreground/50'}"
								style="width: {pct(c.value ?? 0)}"
							></span>
							<span
								class="absolute -top-1 h-3 w-px bg-foreground/60"
								style="left: {pct(c.def.threshold)}"
							></span>
						</span>
					</button>
				{/each}
			</div>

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
				<!-- Detail: the question behind the hovered card, or the next thing to fix -->
				<div class="min-h-36 rounded-lg border border-dashed p-4 text-sm">
					{#if focusCheck}
						{@const c = focusCheck}
						<p class="flex items-center gap-2 text-xs text-muted-foreground">
							<span class="rounded bg-muted px-1.5 py-0.5 font-mono">yes / no</span>
							<span>×{c.def.weight}</span>
							<span>pass ≥ {c.def.threshold}</span>
							{#if c.def.required}<span class="text-bad">required</span>{/if}
						</p>
						<p class="mt-2 leading-snug">“{c.def.question}”</p>
						{#if c.spans.length}
							<p class="mt-2 text-xs text-muted-foreground">
								Based on {c.spans.length === 1
									? 'the highlighted line'
									: `${c.spans.length} highlighted lines`}
							</p>
						{/if}
						<p class="mt-3 font-mono text-xs {c.passed ? 'text-good' : 'text-muted-foreground'}">
							→ {result.state === 'empty' ? '…' : c.answer}
						</p>
					{:else if status === 'error'}
						<p class="text-bad">{errorText}</p>
					{:else if !checks.length}
						<p class="text-muted-foreground">No checks yet.</p>
					{:else if result.state === 'empty'}
						<p class="text-muted-foreground">Hover a check to see what Preflyte asks.</p>
					{:else if nextFix}
						<p class="text-muted-foreground">Next</p>
						<button class="mt-1 text-left font-medium hover:underline" onclick={() => fix(nextFix)}>
							Add what answers “{nextFix.def.label}” <span class="text-muted-foreground">↵</span>
						</button>
					{:else}
						<p class="text-good">Every check passes.</p>
					{/if}
				</div>
				<button
					class="self-start text-sm text-muted-foreground hover:text-foreground"
					onclick={() => (editing = true)}
				>
					Build your own checks →
				</button>
			{/if}
		</aside>
	</div>

	<p class="relative mx-auto mt-14 max-w-5xl text-xs text-muted-foreground/70">
		Your checks are saved in this browser.
	</p>
</div>

<style>
	.spotlight {
		background: radial-gradient(
			600px circle at var(--mx, 70%) var(--my, 20%),
			color-mix(in oklch, var(--good) 9%, transparent),
			transparent 60%
		);
	}
	.mirror,
	.field {
		padding: 1.25rem 1.5rem;
		font: inherit;
		font-size: 1rem;
		line-height: 1.7;
		white-space: pre-wrap;
		overflow-wrap: anywhere;
		letter-spacing: normal;
	}
	.mirror {
		color: transparent;
		pointer-events: none;
	}
	.mirror :global(mark) {
		color: transparent;
		border-radius: 3px;
		transition: background-color 150ms;
	}
	:global(.hl-good) {
		background: color-mix(in oklch, var(--good) 22%, transparent);
	}
	:global(.hl-bad) {
		background: transparent;
		box-shadow: inset 0 -2px 0 var(--bad);
	}
	.card::before {
		content: '';
		position: absolute;
		inset: 0;
		background: radial-gradient(
			160px circle at var(--gx, 50%) var(--gy, 50%),
			rgb(255 255 255 / 0.07),
			transparent 70%
		);
		opacity: 0;
		transition: opacity 150ms;
		pointer-events: none;
	}
	.card:hover::before {
		opacity: 1;
	}
	.ring,
	.bar {
		transition:
			stroke-dasharray 500ms cubic-bezier(0.2, 0.8, 0.2, 1),
			width 400ms cubic-bezier(0.2, 0.8, 0.2, 1),
			stroke 300ms;
	}
	.chip {
		border-radius: 999px;
		border: 1px solid var(--border);
		padding: 0.125rem 0.625rem;
	}
	.chip:hover {
		color: var(--foreground);
		border-color: color-mix(in oklch, var(--foreground) 30%, transparent);
	}
	.pop {
		animation: pop 120ms ease-out;
	}
	.pop-in {
		animation: rise 200ms ease-out;
	}
	.done {
		animation: rise 400ms cubic-bezier(0.2, 0.8, 0.2, 1);
	}
	.thumb {
		animation: thumb 700ms cubic-bezier(0.3, 1.6, 0.5, 1) 150ms both;
		transform-origin: 60% 80%;
	}
	@keyframes pop {
		from {
			opacity: 0;
			transform: translate(-50%, -4px);
		}
	}
	@keyframes rise {
		from {
			opacity: 0;
			transform: translateY(8px) scale(0.98);
		}
	}
	@keyframes thumb {
		0% {
			transform: scale(0) rotate(-30deg);
		}
		60% {
			transform: scale(1.3) rotate(10deg);
		}
		100% {
			transform: scale(1) rotate(0);
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.done,
		.thumb,
		.pop {
			animation: none;
		}
	}
</style>
