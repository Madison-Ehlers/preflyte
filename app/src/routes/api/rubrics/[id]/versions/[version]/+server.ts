import { db } from '$lib/server/db';
import { handle, requireRole, versionParam, workspaceOf } from '$lib/server/http';
import { getVersion, saveDraft } from '$lib/server/rubrics';
import { toJevQuestions } from '$lib/jev-types';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = ({ params, locals }) =>
	handle(async () => {
		const v = await getVersion(db, workspaceOf(locals), params.id, versionParam(params.version));
		return { ...v, scoringQuestions: toJevQuestions(v.questions) };
	});

/** Replace a draft's settings and questions. */
export const PUT: RequestHandler = async ({ params, request, locals }) => {
	const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
	return handle(async () => {
		requireRole(locals, { checks: ['edit'] }, 'edit drafts');
		return saveDraft(db, workspaceOf(locals), params.id, versionParam(params.version), body);
	});
};
