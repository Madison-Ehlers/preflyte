<script lang="ts">
	// The live try-it: a prompt box scored against a set of checks as you type, with a ring, a card per check
	// (hover to see the question and the lines it rests on) and "Cleared for takeoff ✈️" when it passes. Used by
	// the home page (the visitor's own checks) and the checks page (a workspace check set).
	import { tick, type Snippet } from 'svelte';
	import { PASS_SCORE, segments, summarize, type CheckDef, type CheckView } from '$lib/preflight';
	import { pick, READY, VAGUE } from '$lib/samples';
	import type { CheckResult } from '$lib/server/check';

	type Props = {
		checks: CheckDef[];
		/** Score the text against the checks on the server. Throw an Error with a message the person can read. */
		score: (text: string, checks: CheckDef[], signal: AbortSignal) => Promise<CheckResult>;
		passScore?: number;
		/** Hide the detail panel, e.g. while the checks are being edited below it. */
		hideDetail?: boolean;
		/** Under the cards: a way to edit or pick the checks. */
		children?: Snippet;
		/** Drawn outside the panel, behind it, from the live result (e.g. the home page's runway). */
		backdrop?: Snippet<[ReturnType<typeof summarize>]>;
	};
	let {
		checks,
		score,
		passScore = PASS_SCORE,
		hideDetail = false,
		children,
		backdrop
	}: Props = $props();

	let text = $state('');
	let hovered = $state<string | null>(null);
	let pinned = $state<string | null>(null);
	let ringHover = $state(false);
	let copied = $state(false);
	let textarea: HTMLTextAreaElement | undefined = $state();

	// Ask once typing pauses; drop answers to older text or older checks.
	const words = (t: string) => t.match(/[A-Za-z0-9']+/g)?.length ?? 0;
	const live = $derived(checks.filter((c) => c.question.trim()));
	const askKey = $derived(
		JSON.stringify({
			text,
			checks: live.map(({ id, question, weight, threshold, required }) => ({
				id,
				question,
				weight,
				threshold,
				required
			}))
		})
	);
	let scored = $state.raw<{ key: string; result: CheckResult } | null>(null);
	let status = $state<'idle' | 'scoring' | 'error'>('idle');
	let errorText = $state('');

	$effect(() => {
		const key = askKey;
		const ask = { text, checks: live };
		if (words(ask.text) < 3 || !ask.checks.length || scored?.key === key) {
			status = 'idle';
			return;
		}
		const ctrl = new AbortController();
		const run = async () => {
			status = 'scoring';
			try {
				scored = { key, result: await score(ask.text, ask.checks, ctrl.signal) };
				status = 'idle';
			} catch (e) {
				if (ctrl.signal.aborted) return;
				errorText = e instanceof Error ? e.message : String(e);
				status = 'error';
			}
		};
		const timer = setTimeout(() => void run(), 200);
		return () => {
			clearTimeout(timer);
			ctrl.abort();
		};
	});

	const empty = $derived(words(text) < 3);
	const fresh = $derived(scored?.key === askKey);
	const scoredView = $derived(summarize(checks, scored?.result ?? null, { empty, fresh }));
	// Lines added from a tip carry [guesses]; a plan can't clear for takeoff until they are filled in.
	const guessesLeft = $derived(scoredView.state === 'done' && /\[[^\]\n]+\]/.test(text));
	const result = $derived(
		guessesLeft ? { ...scoredView, state: 'close' as const, passed: false } : scoredView
	);
	const focusId = $derived(hovered ?? pinned);
	const focusCheck = $derived(result.checks.find((c) => c.def.id === focusId) ?? null);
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
	const TYPE_LABEL = { noul: 'yes / no', score: 'scale', choice: 'choice' } as const;

	// Ring geometry
	const R = 52;
	const C = 2 * Math.PI * R;
	const passArc = $derived((passScore / 100) * C);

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
	async function fix(check: CheckView) {
		if (!textarea) return;
		text = text.replace(/\s+$/, '') + `\n\n${check.def.label}:\n- `;
		await tick();
		grow();
		textarea.focus();
		textarea.setSelectionRange(text.length, text.length);
	}

	// Tips for the failing checks, asked for on their own once a score settles (POST /api/tip): what each
	// check looks for, how this plan can pass it, and lines the person can choose to add. The last tips stay up
	// while newer ones load.
	type TipView = { wants: string; tip: string; add: string };
	let tips = $state.raw<{ key: string; byId: Record<string, TipView> } | null>(null);
	let tipStatus = $state<'idle' | 'loading' | 'error'>('idle');
	let tipError = $state('');
	const failing = $derived(
		fresh && result.state !== 'empty' ? result.checks.filter((c) => !c.passed) : []
	);
	const tipKey = $derived(
		JSON.stringify({ text, checks: failing.map((c) => [c.def.id, c.def.question]) })
	);
	const tipOf = (c: CheckView) => (c.passed ? null : (tips?.byId[c.def.id] ?? null));
	/** The tips on screen were made for an older version of the plan. */
	const tipsStale = $derived(!!tips && tips.key !== tipKey);

	$effect(() => {
		const key = tipKey;
		const ask = { text, checks: failing };
		if (!ask.checks.length || tips?.key === key) return;
		const ctrl = new AbortController();
		const run = async () => {
			tipStatus = 'loading';
			try {
				const res = await fetch('/api/tip', {
					method: 'POST',
					headers: { 'content-type': 'application/json' },
					signal: ctrl.signal,
					body: JSON.stringify({
						text: ask.text,
						checks: ask.checks.map((c) => ({
							id: c.def.id,
							label: c.def.label,
							question: c.def.question
						}))
					})
				});
				const body = (await res.json().catch(() => ({}))) as {
					tips?: (TipView & { id: string })[];
					error?: string;
				};
				if (!res.ok || !body.tips) throw new Error(body.error ?? "Couldn't get tips.");
				tips = { key, byId: Object.fromEntries(body.tips.map((t) => [t.id, t])) };
				tipStatus = 'idle';
			} catch (e) {
				if (ctrl.signal.aborted) return;
				tipError = e instanceof Error ? e.message : "Couldn't get tips.";
				tipStatus = 'error';
				tips = null;
			}
		};
		const timer = setTimeout(() => void run(), 600);
		return () => {
			clearTimeout(timer);
			ctrl.abort();
			if (tipStatus === 'loading') tipStatus = 'idle';
		};
	});

	/** Add a tip's suggested lines under a heading for the check, and select the first [guess] to confirm. */
	async function applyTip(check: CheckView, add: string) {
		sheet?.close();
		if (!textarea) return;
		const at = text.replace(/\s+$/, '').length;
		const lines = `\n\n${check.def.label}:\n${add}`;
		// Insert as an edit, so Ctrl+Z takes the lines back out. execCommand fires the input event bind:value reads.
		textarea.focus();
		textarea.setSelectionRange(at, text.length);
		if (!document.execCommand('insertText', false, lines)) text = text.slice(0, at) + lines;
		await tick();
		grow();
		const m = /\[[^\]]+\]/.exec(text.slice(at));
		if (m) textarea.setSelectionRange(at + m.index, at + m.index + m[0].length);
		else textarea.setSelectionRange(text.length, text.length);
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

	// Phones: a bar with the score rides above the keyboard while the panel is on screen, and opens a sheet
	// with each check. The visual viewport shrinks when the keyboard opens; `kbd` lifts the bar by that much.
	let panel: HTMLDivElement | undefined = $state();
	let sheet: HTMLDialogElement | undefined = $state();
	let inView = $state(false);
	let kbd = $state(0);
	let open = $state<string | null>(null);

	$effect(() => {
		if (!panel) return;
		const io = new IntersectionObserver(([e]) => (inView = e.isIntersecting));
		io.observe(panel);
		return () => io.disconnect();
	});
	$effect(() => {
		const vv = window.visualViewport;
		if (!vv) return;
		const on = () => (kbd = Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop)));
		vv.addEventListener('resize', on);
		vv.addEventListener('scroll', on);
		return () => {
			vv.removeEventListener('resize', on);
			vv.removeEventListener('scroll', on);
		};
	});

	function openSheet() {
		open = nextFix?.def.id ?? result.checks[0]?.def.id ?? null;
		sheet?.showModal();
	}
	async function addLine(check: CheckView) {
		sheet?.close();
		await tick();
		await fix(check);
	}

	const tone = (c: CheckView) =>
		result.state === 'empty'
			? 'bg-muted-foreground/30'
			: c.passed
				? 'bg-good'
				: c.def.required
					? 'bg-bad'
					: 'bg-amber';
	const ringStroke = $derived(
		result.state === 'done'
			? 'stroke-good'
			: result.state === 'close'
				? 'stroke-amber'
				: 'stroke-bad'
	);
