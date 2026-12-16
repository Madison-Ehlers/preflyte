import { redirect } from '@sveltejs/kit';
import { isAPIError } from 'better-auth/api';
import { auth } from '$lib/server/auth';
import { requireUser } from '$lib/server/auth/guard';
import { formAction } from '$lib/server/forms';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ params, request, url, locals }) => {
	if (!locals.user) redirect(303, `/login?next=${encodeURIComponent(url.pathname)}`);
	const user = requireUser();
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
			signedInAs: user.email
		};
	} catch (e) {
		if (!isAPIError(e)) throw e;
		const body = e.body as { message?: string } | undefined;
		return {
			invitation: null,
			problem: body?.message ?? 'This invite can’t be used.',
			signedInAs: user.email
		};
	}
};

export const actions: Actions = {
	accept: formAction(async ({ params, request }) => {
		requireUser();
		const res = await auth.api.acceptInvitation({
			body: { invitationId: params.id },
			headers: request.headers
		});
		if (res?.member)
			await auth.api.setActiveOrganization({
				body: { organizationId: res.member.organizationId },
				headers: request.headers
			});
		redirect(303, '/rubrics');
	}),
	decline: formAction(async ({ params, request }) => {
		requireUser();
		await auth.api.rejectInvitation({
			body: { invitationId: params.id },
			headers: request.headers
		});
		redirect(303, '/workspace');
	})
};
