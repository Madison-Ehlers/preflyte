import { json } from '@sveltejs/kit';
import type { Handle } from '@sveltejs/kit/hooks';
import { building, dev } from '$app/env';
import { API_KEYS } from '$app/env/private';
import { isPublicPath, keyFromHeaders, matchKey, parseApiKeys } from '$lib/server/auth';

const keys = parseApiKeys(API_KEYS);

if (!keys.length && !building)
	console.warn(
		dev
			? '[auth] API_KEYS is not set: dev server is open to anyone who can reach it.'
			: '[auth] API_KEYS is not set: every protected route answers 503 until it is.'
	);

/** Every route except the landing page needs one of the API keys. */
export const handle: Handle = async ({ event, resolve }) => {
	const { pathname } = event.url;
	if (isPublicPath(pathname)) return resolve(event);

	const isApi = pathname.startsWith('/api/');

	if (!keys.length) {
		if (dev) {
			event.locals.apiKeyName = 'dev';
			return resolve(event);
		}
		return json({ error: 'Server has no API keys configured (API_KEYS).' }, { status: 503 });
	}

	const name = matchKey(keys, keyFromHeaders(event.request.headers));
	if (name) {
		event.locals.apiKeyName = name;
		return resolve(event);
	}

	// API callers get JSON; browsers get the native sign-in prompt (any username, the key as password).
	return isApi
		? json(
				{ error: 'Missing or invalid API key. Send Authorization: Bearer <key>.' },
				{ status: 401, headers: { 'www-authenticate': 'Bearer realm="Preflyte"' } }
			)
		: new Response('Sign in with any username and your API key as the password.', {
				status: 401,
				headers: { 'www-authenticate': 'Basic realm="Preflyte", charset="UTF-8"' }
			});
};
