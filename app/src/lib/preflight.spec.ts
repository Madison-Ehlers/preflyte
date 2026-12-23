import { describe, expect, it } from 'vitest';
import {
	fromQuestions,
	labelFor,
	labelForKey,
	segments,
	STARTER_CHECKS,
	summarize
} from './preflight';
import { starterQuestions } from './server/starter';

describe('starter checks', () => {
	it('are the three Preflyte asks by default', () => {
		expect(STARTER_CHECKS.map((c) => c.label)).toEqual(['Done', 'Bounded', 'Verifiable']);
		expect(STARTER_CHECKS.every((c) => c.question.endsWith('?'))).toBe(true);
		expect(STARTER_CHECKS.filter((c) => c.required).map((c) => c.id)).toEqual(['done', 'bounded']);
	});
});

describe('labelFor', () => {
	it('takes the first meaningful word', () => {
		expect(labelFor('Is there a rollback plan?')).toBe('Rollback');
		expect(labelFor('?')).toBe('Check');
	});
});

describe('segments', () => {
	it('splits text around spans and keeps every character', () => {
		const text = 'abc def ghi';
		const segs = segments(text, [
			{ start: 4, end: 7, tone: 'bad' },
			{ start: 5, end: 9, tone: 'good' }
		]);
		expect(segs.map((s) => s.text).join('')).toBe(text);
		expect(segs.find((s) => s.tone === 'bad')!.text).toBe('def');
	});

	it('ignores spans past the end of the text (stale results while typing)', () => {
		expect(segments('abc', [{ start: 2, end: 10, tone: 'good' }]).map((s) => s.text)).toEqual([
			'ab',
			'c'
		]);
	});
});

describe('fromQuestions', () => {
	it('shows a stored check set like the home page shows its checks', () => {
		const stored = starterQuestions().map((q, i) => ({ ...q, id: `q${i}` }));
		const defs = fromQuestions(stored);
		expect(defs.map((d) => d.label)).toEqual(['Done', 'Bounded', 'Verifiable']);
		expect(defs.map((d) => d.question)).toEqual(STARTER_CHECKS.map((c) => c.question));
		expect(defs.every((d) => d.type === 'noul' && d.id.startsWith('q'))).toBe(true);
	});

	it('labels keys in plain words', () => {
		expect(labelForKey('edge_cases_2')).toBe('Edge cases 2');
		expect(labelForKey('_')).toBe('Check');
	});
});

describe('summarize', () => {
	const checks = [
		{ ...STARTER_CHECKS[0] },
		{ ...STARTER_CHECKS[1], id: 'size', type: 'score' as const, required: false, weight: 2 }
	];
	const scored = {
		score: 80,
		passed: true,
		checks: [
			{
				id: 'done',
				value: 0.9,
				confidence: 1,
				passed: true,
				evidence: [{ start: 0, end: 3, p: 1 }]
			},
			{ id: 'size', value: 0.75, confidence: 1, passed: true, evidence: [] }
		]
	};

	it('waits until there is something to score', () => {
		const r = summarize(checks, scored, { empty: true, fresh: true });
		expect(r.state).toBe('empty');
		expect(r.score).toBe(0);
		expect(r.checks.every((c) => c.value === null && c.answer === '…')).toBe(true);
	});

	it('says done only for a passing score on the text as it is now', () => {
		const now = summarize(checks, scored, { empty: false, fresh: true });
		expect(now.state).toBe('done');
		expect(now.checks[0]).toMatchObject({ answer: 'Yes · 0.90', spans: [{ tone: 'good' }] });
		expect(now.checks[1].answer).toBe('0.75'); // a scale, not a yes/no
		expect(now.earned).toBe(2.4);
		expect(now.possible).toBe(3);

		const stale = summarize(checks, scored, { empty: false, fresh: false });
		expect(stale.state).toBe('close');
		expect(stale.checks[0].spans).toEqual([]);
	});

	it('marks failing evidence and drafts below 50', () => {
		const low = {
			score: 20,
			passed: false,
			checks: [{ ...scored.checks[0], value: 0.2, passed: false }]
		};
		const r = summarize(checks, low, { empty: false, fresh: true });
		expect(r.state).toBe('draft');
		expect(r.checks[0].spans[0].tone).toBe('bad');
		expect(r.checks[1].value).toBeNull();
	});
});
