import { error, fail, redirect } from '@sveltejs/kit';
import { db } from '$lib/server/db';
import {
	getRubric,
	getVersion,
	newDraft,
	publishDraft,
	RubricError,
	saveDraft
} from '$lib/server/rubrics';
import { LIBRARY } from '$lib/library';
import { str, toJevQuestions, type QuestionInput } from '$lib/jev-types';
import { requireRole, workspaceOf } from '$lib/server/http';
import { can } from '$lib/roles';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ params, locals }) => {
	try {
		const ws = workspaceOf(locals);
		const rubric = await getRubric(db, ws, params.id);
		const version = await getVersion(db, ws, params.id, Number(params.version));
		const questions = version.questions as unknown as (QuestionInput & { id: string })[];
		return {
			rubric,
			version,
			questions,
			scoringQuestions: toJevQuestions(questions),
			library: LIBRARY,
			canEdit: can(locals.role, { checks: ['edit'] }),
			canPublish: can(locals.role, { checks: ['publish'] })
		};
	} catch (e) {
		if (e instanceof RubricError) error(e.status, e.message);
		throw e;
	}
};

async function save(locals: App.Locals, params: { id: string; version: string }, form: FormData) {
	requireRole(locals, { checks: ['edit'] }, 'edit drafts');
	const draft = JSON.parse(str(form.get('draft'), '{}')) as Record<string, unknown>;
	await saveDraft(db, workspaceOf(locals), params.id, Number(params.version), draft);
}

function failWith(e: unknown) {
	if (e instanceof RubricError) return fail(e.status, { error: e.message, details: e.details });
	throw e;
}

export const actions: Actions = {
	save: async ({ params, request, locals }) => {
		try {
			await save(locals, params, await request.formData());
			return { saved: true };
		} catch (e) {
			return failWith(e);
		}
	},
	publish: async ({ params, request, locals }) => {
		try {
			requireRole(locals, { checks: ['publish'] }, 'publish');
			await save(locals, params, await request.formData());
			await publishDraft(db, workspaceOf(locals), params.id, Number(params.version));
			return { published: true };
		} catch (e) {
			return failWith(e);
		}
	},
	newVersion: async ({ params, locals }) => {
		let version: number;
		try {
			requireRole(locals, { checks: ['edit'] }, 'start drafts');
			version = (await newDraft(db, workspaceOf(locals), params.id)).version;
		} catch (e) {
			return failWith(e);
		}
		redirect(303, `/rubrics/${params.id}/v/${version}`);
	}
};
