import { JEV_MODEL } from '$app/env/private';
import { db } from '$lib/server/db';
import { handle, requireRole, workspaceOf } from '$lib/server/http';
import { createRubric, listRubrics } from '$lib/server/rubrics';
import { str } from '$lib/jev-types';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = ({ locals }) =>
	handle(async () => listRubrics(db, workspaceOf(locals)));

export const POST: RequestHandler = async ({ request, locals }) => {
	const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
	return handle(async () => {
		requireRole(locals, { checks: ['edit'] }, 'create check sets');
		return createRubric(db, workspaceOf(locals), {
			name: str(body.name),
			description: str(body.description),
			jevModel: JEV_MODEL ?? 'jev-1.14.0'
		});
	}, 201);
};
