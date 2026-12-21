import Anthropic from '@anthropic-ai/sdk';
import { ANTHROPIC_API_KEY } from '$app/env/private';
import { handle } from '$lib/server/http';
import { allow } from '$lib/server/rate-limit';
import { RubricError } from '$lib/server/rubrics';
import { explainChecks, parseTipBody, type Tip } from '$lib/server/tip';
import type { RequestHandler } from './$types';

const client = ANTHROPIC_API_KEY ? new Anthropic({ apiKey: ANTHROPIC_API_KEY }) : null;

/**
 * Tips for a flyte plan's failing checks: what each looks for, how to pass it, lines to add. Public like POST /api/check, so it is limited per client and by
 * size. Nothing is stored.
 */
export const POST: RequestHandler = async ({ request, getClientAddress }) => {
	const body: unknown = await request.json().catch(() => null);
	return handle(async () => {
		if (!allow(`tip:${getClientAddress()}`))
			throw new RubricError('Too many tips. Wait a minute and try again.', 429);
		if (!client) throw new RubricError('Tips are not set up on this server yet.', 503);
		const parsed = parseTipBody(body);
		if (typeof parsed === 'string') throw new RubricError(parsed, 400);

		let tips: Tip[];
		try {
			tips = await explainChecks(client, parsed);
		} catch (e) {
			if (e instanceof Anthropic.APIError) {
				console.error('tip: Claude API error', e.status, e.message);
				throw new RubricError("Couldn't get a tip. Try again.", 502);
			}
			throw e;
		}
		if (!tips.length) throw new RubricError("Couldn't get tips for this one.", 502);
		return { tips };
	});
};
