import { json } from '@sveltejs/kit';
import { db } from '$lib/server/db';
import { workspace } from '$lib/server/db/schema';
import { eq } from 'drizzle-orm';
import type { RequestHandler } from './$types';

/** Who you are and which workspace you act on: a quick way to check a key or session works. */
export const GET: RequestHandler = async ({ locals }) => {
	const [ws] = locals.workspaceId
		? await db
				.select({ id: workspace.id, name: workspace.name, slug: workspace.slug })
				.from(workspace)
				.where(eq(workspace.id, locals.workspaceId))
		: [];
	return json({
		via: locals.via ?? null,
		key: locals.apiKeyName ?? null,
		user: locals.user ? { name: locals.user.name, email: locals.user.email } : null,
		workspace: ws ?? null,
		role: locals.role ?? null
	});
};
