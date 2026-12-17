import { error, redirect } from '@sveltejs/kit';
import { permissions, requireRole, requireWorkspace } from '$lib/server/auth/guard';
import { db } from '$lib/server/db';
import { formAction } from '$lib/server/forms';
import { stripModel, versionParam } from '$lib/server/http';
import {
	getRubric,
	getVersion,
	newDraft,
	publishDraft,
	RubricError,
	saveDraft
} from '$lib/server/rubrics';
import { str, toJevQuestions, type QuestionInput } from '$lib/jev-types';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ params }) => {
	try {
		const ws = requireWorkspace().workspaceId;
		const rubric = await getRubric(db, ws, params.id);
		const version = await getVersion(db, ws, params.id, versionParam(params.version));
		const questions = version.questions as unknown as (QuestionInput & { id: string })[];
		return stripModel({
			rubric,
			version,
			questions,
			scoringQuestions: toJevQuestions(questions),
			...permissions()
		});
	} catch (e) {
		if (e instanceof RubricError) error(e.status, e.message);
		throw e;
	}
};

async function save(ws: string, params: { id: string; version: string }, form: FormData) {
	const draft = JSON.parse(str(form.get('draft'), '{}')) as Record<string, unknown>;
	await saveDraft(db, ws, params.id, versionParam(params.version), draft);
}

export const actions: Actions = {
	save: formAction(async ({ params, request }) => {
		const ws = requireRole({ checks: ['edit'] }, 'edit drafts');
		await save(ws, params, await request.formData());
		return { saved: true };
	}),
	publish: formAction(async ({ params, request }) => {
		const ws = requireRole({ checks: ['edit', 'publish'] }, 'publish');
		await save(ws, params, await request.formData());
		await publishDraft(db, ws, params.id, versionParam(params.version));
		return { published: true };
	}),
	newVersion: formAction(async ({ params }) => {
		const ws = requireRole({ checks: ['edit'] }, 'start drafts');
		const { version } = await newDraft(db, ws, params.id);
		redirect(303, `/rubrics/${params.id}/v/${version}`);
	})
};
