import { fail, redirect } from '@sveltejs/kit';
import { JEV_MODEL } from '$app/env/private';
import { db } from '$lib/server/db';
import { str } from '$lib/jev-types';
import { createRubric, listRubrics, RubricError } from '$lib/server/rubrics';
import { requireRole, workspaceOf } from '$lib/server/http';
import { can } from '$lib/roles';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals }) => ({
	rubrics: await listRubrics(db, workspaceOf(locals)),
	canEdit: can(locals.role, { checks: ['edit'] })
});

export const actions: Actions = {
	create: async ({ request, locals }) => {
		const form = await request.formData();
		let id: string;
		try {
			requireRole(locals, { checks: ['edit'] }, 'create check sets');
			id = (
				await createRubric(db, workspaceOf(locals), {
					name: str(form.get('name')),
					jevModel: JEV_MODEL ?? 'jev-1.14.0'
				})
			).id;
		} catch (e) {
			if (e instanceof RubricError) return fail(e.status, { error: e.message });
			throw e;
		}
		redirect(303, `/rubrics/${id}/v/1`);
	}
};
