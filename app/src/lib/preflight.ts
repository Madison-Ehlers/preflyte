// Checks you can try live: the home page's (the visitor's own yes/no questions) and a workspace check set's
// (on the checks page). Scoring happens on the server with JEV (src/lib/server/check.ts); this module holds
// what the pages, the shared try-it component and the server share.

import type { QuestionInput, QuestionType } from './jev-types';
import type { CheckResult } from './server/check';

export const PASS_SCORE = 70;

export type CheckDef = {
	id: string;
	label: string;
	question: string;
	weight: number;
	/** The answer (0..1) must reach this for the check to pass. */
	threshold: number;
	required: boolean;
	/** Stored check sets can hold scale and choice questions too. Yes/no when absent. */
	type?: QuestionType;
};

/** A stored check set's questions, shown like the home page's checks. */
export function fromQuestions(questions: (QuestionInput & { id: string })[]): CheckDef[] {
	return questions.map((q) => ({
		id: q.id,
		label: STARTER_CHECKS.find((c) => c.id === q.key)?.label ?? labelForKey(q.key),
		question: q.instructions,
		weight: q.weight,
		threshold: q.threshold,
		required: q.required,
		type: q.type
	}));
}

/** `verify` → "Verify", `edge_cases_2` → "Edge cases 2". */
export function labelForKey(key: string) {
	const words = key.replace(/_+/g, ' ').trim();
	return words ? words[0].toUpperCase() + words.slice(1) : 'Check';
}

export type CheckView = {
	def: CheckDef;
	value: number | null;
	passed: boolean;
	answer: string;
	spans: Span[];
};

export type TryState = 'empty' | 'draft' | 'close' | 'done';

/** What a try-it panel shows for the checks and the latest score. `fresh`: the score is for the text as it is now. */
export function summarize(
	checks: CheckDef[],
	scored: CheckResult | null,
	{ empty, fresh }: { empty: boolean; fresh: boolean }
) {
	const byId = new Map((scored?.checks ?? []).map((c) => [c.id, c]));
	let earned = 0;
	let possible = 0;
	const views: CheckView[] = checks.map((def) => {
		const r = empty ? undefined : byId.get(def.id);
		const value = r?.value ?? null;
		earned += def.weight * (value ?? 0);
		possible += def.weight;
		return {
			def,
			value,
			passed: r?.passed ?? false,
			answer: answerText(def, value),
			spans: fresh
				? (r?.evidence ?? []).map((e) => ({ ...e, tone: r?.passed ? 'good' : 'bad' }))
				: []
		};
	});
	const has = !empty && !!scored && views.some((v) => v.value !== null);
	const score = has ? scored.score : 0;
	const passed = has && fresh && scored.passed;
	const state: TryState = !has ? 'empty' : passed ? 'done' : score >= 50 ? 'close' : 'draft';
	return { checks: views, score, passed, state, earned: Math.round(earned * 100) / 100, possible };
}

function answerText(def: CheckDef, value: number | null) {
	if (value === null) return '…';
	if ((def.type ?? 'noul') !== 'noul') return value.toFixed(2);
	return `${value >= 0.5 ? 'Yes' : 'No'} · ${value.toFixed(2)}`;
}

export type Span = { start: number; end: number; tone: 'good' | 'bad' };

/**
 * Verifiable is a tip: many plans that build well never say how to test them. It is optional, and its small
 * weight keeps it from sinking the score of a plan that passes the rest. See docs/architecture/12-value-test.md.
 */
export const STARTER_CHECKS: CheckDef[] = [
	{
		id: 'done',
		label: 'Done',
		question:
			'Does the item state specific rules or outcomes the finished work must meet, so someone could tell done from not done?',
		weight: 1,
		threshold: 0.7,
		required: true
	},
	{
		id: 'bounded',
		label: 'Bounded',
		question:
			'Is the work bounded, with a clear end: one change whose edges are stated, rather than an open-ended theme?',
		weight: 1,
		threshold: 0.7,
		required: true
	},
	{
		id: 'verify',
		label: 'Verifiable',
		question:
			'Can the changes be verified: does it say how completion will be checked (tests, commands, or a manual check with its expected result)?',
		weight: 0.1,
		threshold: 0.7,
		required: false
	}
];

const STOP = new Set(
	'the a an is are was were be been there this that these those with what which when where does do did have has will would should could can for from into onto about your our their it its and or not any some each every work item request change changes clear give'.split(
		' '
	)
);

/** A short card label from a question: its first meaningful word, capitalized. */
export function labelFor(question: string) {
	const word = question
		.replace(/[^A-Za-z0-9' ]/g, ' ')
		.split(/\s+/)
		.find((w) => w.length > 3 && !STOP.has(w.toLowerCase()));
	return word ? word[0].toUpperCase() + word.slice(1).toLowerCase() : 'Check';
}

/** Split text into runs for the highlight layer. Overlapping spans: the first one wins. */
export function segments(text: string, spans: Span[]) {
	const out: { text: string; tone: Span['tone'] | null }[] = [];
	let at = 0;
	for (const s of [...spans].sort((a, b) => a.start - b.start)) {
		if (s.end <= at || s.start >= text.length) continue;
		const start = Math.max(s.start, at);
		const end = Math.min(s.end, text.length);
		if (start > at) out.push({ text: text.slice(at, start), tone: null });
		out.push({ text: text.slice(start, end), tone: s.tone });
		at = end;
	}
	if (at < text.length) out.push({ text: text.slice(at), tone: null });
	return out;
}
