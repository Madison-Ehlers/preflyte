import { json } from '@sveltejs/kit';
import { JevError } from './jev';
import { RubricError } from './rubrics';
import { can } from '$lib/roles';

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

/** Responses don't expose which scoring model a version is pinned to; it stays in the database. */
function stripModel<T>(data: T): T {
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

/** The workspace this request acts on. hooks.server.ts guarantees one on every protected route. */
export function workspaceOf(locals: App.Locals) {
	if (!locals.workspaceId) throw new RubricError('No workspace for this request.', 401);
	return locals.workspaceId;
}

/** Throw 403 unless the caller's role allows the action. */
export function requireRole(locals: App.Locals, action: Parameters<typeof can>[1], what: string) {
	if (!can(locals.role, action))
		throw new RubricError(`Your role in this workspace can’t ${what}. Ask an admin.`, 403);
}
