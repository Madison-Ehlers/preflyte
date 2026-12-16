import { db } from '$lib/server/db';
import { handle, requireRole, versionParam, workspaceOf } from '$lib/server/http';
import { publishDraft } from '$lib/server/rubrics';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = ({ params, locals }) =>
	handle(async () => {
		requireRole(locals, { checks: ['publish'] }, 'publish');
		return publishDraft(db, workspaceOf(locals), params.id, versionParam(params.version));
	});
