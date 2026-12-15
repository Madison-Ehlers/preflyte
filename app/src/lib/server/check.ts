// Score free text against the user's own checks with JEV. Used by the home page via POST /api/check.
//
// Each check becomes two JEV questions:
// - `cN`: the check itself, a yes/no (noul) question. Its probability is the check's answer.
// - `cN_where`: a choice question whose options are the lines of the text ("which line best answers it?").
//   Its probabilities say which lines the answer rests on, so the page can highlight them.
// Answers are scored with the same `interpret` as /api/score: weights, thresholds, required, pass score.

import type { QuestionInput } from '$lib/jev-types';
import { toJevQuestions } from '$lib/jev-types';
import type { CheckDef } from '$lib/preflight';
import type { JevRequest, JevResponse } from './jev';
import { interpret } from './scoring';

export const LIMITS = { text: 6000, checks: 8, question: 300, label: 40, lines: 60 };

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

function questions(checks: CheckDef[]) {
	return checks.map((c, i): QuestionInput & { id: string } => ({
		id: c.id,
		key: `c${i}`,
		type: 'noul',
		instructions: c.question,
		criteria: null,
		weight: c.weight,
		threshold: c.threshold,
		required: c.required
	}));
}

export function buildCheckRequest(text: string, checks: CheckDef[], model: string): JevRequest {
	const lines = textLines(text);
	const options: Record<string, string | null> = { none: 'No line answers it' };
	lines.forEach((l, i) => (options[`l${i}`] = l.text.slice(0, 200)));
	const qs = toJevQuestions(questions(checks));
	checks.forEach((c, i) => {
		qs[`c${i}_where`] = {
			type: 'choice',
			instructions: `Which line of the item does the most to answer this question: "${c.question}"`,
			criteria: options
		};
	});
	return { model, state: { item: { text } }, questions: qs };
}

export function readCheckResponse(
	text: string,
	checks: CheckDef[],
	response: JevResponse,
	passScore: number
) {
	const lines = textLines(text);
	const qs = questions(checks);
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

/** Coerce an untrusted body into checks, within the limits. Returns an error message instead when it can't. */
export function parseCheckBody(body: unknown): { text: string; checks: CheckDef[] } | string {
	if (!body || typeof body !== 'object') return 'Send a JSON object body.';
	const b = body as Record<string, unknown>;
	const text = typeof b.text === 'string' ? b.text : '';
	if (!text.trim()) return 'Send some text to check.';
	if (text.length > LIMITS.text) return `Keep the text under ${LIMITS.text} characters.`;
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
