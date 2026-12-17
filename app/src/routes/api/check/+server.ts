import { json } from '@sveltejs/kit';
import { JEV_API_KEY, JEV_MODEL } from '$app/env/private';
import { PASS_SCORE } from '$lib/preflight';
import {
	buildCheckRequest,
	checkQuestions,
	parseCheckBody,
	readCheckResponse
} from '$lib/server/check';
import { JevError } from '$lib/server/jev';
import { jev } from '$lib/server/jev-client';
import { allow } from '$lib/server/rate-limit';
import type { RequestHandler } from './$types';

/**
 * Score text against the caller's checks. Public, because the home page calls it without an API key, so it
 * is limited per client (see rate-limit.ts) and by size (see LIMITS). Nothing is stored.
 */
export const POST: RequestHandler = async ({ request, getClientAddress }) => {
	if (!allow(getClientAddress()))
		return json({ error: 'Too many checks. Wait a minute and try again.' }, { status: 429 });
	if (!JEV_API_KEY)
		return json({ error: 'Scoring is not set up on this server yet.' }, { status: 503 });

	const parsed = parseCheckBody(await request.json().catch(() => null));
	if (typeof parsed === 'string') return json({ error: parsed }, { status: 400 });

	try {
		const checks = checkQuestions(parsed.checks);
		const res = await jev(buildCheckRequest(parsed.text, checks, JEV_MODEL ?? 'jev-1.14.0'));
		return json(readCheckResponse(parsed.text, checks, res, PASS_SCORE));
	} catch (e) {
		if (e instanceof JevError) return json({ error: e.message }, { status: 502 });
		throw e;
	}
};
