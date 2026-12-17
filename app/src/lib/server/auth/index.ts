// Sign-in, workspaces, roles and workspace API keys, via Better Auth.
// See docs/architecture/08-users-and-workspaces.md.

import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { organization } from 'better-auth/plugins';
import { apiKey } from '@better-auth/api-key';
import { sveltekitCookies } from 'better-auth/svelte-kit';
import { getRequestEvent } from '$app/server';
import { building, dev } from '$app/env';
import {
	BETTER_AUTH_SECRET,
	BETTER_AUTH_URL,
	GOOGLE_CLIENT_ID,
	GOOGLE_CLIENT_SECRET
} from '$app/env/private';
import { db } from '$lib/server/db';
import * as schema from '$lib/server/db/schema';
import { ac, roles } from '$lib/roles';
import { activeWorkspaceFor, setUpNewUser } from './workspaces';

export const API_KEY_PREFIX = 'pf_';

const DEV_SECRET = 'preflyte-dev-only-secret-do-not-use-in-production';

if (!BETTER_AUTH_SECRET && !dev && !building)
	console.warn('[auth] BETTER_AUTH_SECRET is not set: sign-in is disabled until it is.');

export const googleEnabled = Boolean(GOOGLE_CLIENT_ID && GOOGLE_CLIENT_SECRET);
/** Email + password is only for local development and tests, where there is no Google client. */
export const passwordEnabled = dev;
export const authConfigured = Boolean(BETTER_AUTH_SECRET) || dev;

export const auth = betterAuth({
	appName: 'Preflyte',
	// Set BETTER_AUTH_URL per deployment. Without it, the request's own host is used, if it is one of ours.
	baseURL: BETTER_AUTH_URL || {
		allowedHosts: ['localhost:*', '127.0.0.1:*', 'preflyte.app', '*.preflyte.app', '*.vercel.app'],
		protocol: dev ? 'http' : 'https'
	},
	secret: BETTER_AUTH_SECRET || DEV_SECRET,
	database: drizzleAdapter(db, { provider: 'pg', schema }),
	advanced: { database: { generateId: 'uuid' } },
	socialProviders: googleEnabled
		? {
				google: {
					clientId: GOOGLE_CLIENT_ID!,
					clientSecret: GOOGLE_CLIENT_SECRET!,
					// Let people with several Google accounts pick the work one.
					prompt: 'select_account'
				}
			}
		: {},
	emailAndPassword: { enabled: passwordEnabled },
	// Server-side sessions: sign-out and removal revoke at once. 7 days, refreshed daily while in use.
	session: {
		expiresIn: 60 * 60 * 24 * 7,
		updateAge: 60 * 60 * 24
	},
	databaseHooks: {
		user: {
			create: {
				after: async (user) => {
					await setUpNewUser(db, user);
				}
			}
		},
		session: {
			create: {
				before: async (s) => ({
					data: { ...s, activeOrganizationId: await activeWorkspaceFor(db, s.userId) }
				})
			}
		}
	},
	plugins: [
		organization({
			ac,
			roles,
			creatorRole: 'owner',
			allowUserToCreateOrganization: true,
			invitationExpiresIn: 60 * 60 * 24 * 7,
			cancelPendingInvitationsOnReInvite: true,
			// No email service yet: whoever invites copies the link from the workspace page.
			sendInvitationEmail: async () => {},
			schema: { organization: { modelName: 'workspace' } }
		}),
		apiKey({
			references: 'organization',
			defaultPrefix: API_KEY_PREFIX,
			requireName: true,
			maximumNameLength: 64,
			rateLimit: { enabled: false }
		}),
		// Must stay last: copies cookies set by server-side auth calls onto the SvelteKit response.
		sveltekitCookies(getRequestEvent)
	]
});

export type Session = typeof auth.$Infer.Session;
