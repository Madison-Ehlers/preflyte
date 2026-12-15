import { describe, expect, it } from 'vitest';
import { labelFor, segments, STARTER_CHECKS } from './preflight';

describe('starter checks', () => {
	it('are the three Preflyte asks by default', () => {
		expect(STARTER_CHECKS.map((c) => c.label)).toEqual(['Done', 'Bounded', 'Verifiable']);
		expect(STARTER_CHECKS.every((c) => c.required && c.question.endsWith('?'))).toBe(true);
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
