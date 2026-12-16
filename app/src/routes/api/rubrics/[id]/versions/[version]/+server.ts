import { requireRole, requireWorkspace } from '$lib/server/auth/guard';
import { db } from '$lib/server/db';
import { handle, versionParam } from '$lib/server/http';
import { getVersion, saveDraft } from '$lib/server/rubrics';
import { toJevQuestions } from '$lib/jev-types';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = ({ params }) =>
	handle(async () => {
		const ws = requireWorkspace().workspaceId;
		const v = await getVersion(db, ws, params.id, versionParam(params.version));
		return { ...v, scoringQuestions: toJevQuestions(v.questions) };
	});

/** Replace a draft's settings and questions. */
export const PUT: RequestHandler = async ({ params, request }) => {
	const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
	return handle(() => {
		const ws = requireRole({ checks: ['edit'] }, 'edit drafts');
		return saveDraft(db, ws, params.id, versionParam(params.version), body);
	});
};
