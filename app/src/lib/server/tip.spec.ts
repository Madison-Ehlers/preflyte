import { describe, expect, it } from 'vitest';
import { parseTipBody, tipMessage } from './tip';

const check = { label: 'Bounded', question: 'Is the work bounded?' };

describe('parseTipBody', () => {
	it('takes the text and one check', () => {
		expect(parseTipBody({ text: 'Fix login', check })).toEqual({ text: 'Fix login', ...check });
	});
	it('needs a check with a question', () => {
		expect(parseTipBody({ text: 'Fix login' })).toBe('Send the check to explain.');
		expect(parseTipBody({ text: 'Fix login', check: { question: ' ' } })).toBe(
			'Send the check to explain.'
		);
	});
	it('keeps the text limits of /api/check', () => {
		expect(parseTipBody({ text: '', check })).toBe('Send some text to check.');
	});
});

describe('tipMessage', () => {
	it('wraps the check and the plan as data', () => {
		const m = tipMessage({ text: 'Fix login', ...check });
		expect(m).toContain('<check name="Bounded">Is the work bounded?</check>');
		expect(m).toContain('<flyte_plan>\nFix login\n</flyte_plan>');
	});
});
