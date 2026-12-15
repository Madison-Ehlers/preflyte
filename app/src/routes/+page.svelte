<script lang="ts">
	import { tick } from 'svelte';
	import { resolve } from '$app/paths';
	import { preflight, segments, PASS_SCORE, type Check } from '$lib/preflight';
	import { SAMPLES } from '$lib/samples';
	import type { ScoreCriteria } from '$lib/jev-types';

	let text = $state('');
	let hovered = $state<number | null>(null);
	let pinned = $state<number | null>(null);
	let ringHover = $state(false);
	let copied = $state(false);
	let textarea: HTMLTextAreaElement | undefined = $state();

	const result = $derived(preflight(text));
	const focus = $derived(hovered ?? pinned);
	const focusCheck = $derived(focus === null ? null : result.checks[focus]);
	const nextFix = $derived(
		result.checks.find((c) => !c.passed && c.question.required) ??
			result.checks.find((c) => !c.passed)
	);

	// With a card hovered, light up the text it used. Otherwise mark only the problems.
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

	async function fix(check: Check) {
		if (!textarea) return;
		if (check.scaffold) {
			text = text.replace(/\s+$/, '') + check.scaffold;
			await tick();
			grow();
			textarea.focus();
			textarea.setSelectionRange(text.length, text.length);
			return;
		}
		// Nothing to add: select the first thing to change.
		const bad = check.spans.find((s) => s.tone === 'bad');
		textarea.focus();
		if (bad) textarea.setSelectionRange(bad.start, bad.end);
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
	const kind = (c: Check) =>
		c.question.type === 'score'
			? `${(c.question.criteria as ScoreCriteria).levels.length} levels`
			: c.question.type === 'noul'
				? 'yes / no'
				: 'choice';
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
					<span class="text-4xl font-semibold tabular-nums">{result.score}</span>
					<span class="text-xs tracking-wide text-muted-foreground uppercase">
						{STATE_LABEL[result.state]}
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
							Passes at <b>{PASS_SCORE}</b>, and every <b>required</b> question must pass.
						</p>
					</div>
				{/if}
			</div>

			<div class="grid grid-cols-2 gap-2.5">
				{#each result.checks as c, i (c.question.id)}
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
							<span class="text-sm font-medium">{c.label}</span>
							<span
								class="dot size-2.5 rounded-full {result.state === 'empty'
									? 'bg-muted-foreground/30'
									: c.passed
										? 'bg-good'
										: c.question.required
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
								style="width: {pct(c.value)}"
							></span>
							<span
								class="absolute -top-1 h-3 w-px bg-foreground/60"
								style="left: {pct(c.question.threshold)}"
							></span>
						</span>
					</button>
				{/each}
			</div>

			<!-- Detail: the question behind the hovered card, or the next thing to fix -->
			<div class="min-h-40 rounded-lg border border-dashed p-4 text-sm">
				{#if focusCheck}
					{@const c = focusCheck}
					<p class="flex items-center gap-2 text-xs text-muted-foreground">
						<span class="rounded bg-muted px-1.5 py-0.5 font-mono">{kind(c)}</span>
						<span>×{c.question.weight}</span>
						<span>pass ≥ {c.question.threshold}</span>
						{#if c.question.required}<span class="text-bad">required</span>{/if}
					</p>
					<p class="mt-2 leading-snug">“{c.question.instructions}”</p>
					{#if c.question.type === 'score'}
						<ol class="mt-3 space-y-1 text-xs">
							{#each (c.question.criteria as ScoreCriteria).levels as lvl, li (li)}
								<li
									class="flex gap-2 {li === c.level && result.state !== 'empty'
										? 'text-foreground'
										: 'text-muted-foreground/60'}"
								>
									<span class="w-3 font-mono">{li + 1}</span>{lvl}
								</li>
							{/each}
						</ol>
					{/if}
					<p class="mt-3 font-mono text-xs {c.passed ? 'text-good' : 'text-muted-foreground'}">
						→ {result.state === 'empty' ? '…' : c.answer}
					</p>
				{:else if result.state === 'empty'}
					<p class="text-muted-foreground">Hover a card to see what Preflyte asks.</p>
				{:else if nextFix}
					<p class="text-muted-foreground">Next</p>
					<button class="mt-1 text-left font-medium hover:underline" onclick={() => fix(nextFix)}>
						{nextFix.hint} <span class="text-muted-foreground">↵</span>
					</button>
				{:else}
					<p class="text-good">All six questions pass.</p>
				{/if}
			</div>
		</aside>
	</div>

	<p class="relative mx-auto mt-14 max-w-5xl text-xs text-muted-foreground/70">
		Previewed in your browser with the same questions and math the server sends to JEV.
		<a href={resolve('/demo')} class="underline hover:text-foreground">Score with JEV</a>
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
