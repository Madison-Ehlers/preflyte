import { fail, redirect } from '@sveltejs/kit';
import { auth } from '$lib/server/auth';
import { requireRole, requireUser } from '$lib/server/auth/guard';
import { slugify } from '$lib/server/auth/workspaces';
import { formAction } from '$lib/server/forms';
import { safeRedirectPath } from '$lib/server/http';
import { can, parseRole, ROLES } from '$lib/roles';
import { str } from '$lib/jev-types';
import type { Actions, PageServerLoad } from './$types';

// Better Auth checks membership and permissions on every call below as well; the guards make each action's
// rule visible here and fail early with our own message (docs/standards/auth.md).

const field = (form: FormData, key: string) => str(form.get(key)).trim();
const empty = { workspace: null, members: [], invitations: [], keys: [], role: null };

/** The current workspace: people, pending invites and (for admins) API keys. */
export const load: PageServerLoad = async ({ locals, request, url }) => {
	const user = requireUser();
	const ws = locals.workspaceId;
	if (!ws) return { ...empty, myUserId: user.id };

	const headers = request.headers;
	const full = await auth.api.getFullOrganization({ query: { organizationId: ws }, headers });
	if (!full) return { ...empty, myUserId: user.id };
	const role = locals.role ?? null;
	const keys = can(role, { apiKey: ['read'] })
		? (await auth.api.listApiKeys({ query: { organizationId: ws }, headers })).apiKeys.map((k) => ({
				id: k.id,
				name: k.name,
				start: k.start,
				lastRequest: k.lastRequest
			}))
		: [];

	return {
		origin: url.origin,
		workspace: { id: full.id, name: full.name, slug: full.slug },
		role,
		myUserId: user.id,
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
			.map((i) => ({ id: i.id, email: i.email, role: i.role })),
		keys
	};
};

export const actions: Actions = {
	/** Make a new workspace and switch to it. Anyone signed in may. */
	create: formAction(async ({ request }) => {
		requireUser();
		const name = field(await request.formData(), 'name');
		if (!name) return fail(400, { error: 'Give the workspace a name.' });
		await auth.api.createOrganization({
			body: { name, slug: slugify(name) },
			headers: request.headers
		});
		redirect(303, '/workspace');
	}),

	switch: formAction(async ({ request }) => {
		requireUser();
		const form = await request.formData();
		await auth.api.setActiveOrganization({
			body: { organizationId: field(form, 'workspaceId') },
			headers: request.headers
		});
		redirect(303, safeRedirectPath(form.get('back')));
	}),

	rename: formAction(async ({ request }) => {
		const ws = requireRole({ organization: ['update'] }, 'rename the workspace');
		const name = field(await request.formData(), 'name');
		if (!name) return fail(400, { error: 'Give the workspace a name.' });
		await auth.api.updateOrganization({
			body: { organizationId: ws, data: { name } },
			headers: request.headers
		});
		return { renamed: true };
	}),

	invite: formAction(async ({ request }) => {
		const ws = requireRole({ invitation: ['create'] }, 'invite people');
		const form = await request.formData();
		const email = field(form, 'email').toLowerCase();
		const role = parseRole(field(form, 'role')) ?? 'member';
		if (!email.includes('@')) return fail(400, { error: 'Enter the email they sign in with.' });
		const inv = await auth.api.createInvitation({
			body: { email, role, organizationId: ws, resend: true },
			headers: request.headers
		});
		return { invited: { email, id: inv.id } };
	}),

	cancelInvite: formAction(async ({ request }) => {
		requireRole({ invitation: ['cancel'] }, 'cancel invites');
		await auth.api.cancelInvitation({
			body: { invitationId: field(await request.formData(), 'invitationId') },
			headers: request.headers
		});
		return { cancelled: true };
	}),

	setRole: formAction(async ({ request }) => {
		const ws = requireRole({ member: ['update'] }, 'change roles');
		const form = await request.formData();
		const role = parseRole(field(form, 'role'));
		if (!role) return fail(400, { error: 'Pick a role.' });
		await auth.api.updateMemberRole({
			body: { memberId: field(form, 'memberId'), role, organizationId: ws },
			headers: request.headers
		});
		return { roleChanged: true };
	}),

	remove: formAction(async ({ request }) => {
		const ws = requireRole({ member: ['delete'] }, 'remove people');
		await auth.api.removeMember({
			body: { memberIdOrEmail: field(await request.formData(), 'memberId'), organizationId: ws },
			headers: request.headers
		});
		return { removed: true };
	}),

	leave: formAction(async ({ request, locals }) => {
		requireUser();
		if (!locals.workspaceId) return fail(400, { error: 'You’re not in a workspace.' });
		await auth.api.leaveOrganization({
			body: { organizationId: locals.workspaceId },
			headers: request.headers
		});
		redirect(303, '/workspace');
	}),

	/** The key is shown once, here; only a hash is stored. */
	createKey: formAction(async ({ request }) => {
		const ws = requireRole({ apiKey: ['create'] }, 'make API keys');
		const name = field(await request.formData(), 'name');
		if (!name) return fail(400, { error: 'Name the key after who or what uses it.' });
		const created = await auth.api.createApiKey({
			body: { name, organizationId: ws },
			headers: request.headers
		});
		return { newKey: { name, key: created.key } };
	}),

	revokeKey: formAction(async ({ request }) => {
		requireRole({ apiKey: ['delete'] }, 'revoke API keys');
		await auth.api.deleteApiKey({
			body: { keyId: field(await request.formData(), 'keyId') },
			headers: request.headers
		});
		return { revoked: true };
	})
};
