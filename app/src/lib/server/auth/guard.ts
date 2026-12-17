// The per-route half of auth (docs/standards/auth.md): hooks.server.ts decides who is calling; every load,
// action and endpoint that touches workspace data calls these before it does anything.

import { getRequestEvent } from '$app/server';
import { can } from '$lib/roles';
import { RubricError } from '$lib/server/rubrics';

/** The caller's workspace and role. Throws 401 if there is none (the hook should already have stopped it). */
export function requireWorkspace() {
	const { locals } = getRequestEvent();
	if (!locals.workspaceId) throw new RubricError('Sign in, or send a workspace API key.', 401);
	return { workspaceId: locals.workspaceId, role: locals.role ?? null, user: locals.user ?? null };
}

/** The signed-in person. Throws 401 for API-key callers and anonymous ones. */
export function requireUser() {
	const { locals } = getRequestEvent();
	if (!locals.user) throw new RubricError('Sign in first.', 401);
	return locals.user;
}

/** Throws 403 unless the caller's role allows the action. `what` finishes "Your role can't …". */
export function requireRole(action: Parameters<typeof can>[1], what: string) {
	const { role, workspaceId } = requireWorkspace();
	if (!can(role, action))
		throw new RubricError(`Your role in this workspace can’t ${what}. Ask an admin.`, 403);
	return workspaceId;
}

/** For pages: what the caller may do, to show or hide controls. Hiding is a courtesy, not security. */
export function permissions() {
	const { role } = requireWorkspace();
	return {
		canEdit: can(role, { checks: ['edit'] }),
		canPublish: can(role, { checks: ['publish'] })
	};
}
