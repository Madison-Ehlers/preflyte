import { describe, expect, it } from 'vitest';
import { accessFor, isApiRoute } from './routes';

describe('accessFor', () => {
	it('opens the home page, sign-in, health, the public check and the agent server', () => {
		for (const id of ['/', '/login', '/api/health', '/api/check', '/api/tip', '/mcp'])
			expect(accessFor(id)).toBe('public');
	});
	it('lets signed-in people without a workspace reach workspace setup and invites', () => {
		for (const id of ['/workspace', '/invite/[id]', '/logout'])
			expect(accessFor(id)).toBe('signed-in');
	});
	it('needs a workspace everywhere else', () => {
		for (const id of ['/rubrics', '/rubrics/[id]/v/[version]', '/api/score', '/api/me'])
			expect(accessFor(id)).toBe('workspace');
	});
	it('has nothing to protect when no route matched', () => {
		expect(accessFor(null)).toBe('public');
	});
});

describe('isApiRoute', () => {
	it('matches API routes by id', () => {
		expect(isApiRoute('/api/score')).toBe(true);
		expect(isApiRoute('/mcp')).toBe(true);
		expect(isApiRoute('/rubrics')).toBe(false);
		expect(isApiRoute(null)).toBe(false);
	});
});
