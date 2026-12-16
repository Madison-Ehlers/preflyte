import { json, redirect } from '@sveltejs/kit';
import type { Handle } from '@sveltejs/kit/hooks';
import { building } from '$app/env';
import { API_KEYS } from '$app/env/private';
import { API_KEY_PREFIX, auth, authConfigured } from '$lib/server/auth';
import { isPublicPath, keyFromHeaders, matchKey, parseApiKeys } from '$lib/server/auth/static-keys';
import { activeWorkspaceFor, legacyWorkspace, roleIn } from '$lib/server/auth/workspaces';
import { db } from '$lib/server/db';
import { session as sessionTable } from '$lib/server/db/schema';
import { eq } from 'drizzle-orm';

const legacyKeys = parseApiKeys(API_KEYS);
let legacyWorkspaceId: string | undefined;

/** Pages a signed-in person can open before they belong to any workspace. */
const needsNoWorkspace = (p: string) =>
	p === '/workspace' || p.startsWith('/workspace/') || p.startsWith('/invite/') || p === '/logout';

const unauthorized = (message: string) =>
	json(
		{ error: message },
		{ status: 401, headers: { 'www-authenticate': 'Bearer realm="Preflyte"' } }
	);

/**
 * Who is calling, in this order:
 * 1. Better Auth's own routes (/api/auth/*) go straight to Better Auth.
 * 2. An API key (Authorization: Bearer, X-API-Key): a workspace key made in the app, or a legacy API_KEYS key.
 * 3. A signed-in browser session, opened in the session's active workspace.
 * Public paths need neither. Everything else: 401 JSON for /api, the sign-in page for pages.
 */
export const handle: Handle = async ({ event, resolve }) => {
	if (building) return resolve(event);
	const { pathname } = event.url;
	const isApi = pathname.startsWith('/api/');

	if (pathname.startsWith('/api/auth/')) {
		if (!authConfigured)
			return json({ error: 'Sign-in is not set up on this server.' }, { status: 503 });
		return auth.handler(event.request);
	}

	const key = keyFromHeaders(event.request.headers);
	if (key && isApi) {
		const legacyName = matchKey(legacyKeys, key);
		if (legacyName) {
			legacyWorkspaceId ??= (await legacyWorkspace(db)).id;
			event.locals.workspaceId = legacyWorkspaceId;
			event.locals.apiKeyName = legacyName;
			event.locals.role = 'admin';
			event.locals.via = 'legacy-key';
		} else if (key.startsWith(API_KEY_PREFIX)) {
			const result = await auth.api.verifyApiKey({ body: { key } }).catch(() => null);
			if (result?.valid && result.key) {
				event.locals.workspaceId = result.key.referenceId;
				event.locals.apiKeyName = result.key.name ?? result.key.start ?? 'key';
				event.locals.role = 'admin';
				event.locals.via = 'api-key';
			}
		}
		if (!event.locals.via && !isPublicPath(pathname))
			return unauthorized('Invalid or revoked API key.');
	} else if (authConfigured) {
		const found = await auth.api.getSession({ headers: event.request.headers }).catch(() => null);
		if (found) {
			event.locals.user = found.user;
			event.locals.session = found.session;
			event.locals.via = 'session';
			let wsId = found.session.activeOrganizationId;
			let role = wsId ? await roleIn(db, found.user.id, wsId) : null;
			if (!role) {
				// No active workspace yet, or removed from it: fall back to another one they belong to.
				wsId = await activeWorkspaceFor(db, found.user.id);
				role = wsId ? await roleIn(db, found.user.id, wsId) : null;
				await db
					.update(sessionTable)
					.set({ activeOrganizationId: wsId })
					.where(eq(sessionTable.id, found.session.id));
			}
			if (wsId && role) {
				event.locals.workspaceId = wsId;
				event.locals.role = role;
			}
		}
	}

	if (isPublicPath(pathname) || event.locals.workspaceId) return resolve(event);
	if (event.locals.user && needsNoWorkspace(pathname)) return resolve(event);

	if (isApi)
		return unauthorized('Sign in, or send a workspace API key as Authorization: Bearer <key>.');
	if (event.locals.user) redirect(303, '/workspace');
	redirect(303, `/login?next=${encodeURIComponent(pathname + event.url.search)}`);
};
