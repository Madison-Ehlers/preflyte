// Who is calling (authenticate) and whether they may open this route at all (authorize).
// Each load, action and endpoint checks again with src/lib/server/auth/guard.ts. See docs/standards/auth.md.

import { json, redirect } from '@sveltejs/kit';
import { sequence, type Handle } from '@sveltejs/kit/hooks';
import type { RequestEvent } from '@sveltejs/kit';
import { svelteKitHandler } from 'better-auth/svelte-kit';
import { building } from '$app/env';
import { API_KEYS } from '$app/env/private';
import { eq } from 'drizzle-orm';
import { API_KEY_PREFIX, auth, authConfigured } from '$lib/server/auth';
import { accessFor, isApiRoute } from '$lib/server/auth/routes';
import { keyFromHeaders, matchKey, parseApiKeys } from '$lib/server/auth/static-keys';
import { activeWorkspaceFor, legacyKeysWorkspace, roleIn } from '$lib/server/auth/workspaces';
import { db } from '$lib/server/db';
import { session as sessionTable } from '$lib/server/db/schema';

// Same for every request, so safe to keep at module level (docs/standards/sveltekit.md).
const legacyKeys = parseApiKeys(API_KEYS);
let legacyWorkspaceId: string | null = null;

const unauthorized = (message: string) =>
	json(
		{ error: message },
		{ status: 401, headers: { 'www-authenticate': 'Bearer realm="Preflyte"' } }
	);

/**
 * An API key in the headers: a workspace key made in the app, or a legacy API_KEYS key.
 * Returns an error message when the key is known but can't be used yet.
 */
async function fromApiKey(locals: App.Locals, key: string, headers: Headers) {
	const legacyName = matchKey(legacyKeys, key);
	if (legacyName) {
		legacyWorkspaceId ??= await legacyKeysWorkspace(db);
		if (!legacyWorkspaceId)
			return 'This key has no workspace yet: someone in INITIAL_OWNER_EMAILS must sign in first.';
		Object.assign(locals, {
			workspaceId: legacyWorkspaceId,
			apiKeyName: legacyName,
			role: 'admin',
			via: 'legacy-key'
		} satisfies Partial<App.Locals>);
		return;
	}
	if (!key.startsWith(API_KEY_PREFIX)) return;
	// Headers let Better Auth resolve its base URL for this direct call.
	const result = await auth.api.verifyApiKey({ body: { key }, headers }).catch(() => null);
	if (!result?.valid || !result.key) return;
	Object.assign(locals, {
		workspaceId: result.key.referenceId,
		apiKeyName: result.key.name ?? result.key.start ?? 'key',
		role: 'admin',
		via: 'api-key'
	} satisfies Partial<App.Locals>);
}

/** A session cookie: the person, and their active workspace if they still belong to it. */
async function fromSession(event: RequestEvent) {
	const found = await auth.api.getSession({ headers: event.request.headers }).catch(() => null);
	if (!found) return;
	const { locals } = event;
	locals.user = found.user;
	locals.session = found.session;
	locals.via = 'session';

	// The role is read on every request, so removals and demotions apply at once.
	let wsId = found.session.activeOrganizationId ?? null;
	let role = wsId ? await roleIn(db, found.user.id, wsId) : null;
	if (!role) {
		wsId = await activeWorkspaceFor(db, found.user.id);
		role = wsId ? await roleIn(db, found.user.id, wsId) : null;
		if (wsId !== found.session.activeOrganizationId)
			await db
				.update(sessionTable)
				.set({ activeOrganizationId: wsId })
				.where(eq(sessionTable.id, found.session.id));
	}
	if (wsId && role) {
		locals.workspaceId = wsId;
		locals.role = role;
	}
}

const authenticate: Handle = async ({ event, resolve }) => {
	if (building) return resolve(event);
	const api = isApiRoute(event.route.id);
	const key = api ? keyFromHeaders(event.request.headers) : null;

	if (key) {
		const problem = await fromApiKey(event.locals, key, event.request.headers);
		// A wrong key never falls back to a cookie session. On /mcp it also never falls back to the starter
		// checks: someone who set a key expects their team's checks.
		if (!event.locals.via && (accessFor(event.route.id) !== 'public' || event.route.id === '/mcp'))
			return unauthorized(problem ?? 'Invalid or revoked API key.');
	} else if (authConfigured && event.route.id !== '/mcp') {
		// Agents never send cookies, so /mcp ignores them.
		await fromSession(event);
	}

	// Better Auth's own routes (/api/auth/*: Google callback, sign-out, ...).
	if (!authConfigured && event.url.pathname.startsWith('/api/auth/'))
		return json({ error: 'Sign-in is not set up on this server.' }, { status: 503 });
	return svelteKitHandler({ event, resolve, auth, building });
};

const authorize: Handle = async ({ event, resolve }) => {
	const { locals, route } = event;
	const access = accessFor(route.id);
	const allowed =
		access === 'public' ||
		Boolean(locals.workspaceId) ||
		(access === 'signed-in' && Boolean(locals.user));

	if (!allowed) {
		if (isApiRoute(route.id))
			return unauthorized('Sign in, or send a workspace API key as Authorization: Bearer <key>.');
		if (locals.user) redirect(303, '/workspace');
		redirect(303, `/login?next=${encodeURIComponent(event.url.pathname + event.url.search)}`);
	}

	const response = await resolve(event);
	// Pages and data for signed-in people must not land in shared caches.
	if (locals.user && !response.headers.has('cache-control'))
		response.headers.set('cache-control', 'private, no-store');
	return response;
};

export const handle = sequence(authenticate, authorize);
