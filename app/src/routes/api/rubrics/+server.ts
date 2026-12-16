import { JEV_MODEL } from '$app/env/private';
import { requireRole, requireWorkspace } from '$lib/server/auth/guard';
import { db } from '$lib/server/db';
import { handle } from '$lib/server/http';
import { createRubric, listRubrics } from '$lib/server/rubrics';
import { str } from '$lib/jev-types';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = () =>
	handle(() => listRubrics(db, requireWorkspace().workspaceId));

export const POST: RequestHandler = async ({ request }) => {
	const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
	return handle(() => {
		const ws = requireRole({ checks: ['edit'] }, 'create check sets');
		return createRubric(db, ws, {
			name: str(body.name),
			description: str(body.description),
			jevModel: JEV_MODEL ?? 'jev-1.14.0'
		});
	}, 201);
};
