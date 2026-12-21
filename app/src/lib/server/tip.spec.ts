import { describe, expect, it } from 'vitest';
import { parseTipBody, readTips, tipMessage } from './tip';

const check = { id: 'bounded', label: 'Bounded', question: 'Is the work bounded?' };

describe('parseTipBody', () => {
	it('takes the text and the failing checks', () => {
		expect(parseTipBody({ text: 'Fix login', checks: [check] })).toEqual({
			text: 'Fix login',
			checks: [check]
		});
	});
	it('needs checks with questions', () => {
		expect(parseTipBody({ text: 'Fix login' })).toBe('Send the checks to explain.');
		expect(parseTipBody({ text: 'Fix login', checks: [{ question: ' ' }] })).toBe(
			'Every check needs a question.'
		);
	});
	it('keeps the limits of /api/check', () => {
		expect(parseTipBody({ text: '', checks: [check] })).toBe('Send some text to check.');
		expect(parseTipBody({ text: 'x', checks: Array(9).fill(check) })).toBe(
			'Send at most 8 checks.'
		);
	});
});

describe('tipMessage', () => {
	it('wraps the checks and the plan as data', () => {
		const m = tipMessage({ text: 'Fix login', checks: [check] });
		expect(m).toContain('<check id="bounded" name="Bounded">Is the work bounded?</check>');
		expect(m).toContain('<flyte_plan>\nFix login\n</flyte_plan>');
	});
});

describe('readTips', () => {
	it('keeps answers for the asked checks only, in their order', () => {
		const raw = JSON.stringify({
			checks: [
				{ id: 'other', wants: 'w', tip: 't', add: '' },
				{ id: 'bounded', wants: 'One change', tip: 'Say which page', add: ' - Only the form \n' }
			]
		});
		expect(readTips(raw, [check])).toEqual([
			{ id: 'bounded', wants: 'One change', tip: 'Say which page', add: '- Only the form' }
		]);
	});
	it('gives nothing for output it cannot read', () => {
		expect(readTips('not json', [check])).toEqual([]);
	});
});
