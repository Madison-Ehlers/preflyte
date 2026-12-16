import { redirect } from '@sveltejs/kit';
import { auth } from '$lib/server/auth';
import { authFail } from '$lib/server/auth/fail';
import { isAPIError } from 'better-auth/api';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ params, request, locals, url }) => {
	if (!locals.user) redirect(303, `/login?next=${encodeURIComponent(url.pathname)}`);
	try {
		const inv = await auth.api.getInvitation({
			query: { id: params.id },
			headers: request.headers
		});
		return {
			invitation: {
				workspace: inv.organizationName,
				inviter: inv.inviterEmail,
				role: inv.role,
				email: inv.email
			},
			problem: null,
			signedInAs: locals.user.email
		};
	} catch (e) {
		if (!isAPIError(e)) throw e;
		const body = e.body as { message?: string } | undefined;
		return {
			invitation: null,
			problem: body?.message ?? 'This invite can’t be used.',
			signedInAs: locals.user.email
		};
	}
};

export const actions: Actions = {
	accept: async ({ params, request }) => {
		try {
			const res = await auth.api.acceptInvitation({
				body: { invitationId: params.id },
				headers: request.headers
			});
			if (res?.member)
				await auth.api.setActiveOrganization({
					body: { organizationId: res.member.organizationId },
					headers: request.headers
				});
		} catch (e) {
			return authFail(e);
		}
		redirect(303, '/rubrics');
	},
	decline: async ({ params, request }) => {
		try {
			await auth.api.rejectInvitation({
				body: { invitationId: params.id },
				headers: request.headers
			});
		} catch (e) {
			return authFail(e);
		}
		redirect(303, '/workspace');
	}
};
