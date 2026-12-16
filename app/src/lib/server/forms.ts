// Form actions share one error policy (docs/standards/sveltekit.md): known errors become `fail(status,
// { error, details })` for the page to show; redirects, `error()` and anything unexpected are rethrown.

import { fail, type ActionFailure, type RequestEvent } from '@sveltejs/kit';
import { isAPIError } from 'better-auth/api';
import { RubricError } from '$lib/server/rubrics';

export type FormError = { error: string; details?: string[] };

export function toFailure(e: unknown): ActionFailure<FormError> {
	if (e instanceof RubricError) return fail(e.status, { error: e.message, details: e.details });
	if (isAPIError(e)) {
		const body = e.body as { message?: string } | undefined;
		return fail(e.statusCode || 400, { error: body?.message || e.message || 'That didn’t work.' });
	}
	throw e;
}

/** Wrap a form action so known errors come back as form failures. */
export function formAction<E extends RequestEvent, R>(fn: (event: E) => Promise<R>) {
	return async (event: E) => {
		try {
			return await fn(event);
		} catch (e) {
			return toFailure(e);
		}
	};
}
