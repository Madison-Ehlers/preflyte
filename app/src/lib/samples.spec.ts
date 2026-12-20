import { describe, expect, it } from 'vitest';
import { pick, READY, VAGUE } from './samples';

describe('samples', () => {
	it('has 20 ready and 20 vague flight plans with unique titles', () => {
		expect(READY).toHaveLength(20);
		expect(VAGUE).toHaveLength(20);
		const titles = [...READY, ...VAGUE].map((s) => s.title);
		expect(new Set(titles).size).toBe(40);
	});

	it('every ready flight plan says when it is done, what is out, and how to verify', () => {
		for (const s of READY) {
			expect(s.body, s.title).toMatch(/Done when:\n- /);
			expect(s.body, s.title).toMatch(/Out of scope:/);
			expect(s.body, s.title).toMatch(/Verify:/);
		}
	});

	it('never picks the flight plan already shown', () => {
		for (let i = 0; i < 50; i++) {
			const r = i / 50;
			expect(pick(VAGUE, VAGUE[0].title, () => r).title).not.toBe(VAGUE[0].title);
		}
		expect(pick(READY, undefined, () => 0)).toBe(READY[0]);
	});
});
