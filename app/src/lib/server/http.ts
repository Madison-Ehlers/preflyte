import { json } from '@sveltejs/kit';
import { JevError } from './jev';
import { RubricError } from './rubrics';

/** Turn known errors into JSON responses; rethrow anything else. */
export async function handle<T>(fn: () => Promise<T>, status = 200) {
	try {
		return json(stripModel(await fn()), { status });
	} catch (e) {
		if (e instanceof RubricError)
			return json({ error: e.message, details: e.details }, { status: e.status });
		if (e instanceof JevError) return json({ error: e.message }, { status: 502 });
		throw e;
	}
}

/** Responses and page data don't expose which scoring model a version is pinned to; it stays in the database. */
export function stripModel<T>(data: T): T {
	return JSON.parse(
		JSON.stringify(data, (k, v: unknown) => (k === 'jevModel' ? undefined : v))
	) as T;
}

export function versionParam(v: string) {
	const n = Number(v);
	if (!Number.isInteger(n) || n < 1)
		throw new RubricError('Version must be a positive whole number.', 400);
	return n;
}

/** `version`: a published version number (or numeric string), or omitted / "latest" for the latest published one. */
export function parseVersion(v: unknown): number | undefined {
	if (v === undefined || v === null || v === '' || v === 'latest') return undefined;
	const n = typeof v === 'number' ? v : typeof v === 'string' ? Number(v) : NaN;
	if (!Number.isInteger(n) || n < 1)
		throw new RubricError('version must be a positive whole number or "latest".');
	return n;
}

/**
 * A same-site path to send someone to after sign-in or a switch, or the fallback. Rejects absolute URLs,
 * protocol-relative `//host` and `/\host`, so user input can't bounce people to another site.
 */
export function safeRedirectPath(raw: unknown, fallback = '/rubrics') {
	return typeof raw === 'string' && /^\/(?![/\\])/.test(raw) ? raw : fallback;
}
