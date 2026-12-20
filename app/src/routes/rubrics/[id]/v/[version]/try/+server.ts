import { JEV_API_KEY } from '$app/env/private';
import { requireWorkspace } from '$lib/server/auth/guard';
import {
	buildCheckRequest,
	parseTryText,
	readCheckResponse,
	type TryQuestion
} from '$lib/server/check';
import { db } from '$lib/server/db';
import { handle, versionParam } from '$lib/server/http';
import { jev } from '$lib/server/jev-client';
import { allow } from '$lib/server/rate-limit';
import { getVersion, RubricError } from '$lib/server/rubrics';
import type { RequestHandler } from './$types';

/**
 * Try a prompt against one of the workspace's check sets, as the checks page does while you type. Drafts can
 * be tried too. Nothing is stored; use POST /api/score to score and keep a flight plan's result.
 */
export const POST: RequestHandler = async ({ params, request, setHeaders }) => {
	setHeaders({ 'cache-control': 'private, no-store' });
	const body: unknown = await request.json().catch(() => null);
	return handle(async () => {
		const { workspaceId, user } = requireWorkspace();
		if (!allow(`try:${user?.id ?? workspaceId}`))
			throw new RubricError('Too many checks. Wait a minute and try again.', 429);
		const parsed = parseTryText(body);
		if (typeof parsed === 'string') throw new RubricError(parsed, 400);

		const version = await getVersion(db, workspaceId, params.id, versionParam(params.version));
		const questions = version.questions as unknown as TryQuestion[];
		if (!questions.length) throw new RubricError('This check set has no questions yet.', 422);
		if (!JEV_API_KEY) throw new RubricError('Scoring is not set up on this server yet.', 503);

		const res = await jev(buildCheckRequest(parsed.text, questions, version.jevModel));
		return readCheckResponse(parsed.text, questions, res, version.passScore);
	});
};
