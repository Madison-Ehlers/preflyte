import { redirect } from '@sveltejs/kit';
import { JEV_MODEL } from '$app/env/private';
import { permissions, requireRole, requireWorkspace } from '$lib/server/auth/guard';
import { db } from '$lib/server/db';
import { formAction } from '$lib/server/forms';
import { stripModel } from '$lib/server/http';
import { createRubric, getVersion, listRubrics } from '$lib/server/rubrics';
import { str } from '$lib/jev-types';
import { fromQuestions } from '$lib/preflight';
import type { Actions, PageServerLoad } from './$types';

/** The workspace's check sets, and one of them (`?set=`, else the newest live one) ready to try. */
export const load: PageServerLoad = async ({ url }) => {
	const ws = requireWorkspace().workspaceId;
	const rubrics = await listRubrics(db, ws);
	const chosen =
		rubrics.find((r) => r.id === url.searchParams.get('set')) ??
		rubrics.find((r) => r.published) ??
		rubrics[0];
	const v = chosen && (chosen.published ?? chosen.draft);
	const version = v && (await getVersion(db, ws, chosen.id, v.version));
	return stripModel({
		rubrics,
		trying: version
			? {
					id: chosen.id,
					name: chosen.name,
					version: version.version,
					status: version.status,
					passScore: version.passScore,
					checks: fromQuestions(version.questions)
				}
			: null,
		...permissions()
	});
};

export const actions: Actions = {
	create: formAction(async ({ request }) => {
		const ws = requireRole({ checks: ['edit'] }, 'create check sets');
		const form = await request.formData();
		const { id } = await createRubric(db, ws, {
			name: str(form.get('name')),
			jevModel: JEV_MODEL
		});
		redirect(303, `/rubrics/${id}/v/1`);
	})
};
