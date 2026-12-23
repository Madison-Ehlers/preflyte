import { describe, expect, it } from 'vitest';
import { STARTER_CHECKS } from '$lib/preflight';
import {
	buildCheckRequest,
	checkQuestions,
	parseCheckBody,
	parseTryText,
	readCheckResponse,
	textLines
} from './check';

const STARTER = checkQuestions(STARTER_CHECKS);

const text =
	'Add CSV export\n\nDone when:\n- A button downloads invoices.csv\n\nVerify:\n- API test';

describe('buildCheckRequest', () => {
	it('asks each check as yes/no plus a "which line" choice over the text', () => {
		const req = buildCheckRequest(text, STARTER, 'm');
		expect(Object.keys(req.questions)).toEqual([
			'c0',
			'c1',
			'c2',
			'c0_where',
			'c1_where',
			'c2_where'
		]);
		expect(req.questions.c0).toEqual({ type: 'noul', instructions: STARTER_CHECKS[0].question });
		const where = req.questions.c0_where;
		expect(where.type).toBe('choice');
		expect(where.criteria).toMatchObject({ none: 'No line answers it', l0: 'Add CSV export' });
		expect(req.state).toEqual({ item: { text } });
	});
});

describe('readCheckResponse', () => {
	it('scores like /api/score and maps line choices back to text offsets', () => {
		const lines = textLines(text);
		const answers = {
			c0: { noul: 0.9 },
			c1: { noul: 0.8 },
			c2: { noul: 0.4 },
			c0_where: { choice: 'l2', probabilities: { none: 0.05, l2: 0.8, l0: 0.15 } },
			c1_where: { choice: 'none', probabilities: { none: 0.9, l0: 0.1 } },
			c2_where: { choice: 'l4' }
		};
		const r = readCheckResponse(text, STARTER, { model: 'm', answers }, 70);
		expect(r.score).toBe(83);
		expect(r.passed).toBe(true); // Verifiable is a tip: failing it doesn't stop the plan
		expect(r.checks.map((c) => c.passed)).toEqual([true, true, false]);
		const ev = r.checks[0].evidence;
		expect(text.slice(ev[0].start, ev[0].end)).toBe(lines[2].text);
		expect(ev.map((e) => e.p)).toEqual([0.8, 0.15]);
		expect(r.checks[1].evidence).toEqual([]);
		expect(text.slice(r.checks[2].evidence[0].start, r.checks[2].evidence[0].end)).toBe(
			'- API test'
		);
	});
});

describe('stored check sets', () => {
	const stored = [
		{ ...STARTER[0], id: 'q-1', key: 'c1_where' },
		{
			id: 'q-2',
			key: 'size',
			type: 'score' as const,
			instructions: 'How small is it?',
			criteria: { levels: ['huge', 'medium', 'small'] },
			weight: 2,
			threshold: 0.5,
			required: false
		}
	];

	it('sends any question type under fresh keys, so stored keys never clash with the line questions', () => {
		const req = buildCheckRequest(text, stored, 'm');
		expect(Object.keys(req.questions)).toEqual(['c0', 'c1', 'c0_where', 'c1_where']);
		expect(req.questions.c1).toEqual({
			type: 'score',
			instructions: 'How small is it?',
			criteria: ['huge', 'medium', 'small']
		});
		expect(req.questions.c1_where.instructions).toContain('How small is it?');
	});

	it('reads answers back by question id, with the set’s own weights and pass score', () => {
		const answers = { c0: { noul: 0.9 }, c1: { score: 1 }, c0_where: { choice: 'none' } };
		const r = readCheckResponse(text, stored, { model: 'm', answers }, 60);
		expect(r.checks.map((c) => [c.id, c.value, c.passed])).toEqual([
			['q-1', 0.9, true],
			['q-2', 0.5, true]
		]);
		expect(r.score).toBe(63);
		expect(r.passed).toBe(true);
	});
});

describe('parseTryText', () => {
	it('takes the text alone, within the limit', () => {
		expect(parseTryText({ text: 'Fix it' })).toEqual({ text: 'Fix it' });
		expect(parseTryText({ text: '  ' })).toMatch(/text/);
		expect(parseTryText(null)).toMatch(/JSON/);
		expect(parseTryText({ text: 'x'.repeat(7000) })).toMatch(/under/);
	});
});

describe('parseCheckBody', () => {
	it('accepts text and checks, and refuses what is over the limits', () => {
		const ok = parseCheckBody({ text: 'x', checks: [{ id: 'a', question: 'Q?' }] });
		expect(ok).toMatchObject({ checks: [{ id: 'a', weight: 1, threshold: 0.7, required: true }] });
		expect(parseCheckBody({ text: '', checks: [{ question: 'Q?' }] })).toMatch(/text/);
		expect(parseCheckBody({ text: 'x', checks: [] })).toMatch(/at least one/);
		expect(parseCheckBody({ text: 'x'.repeat(7000), checks: [{ question: 'Q' }] })).toMatch(
			/under/
		);
		expect(parseCheckBody({ text: 'x', checks: [{ question: '' }] })).toMatch(/question/);
	});
});

describe('rate limit', async () => {
	const { allow, MAX_PER_WINDOW } = await import('./rate-limit');
	it('allows a burst per client, then refuses until the window passes', () => {
		for (let i = 0; i < MAX_PER_WINDOW; i++) expect(allow('a', 1000)).toBe(true);
		expect(allow('a', 1000)).toBe(false);
		expect(allow('b', 1000)).toBe(true);
		expect(allow('a', 61_000)).toBe(true);
	});
});
