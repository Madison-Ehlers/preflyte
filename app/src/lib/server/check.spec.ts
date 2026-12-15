import { describe, expect, it } from 'vitest';
import { STARTER_CHECKS } from '$lib/preflight';
import { buildCheckRequest, parseCheckBody, readCheckResponse, textLines } from './check';

const text =
	'Add CSV export\n\nDone when:\n- A button downloads invoices.csv\n\nVerify:\n- API test';

describe('buildCheckRequest', () => {
	it('asks each check as yes/no plus a "which line" choice over the text', () => {
		const req = buildCheckRequest(text, STARTER_CHECKS, 'm');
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
		const r = readCheckResponse(text, STARTER_CHECKS, { model: 'm', answers }, 70);
		expect(r.score).toBe(70);
		expect(r.passed).toBe(false); // Verifiable is required and below 0.7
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
