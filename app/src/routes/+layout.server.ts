import { workspacesOf } from '$lib/server/auth/workspaces';
import { db } from '$lib/server/db';
import type { LayoutServerLoad } from './$types';

/** Who is signed in and their workspaces, for the header. Nothing for signed-out visitors. */
export const load: LayoutServerLoad = async ({ locals }) => {
	if (!locals.user) return { me: null };
	const workspaces = await workspacesOf(db, locals.user.id);
	return {
		me: {
			name: locals.user.name,
			email: locals.user.email,
			image: locals.user.image ?? null,
			role: locals.role ?? null,
			workspaceId: locals.workspaceId ?? null,
			workspaces
		}
	};
};
