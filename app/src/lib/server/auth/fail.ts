import { fail } from '@sveltejs/kit';
import { isAPIError } from 'better-auth/api';
import { RubricError } from '$lib/server/rubrics';

/** Turn a Better Auth (or our own) error into a form failure with a readable message; rethrow anything else. */
export function authFail(e: unknown) {
	if (isAPIError(e)) {
		const body = e.body as { message?: string } | undefined;
		return fail(e.statusCode || 400, { error: body?.message || e.message || 'That didn’t work.' });
	}
	if (e instanceof RubricError) return fail(e.status, { error: e.message });
	throw e;
}
