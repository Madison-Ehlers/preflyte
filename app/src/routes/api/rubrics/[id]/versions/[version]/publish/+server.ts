import { requireRole } from '$lib/server/auth/guard';
import { db } from '$lib/server/db';
import { handle, versionParam } from '$lib/server/http';
import { publishDraft } from '$lib/server/rubrics';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = ({ params }) =>
	handle(() => {
		const ws = requireRole({ checks: ['publish'] }, 'publish');
		return publishDraft(db, ws, params.id, versionParam(params.version));
	});
