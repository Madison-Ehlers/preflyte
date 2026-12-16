import { db } from '$lib/server/db';
import { handle, requireRole, workspaceOf } from '$lib/server/http';
import { getRubric, newDraft } from '$lib/server/rubrics';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = ({ params, locals }) =>
	handle(async () => (await getRubric(db, workspaceOf(locals), params.id)).versions);

export const POST: RequestHandler = ({ params, locals }) =>
	handle(async () => {
		requireRole(locals, { checks: ['edit'] }, 'start drafts');
		return newDraft(db, workspaceOf(locals), params.id);
	}, 201);