</script>

{#snippet tipBlock(c: CheckView, primary: boolean)}
	{@const t = tipOf(c)}
	{#if t}
		<div class="flex flex-col gap-2 transition-opacity {tipsStale ? 'opacity-50' : ''}">
			<p class="text-xs text-muted-foreground">
				Looks for: {t.wants}{#if tipsStale}<span> · Updating…</span>{/if}
			</p>
			<p class="leading-snug">{t.tip}</p>
			{#if t.add}
				<p
					class="rounded-md bg-muted/60 px-2.5 py-2 text-sm leading-relaxed whitespace-pre-wrap text-foreground/80"
				>
					{t.add}
				</p>
				<button
					class={primary
						? 'h-11 rounded-lg bg-primary font-semibold text-primary-foreground'
						: 'h-8 self-start rounded-md border bg-muted/40 px-3 text-sm font-medium hover:bg-muted'}
					onclick={() => applyTip(c, t.add)}
				>
					Add these lines
				</button>
			{/if}
		</div>
	{:else if tipStatus === 'loading'}
		<p class="text-xs text-muted-foreground">Reading your flyte plan…</p>
	{:else if tipStatus === 'error'}
		<p class="text-xs text-bad">{tipError}</p>
	{/if}
{/snippet}

{#snippet miniRing(size: string)}
	<span class="relative grid shrink-0 place-items-center {size}">
		<svg viewBox="0 0 120 120" class="absolute inset-0 -rotate-90">
			<circle cx="60" cy="60" r={R} class="fill-none stroke-muted" stroke-width="12" />
			<circle
				cx="60"
				cy="60"
				r={R}
				class="fill-none ring {ringStroke}"
				stroke-width="12"
				stroke-linecap="round"
				stroke-dasharray="{(result.score / 100) * C} {C}"
			/>
		</svg>
		<span
			class="text-sm font-semibold tabular-nums {fresh || result.state === 'empty'
				? ''
				: 'opacity-40'}"
		>
			{result.score}
		</span>
	</span>
{/snippet}

{#snippet lights()}
	<span class="flex flex-wrap gap-x-3 gap-y-1 text-xs">
		{#each result.checks as c (c.def.id)}
			<span class="flex items-center gap-1.5">
				<span class="size-2 rounded-full {tone(c)}"></span>{c.def.label}
			</span>
		{/each}
	</span>
{/snippet}

<svelte:window onpointermove={spotlight} />
<div bind:this={glow} class="spotlight pointer-events-none fixed inset-0 -z-10"></div>
{@render backdrop?.(result)}

<div bind:this={panel} class="relative pb-16 max-lg:pb-28">
	<div class="relative mx-auto grid max-w-5xl gap-10 pt-6 lg:grid-cols-[1fr_20rem]">
		<!-- Flyte plan -->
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
						aria-label="Flyte plan"
						spellcheck="false"
						class="field col-start-1 row-start-1 min-h-72 resize-none bg-transparent outline-none placeholder:text-muted-foreground/60"
					></textarea>
				</div>
			</div>

			<div class="mt-3 flex items-center gap-2 text-xs text-muted-foreground">
				<span>Try</span>
				<button class="chip" onclick={() => load(pick(VAGUE, text.split('\n')[0]))}>vague</button>
				<button class="chip" onclick={() => load(pick(READY, text.split('\n')[0]))}>ready</button>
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
					class="done mt-8 flex flex-wrap items-center justify-between gap-4 rounded-xl border border-good/40 bg-good/10 px-6 py-5 max-lg:hidden"
				>
					<p class="text-2xl font-semibold tracking-tight sm:text-3xl">
						Cleared for takeoff <span class="plane inline-block">✈️</span>
					</p>
					<button
						class="rounded-md bg-good px-4 py-2 text-sm font-medium text-black hover:brightness-110"
						onclick={copy}
					>
						{copied ? 'Copied' : 'Copy flyte plan'}
					</button>
				</div>
			{/if}
		</section>

		<!-- Score -->
		<aside class="flex flex-col gap-6">
			<!-- svelte-ignore a11y_no_static_element_interactions -->
			<div
				class="relative mx-auto max-lg:hidden"
				onpointerenter={(e) => e.pointerType === 'mouse' && (ringHover = true)}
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
								? 'stroke-amber'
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
							Passes at <b>{passScore}</b>, and every <b>required</b> check must pass.
						</p>
					</div>
				{/if}
			</div>

			<div class="grid gap-2 max-lg:hidden">
				{#each result.checks as c (c.def.id)}
					<button
						class="card group relative overflow-hidden rounded-lg border bg-card/90 p-3 text-left backdrop-blur transition-[transform,border-color] duration-150 ease-out
							{focusId === c.def.id ? 'border-foreground/40' : ''}"
						onpointermove={tilt}
						onpointerenter={(e) => e.pointerType === 'mouse' && (hovered = c.def.id)}
						onpointerleave={(e) => {
							untilt(e);
							hovered = null;
						}}
						onfocus={() => (pinned = c.def.id)}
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
											: 'bg-amber'}"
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

			{#if !hideDetail}
				<!-- Detail: the question behind the hovered card, or the next thing to fix -->
				<div
					class="min-h-36 rounded-lg border border-dashed bg-background/70 p-4 text-sm backdrop-blur max-lg:hidden"
				>
					{#if focusCheck}
						{@const c = focusCheck}
						<p class="flex items-center gap-2 text-xs text-muted-foreground">
							<span class="rounded bg-muted px-1.5 py-0.5 font-mono">
								{TYPE_LABEL[c.def.type ?? 'noul']}
							</span>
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
						{#if result.state !== 'empty' && !c.passed}
							<div class="mt-3 border-t pt-3">{@render tipBlock(c, false)}</div>
						{/if}
					{:else if status === 'error'}
						<p class="text-bad">{errorText}</p>
					{:else if !checks.length}
						<p class="text-muted-foreground">No checks yet.</p>
					{:else if result.state === 'empty'}
						<p class="text-muted-foreground">Hover a check to see what Preflyte asks.</p>
					{:else if nextFix}
						<p class="text-xs tracking-wide text-muted-foreground uppercase">How to pass</p>
						<div class="mt-3 flex flex-col gap-4">
							{#each [...result.checks]
								.filter((c) => !c.passed)
								.sort((x, y) => Number(y.def.required) - Number(x.def.required)) as c (c.def.id)}
								<div>
									<p class="mb-1.5 flex items-center gap-2 font-medium">
										<span class="size-2 rounded-full {tone(c)}"></span>{c.def.label}
									</p>
									{@render tipBlock(c, false)}
								</div>
							{/each}
						</div>
					{:else}
						{#if guessesLeft}
							<p>Fill in the [guesses] to clear for takeoff.</p>
						{:else}
							<p class="text-good">Every check passes.</p>
						{/if}
					{/if}
				</div>
			{/if}
			{@render children?.()}
		</aside>
	</div>
</div>

<!-- Phones: the cockpit bar, and the sheet it opens -->
{#if inView}
	<div
		class="cockpit fixed inset-x-3 z-30 lg:hidden"
		style="bottom: calc({kbd}px + 0.75rem + env(safe-area-inset-bottom))"
	>
		<div
			class="rounded-2xl border bg-popover/95 shadow-2xl backdrop-blur {result.state === 'done'
				? 'border-good/50 bg-good/10'
				: ''}"
		>
			<button class="flex w-full items-center gap-3 p-3 text-left" onclick={openSheet}>
				{@render miniRing('size-11')}
				<span class="flex min-w-0 flex-1 flex-col gap-1">
					{#if result.state === 'done'}
						<span class="text-lg font-semibold tracking-tight">Cleared for takeoff ✈️</span>
					{:else}
						<span class="text-xs text-muted-foreground">
							{status === 'scoring' ? 'Scoring…' : STATE_LABEL[result.state]}
							{#if guessesLeft}
								<span class="text-foreground"> · Fill in the [guesses]</span>
							{:else if result.state !== 'empty' && result.checks.some(tipOf)}
								<span class="text-foreground"> · Tap for tips</span>
							{:else if tipStatus === 'loading'}
								<span> · Getting tips…</span>
							{/if}
						</span>
					{/if}
					{@render lights()}
				</span>
				<span class="sr-only">Show checks</span>
				<svg
					viewBox="0 0 24 24"
					class="size-5 shrink-0 fill-none stroke-muted-foreground"
					stroke-width="2"
					stroke-linecap="round"
					aria-hidden="true"
				>
					<path d="M6 15l6-6 6 6" />
				</svg>
			</button>
			{#if result.state === 'done'}
				<div class="px-3 pb-3">
					<button
						class="h-11 w-full rounded-lg bg-good text-sm font-semibold text-black"
						onclick={copy}
					>
						{copied ? 'Copied' : 'Copy flyte plan'}
					</button>
				</div>
			{/if}
		</div>
	</div>
{/if}

<dialog
	bind:this={sheet}
	aria-label="Checks"
	class="sheet m-0 mt-auto max-h-[85svh] w-full max-w-none rounded-t-2xl border-t bg-popover p-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] text-foreground backdrop:bg-black/60 lg:hidden"
	onclick={(e) => e.target === sheet && sheet?.close()}
>
	<div class="mx-auto mb-4 h-1.5 w-10 rounded-full bg-muted"></div>
	<div class="flex items-center gap-3">
		{@render miniRing('size-14')}
		<div>
			<p class="text-lg font-semibold">
				{result.state === 'done' ? 'Cleared for takeoff ✈️' : STATE_LABEL[result.state]}
			</p>
			<p class="text-xs text-muted-foreground">
				Passes at {passScore}, and every required check must pass.
			</p>
		</div>
	</div>
	<div class="mt-4 grid gap-2">
		{#each result.checks as c (c.def.id)}
			<div
				class="rounded-xl border bg-card {open === c.def.id && !c.passed && result.state !== 'empty'
					? 'border-bad/60'
					: ''}"
			>
				<button
					class="flex h-14 w-full items-center justify-between gap-2 px-3.5 text-left"
					aria-expanded={open === c.def.id}
					onclick={() => (open = open === c.def.id ? null : c.def.id)}
				>
					<span class="flex items-center gap-2.5 font-medium">
						<span class="size-2.5 rounded-full {tone(c)}"></span>{c.def.label}
					</span>
					<span class="text-xs text-muted-foreground">
						{result.state === 'empty' ? '' : c.passed ? 'Passes' : 'Not yet'}
					</span>
				</button>
				{#if open === c.def.id}
					<div class="flex flex-col gap-3 px-3.5 pb-3.5 text-sm">
						<p class="leading-snug text-muted-foreground">“{c.def.question}”</p>
						{#if result.state !== 'empty'}
							<p class="text-xs text-muted-foreground">
								{c.def.required ? 'Required · ' : ''}passes at {c.def.threshold} · now {c.answer}
							</p>
						{/if}
						{#if result.state !== 'empty' && !c.passed}
							{@render tipBlock(c, true)}
							{#if !tipOf(c)?.add}
								<button class="h-11 rounded-lg border font-semibold" onclick={() => addLine(c)}>
									Add a line for it
								</button>
							{/if}
						{/if}
					</div>
				{/if}
			</div>
		{/each}
	</div>
	{#if status === 'error'}
		<p class="mt-3 text-sm text-bad">{errorText}</p>
	{/if}
</dialog>

<style>
	.spotlight {
		background: radial-gradient(
			600px circle at var(--mx, 70%) var(--my, 20%),
			color-mix(in oklch, var(--runway) 10%, transparent),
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
	.pop {
		animation: pop 120ms ease-out;
	}
	.sheet[open] {
		animation: rise 200ms cubic-bezier(0.2, 0.8, 0.2, 1);
	}
	.done {
		animation: rise 400ms cubic-bezier(0.2, 0.8, 0.2, 1);
	}
	.plane {
		animation: takeoff 700ms cubic-bezier(0.2, 0.8, 0.2, 1) 150ms both;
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
	@keyframes takeoff {
		from {
			opacity: 0;
			transform: translate(-1.5em, 0.75em);
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.done,
		.plane,
		.pop,
		.sheet[open] {
			animation: none;
		}
	}
</style>
