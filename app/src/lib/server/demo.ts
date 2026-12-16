// Starter checks used by /api/score when a call names no check set.

import { LIBRARY } from '$lib/library';
import { and, eq } from 'drizzle-orm';
import { rubric } from './db/schema';
import { createRubric, publishDraft, saveDraft, type Db } from './rubrics';

export const DEMO_RUBRIC_NAME = 'Demo: agent-ready ticket';

const DEMO_QUESTIONS = [
	'scope.single_unit',
	'ac.present',
	'ac.testable',
	'verify.how',
	'verify.no_open_questions',
	'context.problem'
];

/** Create and publish the workspace's demo rubric from the question library, or return the existing one. */
export async function seedDemoRubric(db: Db, ws: string, jevModel: string) {
	const [existing] = await db
		.select()
		.from(rubric)
		.where(and(eq(rubric.name, DEMO_RUBRIC_NAME), eq(rubric.workspaceId, ws)));
	if (existing) return existing.id;

	const created = await createRubric(db, ws, {
		name: DEMO_RUBRIC_NAME,
		description: 'Built from the question library for API calls that name no check set.',
		jevModel
	});
	const questions = DEMO_QUESTIONS.map((id) => {
		const q = LIBRARY.find((l) => l.id === id)!;
		const { id: libraryId, theme: _theme, title: _title, ...rest } = q;
		return { ...rest, criteria: rest.criteria ?? null, libraryId };
	});
	await saveDraft(db, ws, created.id, 1, { passScore: 70, questions });
	await publishDraft(db, ws, created.id, 1);
	return created.id;
}
