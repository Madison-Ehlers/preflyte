// Seed data for the /demo page: a ready-made definition of done and two sample tickets.

import { LIBRARY } from '$lib/library';
import { eq } from 'drizzle-orm';
import { rubric } from './db/schema';
import { createRubric, defaultWorkspace, publishDraft, saveDraft, type Db } from './rubrics';

export const DEMO_RUBRIC_NAME = 'Demo: agent-ready ticket';

const DEMO_QUESTIONS = [
	'scope.single_unit',
	'ac.present',
	'ac.testable',
	'verify.how',
	'verify.no_open_questions',
	'context.problem'
];

/** Create and publish the demo rubric from the question library, or return the existing one. */
export async function seedDemoRubric(db: Db, jevModel: string) {
	const ws = await defaultWorkspace(db);
	const [existing] = await db.select().from(rubric).where(eq(rubric.name, DEMO_RUBRIC_NAME));
	if (existing && existing.workspaceId === ws.id) return existing.id;

	const created = await createRubric(db, {
		name: DEMO_RUBRIC_NAME,
		description: 'Built from the question library by the demo page.',
		jevModel
	});
	const questions = DEMO_QUESTIONS.map((id) => {
		const q = LIBRARY.find((l) => l.id === id)!;
		const { id: libraryId, theme: _theme, title: _title, ...rest } = q;
		return { ...rest, criteria: rest.criteria ?? null, libraryId };
	});
	await saveDraft(db, created.id, 1, { passScore: 70, questions });
	await publishDraft(db, created.id, 1);
	return created.id;
}

export { SAMPLES as DEMO_SAMPLES } from '$lib/samples';
