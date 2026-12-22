// Score free text against a set of checks with JEV, without storing anything. Used by the home page (the
// visitor's own checks, POST /api/check) and by the signed-in checks page (a workspace check set, POST
// /rubrics/[id]/v/[version]/try).
//
// Each check becomes two JEV questions:
// - `cN`: the check itself (yes/no on the home page; any question type in a workspace check set).
// - `cN_where`: a choice question whose options are the lines of the text ("which line best answers it?").
//   Its probabilities say which lines the answer rests on, so the page can highlight them.
// Answers are scored with the same `interpret` as /api/score: weights, thresholds, required, pass score.

import type { QuestionInput } from '$lib/jev-types';
import { toJevQuestions } from '$lib/jev-types';
import type { CheckDef } from '$lib/preflight';
import type { JevRequest, JevResponse } from './jev';
import { interpret } from './scoring';

/** `text` is for the pages; `plan` is for agents, whose plans run longer. */
export const LIMITS = { text: 6000, plan: 24_000, checks: 8, question: 300, label: 40, lines: 60 };

/** Lines worth pointing at, with their offsets in the text. */
export function textLines(text: string) {
	const lines: { start: number; end: number; text: string }[] = [];
	let offset = 0;
	for (const raw of text.split('\n')) {
		const trimmed = raw.trim();
		if (trimmed.length >= 3) {
			const start = offset + raw.indexOf(trimmed);
			lines.push({ start, end: start + trimmed.length, text: trimmed });
		}
		offset += raw.length + 1;
	}
	return lines.slice(0, LIMITS.lines);
}

/** A question to try: a stored question, or one of the visitor's checks. Its `id` comes back in the result. */
export type TryQuestion = QuestionInput & { id: string };

/** The visitor's checks as yes/no questions. */
export function checkQuestions(checks: CheckDef[]): TryQuestion[] {
	return checks.map((c) => ({
		id: c.id,
		key: c.id,
		type: 'noul',
		instructions: c.question,
		criteria: null,
		weight: c.weight,
		threshold: c.threshold,
		required: c.required
	}));
}

// Keys sent to JEV are always c0, c1, …, so a stored key can never collide with a `_where` question.
const rekey = (qs: TryQuestion[]) => qs.map((q, i) => ({ ...q, key: `c${i}` }));

export function buildCheckRequest(text: string, checks: TryQuestion[], model: string): JevRequest {
	const lines = textLines(text);
	const options: Record<string, string | null> = { none: 'No line answers it' };
	lines.forEach((l, i) => (options[`l${i}`] = l.text.slice(0, 200)));
	const qs = toJevQuestions(rekey(checks));
	checks.forEach((c, i) => {
		qs[`c${i}_where`] = {
			type: 'choice',
			instructions: `Which line of the item does the most to answer this question: "${c.instructions}"`,
			criteria: options
		};
	});
	return { model, state: { item: { text } }, questions: qs };
}

export function readCheckResponse(
	text: string,
	checks: TryQuestion[],
	response: JevResponse,
	passScore: number
) {
	const lines = textLines(text);
	const qs = rekey(checks);
	const outcome = interpret(qs, response.answers, passScore);
	return {
		score: outcome.score,
		passed: outcome.passed && checks.length > 0,
		checks: outcome.results.map((r, i) => {
			const where = response.answers[`c${i}_where`];
			const probs =
				where?.probabilities && !Array.isArray(where.probabilities) ? where.probabilities : {};
			if (!Object.keys(probs).length && where?.choice) probs[where.choice] = 1;
			const evidence = Object.entries(probs)
				.filter(([k, p]) => k !== 'none' && p >= 0.15)
				.map(([k, p]) => ({ ...lines[Number(k.slice(1))], p }))
				.filter((l) => l.text !== undefined)
				.sort((a, b) => b.p - a.p)
				.slice(0, 3)
				.map(({ start, end, p }) => ({ start, end, p: Math.round(p * 100) / 100 }));
			return {
				id: checks[i].id,
				value: r.value,
				confidence: r.confidence,
				passed: r.passed,
				evidence
			};
		})
	};
}

export type CheckResult = ReturnType<typeof readCheckResponse>;

/** The text to check from an untrusted body, within the limits. Returns an error message instead when it can't. */
export function parseTryText(body: unknown): { text: string } | string {
	if (!body || typeof body !== 'object') return 'Send a JSON object body.';
	const b = body as Record<string, unknown>;
	const text = typeof b.text === 'string' ? b.text : '';
	if (!text.trim()) return 'Send some text to check.';
	if (text.length > LIMITS.text) return `Keep the text under ${LIMITS.text} characters.`;
	return { text };
}

/** Coerce an untrusted body into text and checks, within the limits. Returns an error message instead when it can't. */
export function parseCheckBody(body: unknown): { text: string; checks: CheckDef[] } | string {
	const parsed = parseTryText(body);
	if (typeof parsed === 'string') return parsed;
	const { text } = parsed;
	const b = body as Record<string, unknown>;
	if (!Array.isArray(b.checks) || !b.checks.length) return 'Send at least one check.';
	if (b.checks.length > LIMITS.checks) return `Send at most ${LIMITS.checks} checks.`;
	const checks: CheckDef[] = [];
	for (const raw of b.checks as Record<string, unknown>[]) {
		const question = typeof raw?.question === 'string' ? raw.question.trim() : '';
		if (!question) return 'Every check needs a question.';
		if (question.length > LIMITS.question)
			return `Keep each question under ${LIMITS.question} characters.`;
		const num = (v: unknown, lo: number, hi: number, d: number) =>
			typeof v === 'number' && v >= lo && v <= hi ? v : d;
		checks.push({
			id: typeof raw.id === 'string' ? raw.id.slice(0, 64) : String(checks.length),
			label: typeof raw.label === 'string' ? raw.label.slice(0, LIMITS.label) : '',
			question,
			weight: num(raw.weight, 0.1, 10, 1),
			threshold: num(raw.threshold, 0, 1, 0.7),
			required: raw.required !== false
		});
	}
	return { text, checks };
}
