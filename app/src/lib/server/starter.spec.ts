import { describe, expect, it } from 'vitest';
import { PASS_SCORE, STARTER_CHECKS } from '$lib/preflight';
import { validateQuestions } from '$lib/jev-types';
import { starterQuestions } from './starter';

describe('starter check', () => {
	it('asks the front page’s three questions: done, bounded, verifiable', () => {
		const qs = starterQuestions();
		expect(qs.map((q) => q.key)).toEqual(['done', 'bounded', 'verify']);
		expect(qs.map((q) => q.instructions)).toEqual(STARTER_CHECKS.map((c) => c.question));
		expect(qs.map((q) => q.required)).toEqual([true, true, false]);
		expect(qs.every((q) => q.type === 'noul')).toBe(true);
	});

	it('is publishable as it stands', () => {
		expect(validateQuestions(starterQuestions(), PASS_SCORE)).toEqual([]);
	});
});
