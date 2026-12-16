import { describe, expect, it } from 'vitest';
import { isPublicPath, keyFromHeaders, matchKey, parseApiKeys } from './static-keys';

const A = 'a'.repeat(32);
const B = 'b'.repeat(32);

describe('parseApiKeys', () => {
	it('reads named keys', () => {
		const keys = parseApiKeys(` madison:${A} , coworker:${B} `);
		expect(keys.map((k) => k.name)).toEqual(['madison', 'coworker']);
	});
	it('is empty when unset', () => {
		expect(parseApiKeys(undefined)).toEqual([]);
		expect(parseApiKeys('  ')).toEqual([]);
	});
	it('rejects malformed, short and duplicate entries', () => {
		expect(() => parseApiKeys(A)).toThrow(/name:key/);
		expect(() => parseApiKeys('madison:short')).toThrow(/shorter/);
		expect(() => parseApiKeys(`x:${A},x:${B}`)).toThrow(/duplicate/);
	});
});

describe('matchKey', () => {
	const keys = parseApiKeys(`madison:${A},coworker:${B}`);
	it('names the matching key', () => {
		expect(matchKey(keys, A)).toBe('madison');
		expect(matchKey(keys, B)).toBe('coworker');
	});
	it('rejects anything else', () => {
		expect(matchKey(keys, 'a'.repeat(31))).toBeNull();
		expect(matchKey(keys, '')).toBeNull();
		expect(matchKey(keys, null)).toBeNull();
		expect(matchKey([], A)).toBeNull();
	});
});

describe('keyFromHeaders', () => {
	it('reads Bearer, X-API-Key and Basic password', () => {
		expect(keyFromHeaders(new Headers({ authorization: `Bearer ${A}` }))).toBe(A);
		expect(keyFromHeaders(new Headers({ 'x-api-key': A }))).toBe(A);
		const basic = Buffer.from(`anyone:${A}`).toString('base64');
		expect(keyFromHeaders(new Headers({ authorization: `Basic ${basic}` }))).toBe(A);
	});
	it('returns null without a usable header', () => {
		expect(keyFromHeaders(new Headers())).toBeNull();
		expect(keyFromHeaders(new Headers({ authorization: A }))).toBeNull();
		expect(keyFromHeaders(new Headers({ authorization: 'Bearer ' }))).toBeNull();
	});
});

describe('isPublicPath', () => {
	it('opens only the landing page, health and assets', () => {
		expect(isPublicPath('/')).toBe(true);
		expect(isPublicPath('/api/health')).toBe(true);
		expect(isPublicPath('/_app/immutable/x.js')).toBe(true);
		expect(isPublicPath('/api/score')).toBe(false);
		expect(isPublicPath('/demo')).toBe(false);
		expect(isPublicPath('/api/check')).toBe(true);
		for (const icon of ['/favicon.ico', '/favicon.png', '/apple-touch-icon.png', '/icon-512.png'])
			expect(isPublicPath(icon)).toBe(true);
		expect(isPublicPath('/manifest.webmanifest')).toBe(true);
		expect(isPublicPath('/icon-512.png/x')).toBe(false);
		expect(isPublicPath('/rubrics')).toBe(false);
		expect(isPublicPath('/login')).toBe(true);
		expect(isPublicPath('/workspace')).toBe(false);
	});
});
