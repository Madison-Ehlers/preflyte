// The check every new person finds in their first workspace: the front page's starter questions (done,
// bounded, verifiable) as one published check set, so Preflyte is useful before they build their own.

import { and, eq } from 'drizzle-orm';
import { PASS_SCORE, STARTER_CHECKS } from '$lib/preflight';
import type { QuestionInput } from '$lib/jev-types';
import { rubric } from './db/schema';
import { createRubric, publishDraft, saveDraft, type Db } from './rubrics';

export const STARTER_CHECK_NAME = 'Starter check';

/** The starter questions, worded exactly as on the front page. */
export function starterQuestions(): QuestionInput[] {
	return STARTER_CHECKS.map((c) => ({
		key: c.id,
		type: 'noul',
		instructions: c.question,
		criteria: null,
		weight: c.weight,
		threshold: c.threshold,
		required: c.required
	}));
}

/** Create and publish the starter check in a workspace, unless it already has one. Returns its id. */
export async function seedStarterCheck(db: Db, ws: string, jevModel: string) {
	const [existing] = await db
		.select({ id: rubric.id })
		.from(rubric)
		.where(and(eq(rubric.name, STARTER_CHECK_NAME), eq(rubric.workspaceId, ws)));
	if (existing) return existing.id;

	const created = await createRubric(db, ws, {
		name: STARTER_CHECK_NAME,
		description: 'Is the ticket done, bounded and verifiable? Edit it, or build your own checks.',
		jevModel
	});
	await saveDraft(db, ws, created.id, 1, { passScore: PASS_SCORE, questions: starterQuestions() });
	await publishDraft(db, ws, created.id, 1);
	return created.id;
}
