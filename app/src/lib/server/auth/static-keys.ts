// Legacy static API keys (API_KEYS), kept working while people move to workspace API keys made in the app.
// See docs/architecture/07-api-access.md and 08-users-and-workspaces.md.
//
// API_KEYS holds named keys, comma separated: `madison:<key>,coworker:<key>`. Keys are compared as SHA-256
// digests with timingSafeEqual, so a comparison takes the same time whatever the key.

import { createHash, timingSafeEqual } from 'node:crypto';

export const MIN_KEY_LENGTH = 24;

export type ApiKey = { name: string; digest: Buffer };

const digest = (s: string) => createHash('sha256').update(s, 'utf8').digest();

/** Parse API_KEYS. Throws on a malformed entry so a typo fails loudly at startup, not silently at request time. */
export function parseApiKeys(raw: string | undefined): ApiKey[] {
	if (!raw?.trim()) return [];
	const keys = raw
		.split(',')
		.map((entry) => entry.trim())
		.filter(Boolean)
		.map((entry) => {
			const i = entry.indexOf(':');
			const name = i > 0 ? entry.slice(0, i).trim() : '';
			const key = i > 0 ? entry.slice(i + 1).trim() : '';
			if (!name || !key) throw new Error('API_KEYS entries must look like name:key.');
			if (key.length < MIN_KEY_LENGTH)
				throw new Error(`API key "${name}" is shorter than ${MIN_KEY_LENGTH} characters.`);
			return { name, digest: digest(key) };
		});
	const names = new Set(keys.map((k) => k.name));
	if (names.size !== keys.length) throw new Error('API_KEYS has a duplicate name.');
	return keys;
}

/** The name of the key that matches, or null. Checks every key so timing doesn't reveal which one matched. */
export function matchKey(keys: ApiKey[], candidate: string | null | undefined): string | null {
	if (!candidate) return null;
	const d = digest(candidate);
	let found: string | null = null;
	for (const k of keys) if (timingSafeEqual(k.digest, d) && !found) found = k.name;
	return found;
}

/**
 * Pull a key out of request headers: `Authorization: Bearer <key>`, `X-API-Key: <key>`, or HTTP Basic with the
 * key as the password (what a browser sends after its sign-in prompt).
 */
export function keyFromHeaders(headers: Headers): string | null {
	const auth = (headers.get('authorization') ?? '').trim();
	const space = auth.indexOf(' ');
	const scheme = space > 0 ? auth.slice(0, space).toLowerCase() : '';
	const value = space > 0 ? auth.slice(space + 1) : '';
	if (scheme === 'bearer') return value.trim() || null;
	if (scheme === 'basic') {
		try {
			const decoded = Buffer.from(value.trim(), 'base64').toString('utf8');
			const i = decoded.indexOf(':');
			return i >= 0 ? decoded.slice(i + 1) || null : null;
		} catch {
			return null;
		}
	}
	return headers.get('x-api-key')?.trim() || null;
}

/** Paths anyone can open: home page and its check endpoint (rate limited), sign-in, health check, assets. */
export function isPublicPath(pathname: string) {
	return (
		pathname === '/' ||
		pathname === '/login' ||
		pathname === '/api/health' ||
		pathname === '/api/check' ||
		pathname.startsWith('/_app/') ||
		pathname === '/robots.txt' ||
		pathname === '/manifest.webmanifest' ||
		/^\/(favicon\.(ico|png|svg)|apple-touch-icon\.png|icon-\d+\.png)$/.test(pathname)
	);
}
