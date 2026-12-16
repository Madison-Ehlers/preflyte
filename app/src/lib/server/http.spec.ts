import { describe, expect, it } from 'vitest';
import { safeRedirectPath } from './http';

describe('safeRedirectPath', () => {
	it('keeps same-site paths', () => {
		expect(safeRedirectPath('/workspace')).toBe('/workspace');
		expect(safeRedirectPath('/rubrics?x=1')).toBe('/rubrics?x=1');
	});
	it('refuses anything that could leave the site', () => {
		for (const bad of ['https://evil.test', '//evil.test', '/\\evil.test', 'evil', '', null, 3])
			expect(safeRedirectPath(bad)).toBe('/rubrics');
	});
});
