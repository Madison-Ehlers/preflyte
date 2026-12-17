import { JEV_API_KEY, JEV_MODEL } from '$app/env/private';
import { PASS_SCORE } from '$lib/preflight';
import {
	buildCheckRequest,
	checkQuestions,
	parseCheckBody,
	readCheckResponse
} from '$lib/server/check';
import { handle } from '$lib/server/http';
import { jev } from '$lib/server/jev-client';
import { allow } from '$lib/server/rate-limit';
import { RubricError } from '$lib/server/rubrics';
import type { RequestHandler } from './$types';

/**
 * Score text against the caller's checks. Public, because the home page calls it without an API key, so it
 * is limited per client (see rate-limit.ts) and by size (see LIMITS). Nothing is stored.
 */
export const POST: RequestHandler = async ({ request, getClientAddress }) => {
	const body: unknown = await request.json().catch(() => null);
	return handle(async () => {
		if (!allow(getClientAddress()))
			throw new RubricError('Too many checks. Wait a minute and try again.', 429);
		if (!JEV_API_KEY) throw new RubricError('Scoring is not set up on this server yet.', 503);
		const parsed = parseCheckBody(body);
		if (typeof parsed === 'string') throw new RubricError(parsed, 400);

		const checks = checkQuestions(parsed.checks);
		const res = await jev(buildCheckRequest(parsed.text, checks, JEV_MODEL));
		return readCheckResponse(parsed.text, checks, res, PASS_SCORE);
	});
};
