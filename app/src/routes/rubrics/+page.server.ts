import { redirect } from '@sveltejs/kit';
import { JEV_MODEL } from '$app/env/private';
import { permissions, requireRole, requireWorkspace } from '$lib/server/auth/guard';
import { db } from '$lib/server/db';
import { formAction } from '$lib/server/forms';
import { createRubric, listRubrics } from '$lib/server/rubrics';
import { str } from '$lib/jev-types';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async () => ({
	rubrics: await listRubrics(db, requireWorkspace().workspaceId),
	...permissions()
});

export const actions: Actions = {
	create: formAction(async ({ request }) => {
		const ws = requireRole({ checks: ['edit'] }, 'create check sets');
		const form = await request.formData();
		const { id } = await createRubric(db, ws, {
			name: str(form.get('name')),
			jevModel: JEV_MODEL ?? 'jev-1.14.0'
		});
		redirect(303, `/rubrics/${id}/v/1`);
	})
};
