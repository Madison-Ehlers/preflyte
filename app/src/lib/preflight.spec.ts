import { describe, expect, it } from 'vitest';
import { listItems, preflight, segments } from './preflight';
import { SAMPLES } from './samples';

const ticket = (s: { title: string; body: string }) => `${s.title}\n\n${s.body}`;

describe('preflight', () => {
	it('passes the strong sample: consider it done', () => {
		const r = preflight(ticket(SAMPLES.strong));
		expect(r.checks.filter((c) => !c.passed).map((c) => c.label)).toEqual([]);
		expect(r.passed).toBe(true);
		expect(r.state).toBe('done');
		expect(r.score).toBeGreaterThanOrEqual(85);
	});

	it('fails the vague sample on the required questions', () => {
		const r = preflight(ticket(SAMPLES.vague));
		expect(r.passed).toBe(false);
		expect(r.state).toBe('draft');
		const failed = r.checks.filter((c) => !c.passed).map((c) => c.label);
		expect(failed).toEqual(expect.arrayContaining(['Done when', 'Testable', 'Decided', 'Scope']));
	});

	it('is empty until there are a few words', () => {
		const r = preflight('fix it');
		expect(r.state).toBe('empty');
		expect(r.score).toBe(0);
		expect(r.checks.every((c) => !c.passed)).toBe(true);
	});

	it('flags open questions and vague criteria with spans', () => {
		const text =
			'Speed up search\n\nDone when:\n- Search is faster\n- Results look better\n\nWhich index? TBD';
		const r = preflight(text);
		const decided = r.checks.find((c) => c.label === 'Decided')!;
		expect(decided.passed).toBe(false);
		expect(decided.spans.map((s) => text.slice(s.start, s.end))).toEqual(['?', 'TBD']);
		const testable = r.checks.find((c) => c.label === 'Testable')!;
		expect(testable.passed).toBe(false);
		expect(testable.value).toBe(0);
	});

	it('answers score questions with a level and yes/no questions with a probability', () => {
		const r = preflight(ticket(SAMPLES.strong));
		expect(r.checks.find((c) => c.label === 'Scope')!.answer).toBe('Level 4 of 4');
		expect(r.checks.find((c) => c.label === 'Done when')!.answer).toMatch(/^Yes · 0\.\d\d$/);
	});
});

describe('listItems', () => {
	it('tags items by the header above them', () => {
		const items = listItems('Done when:\n- a works\n\nOut of scope:\n- b\n\nVerify:\n1. run tests');
		expect(items.map((i) => [i.text, i.section])).toEqual([
			['a works', 'criteria'],
			['b', 'out'],
			['run tests', 'verify']
		]);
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
});
