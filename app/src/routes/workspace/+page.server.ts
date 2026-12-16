import { fail, redirect } from '@sveltejs/kit';
import { auth } from '$lib/server/auth';
import { authFail } from '$lib/server/auth/fail';
import { slugify } from '$lib/server/auth/workspaces';
import { can, ROLES, type Role } from '$lib/roles';
import { str } from '$lib/jev-types';
import type { Actions, PageServerLoad } from './$types';

const text = (form: FormData, key: string) => str(form.get(key)).trim();
const asRole = (v: string): Role | null => ((ROLES as string[]).includes(v) ? (v as Role) : null);

/** The current workspace: people, pending invites and (for admins) API keys. */
export const load: PageServerLoad = async ({ locals, request, url }) => {
	const headers = request.headers;
	const ws = locals.workspaceId;
	if (!ws) return { workspace: null, members: [], invitations: [], keys: [], role: null };

	const full = await auth.api.getFullOrganization({ query: { organizationId: ws }, headers });
	if (!full) return { workspace: null, members: [], invitations: [], keys: [], role: null };
	const role = locals.role ?? null;
	const canKeys = can(role, { apiKey: ['read'] });
	const keys = canKeys
		? (await auth.api.listApiKeys({ query: { organizationId: ws }, headers })).apiKeys.map((k) => ({
				id: k.id,
				name: k.name,
				start: k.start,
				createdAt: k.createdAt,
				lastRequest: k.lastRequest
			}))
		: [];

	return {
		origin: url.origin,
		workspace: { id: full.id, name: full.name, slug: full.slug },
		role,
		myUserId: locals.user!.id,
		members: full.members
			.map((m) => ({
				id: m.id,
				userId: m.userId,
				role: m.role,
				name: m.user.name,
				email: m.user.email,
				image: m.user.image ?? null
			}))
			.sort((a, b) => ROLES.indexOf(a.role) - ROLES.indexOf(b.role)),
		invitations: full.invitations
			.filter((i) => i.status === 'pending' && new Date(i.expiresAt) > new Date())
			.map((i) => ({ id: i.id, email: i.email, role: i.role, expiresAt: i.expiresAt })),
		keys
	};
};

export const actions: Actions = {
	/** Make a new workspace and switch to it. */
	create: async ({ request }) => {
		const form = await request.formData();
		const name = text(form, 'name');
		if (!name) return fail(400, { error: 'Give the workspace a name.' });
		try {
			await auth.api.createOrganization({
				body: { name, slug: slugify(name) },
				headers: request.headers
			});
		} catch (e) {
			return authFail(e);
		}
		redirect(303, '/workspace');
	},

	switch: async ({ request }) => {
		const form = await request.formData();
		try {
			await auth.api.setActiveOrganization({
				body: { organizationId: text(form, 'workspaceId') },
				headers: request.headers
			});
		} catch (e) {
			return authFail(e);
		}
		const back = text(form, 'back');
		redirect(303, back.startsWith('/') && !back.startsWith('//') ? back : '/rubrics');
	},

	rename: async ({ request, locals }) => {
		const name = text(await request.formData(), 'name');
		if (!name) return fail(400, { error: 'Give the workspace a name.' });
		try {
			await auth.api.updateOrganization({
				body: { organizationId: locals.workspaceId, data: { name } },
				headers: request.headers
			});
		} catch (e) {
			return authFail(e);
		}
		return { renamed: true };
	},

	invite: async ({ request, locals }) => {
		const form = await request.formData();
		const email = text(form, 'email').toLowerCase();
		const role = asRole(text(form, 'role')) ?? 'member';
		if (!email.includes('@')) return fail(400, { error: 'Enter the email they sign in with.' });
		try {
			const inv = await auth.api.createInvitation({
				body: { email, role, organizationId: locals.workspaceId, resend: true },
				headers: request.headers
			});
			return { invited: { email, id: inv.id } };
		} catch (e) {
			return authFail(e);
		}
	},

	cancelInvite: async ({ request }) => {
		try {
			await auth.api.cancelInvitation({
				body: { invitationId: text(await request.formData(), 'invitationId') },
				headers: request.headers
			});
		} catch (e) {
			return authFail(e);
		}
		return { cancelled: true };
	},

	setRole: async ({ request, locals }) => {
		const form = await request.formData();
		const role = asRole(text(form, 'role'));
		if (!role) return fail(400, { error: 'Pick a role.' });
		try {
			await auth.api.updateMemberRole({
				body: { memberId: text(form, 'memberId'), role, organizationId: locals.workspaceId },
				headers: request.headers
			});
		} catch (e) {
			return authFail(e);
		}
		return { roleChanged: true };
	},

	remove: async ({ request, locals }) => {
		try {
			await auth.api.removeMember({
				body: {
					memberIdOrEmail: text(await request.formData(), 'memberId'),
					organizationId: locals.workspaceId
				},
				headers: request.headers
			});
		} catch (e) {
			return authFail(e);
		}
		return { removed: true };
	},

	leave: async ({ request, locals }) => {
		try {
			await auth.api.leaveOrganization({
				body: { organizationId: locals.workspaceId! },
				headers: request.headers
			});
		} catch (e) {
			return authFail(e);
		}
		redirect(303, '/workspace');
	},

	/** The key is shown once, here; only a hash is stored. */
	createKey: async ({ request, locals }) => {
		const name = text(await request.formData(), 'name');
		if (!name) return fail(400, { error: 'Name the key after who or what uses it.' });
		try {
			const created = await auth.api.createApiKey({
				body: { name, organizationId: locals.workspaceId },
				headers: request.headers
			});
			return { newKey: { name, key: created.key } };
		} catch (e) {
			return authFail(e);
		}
	},

	revokeKey: async ({ request }) => {
		try {
			await auth.api.deleteApiKey({
				body: { keyId: text(await request.formData(), 'keyId') },
				headers: request.headers
			});
		} catch (e) {
			return authFail(e);
		}
		return { revoked: true };
	}
};
