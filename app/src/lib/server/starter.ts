// Check sets Preflyte makes for you: the starter check every new workspace gets (the front page's done,
// bounded and verifiable questions, so Preflyte is useful before people build their own), and the demo
// check set /api/score uses when a call names none.

import { and, eq } from 'drizzle-orm';
import { fromLibrary, LIBRARY } from '$lib/library';
import { PASS_SCORE, STARTER_CHECKS } from '$lib/preflight';
import type { QuestionInput } from '$lib/jev-types';
import { checkQuestions } from './check';
import { rubric } from './db/schema';
import { createRubric, publishDraft, saveDraft, type Db } from './rubrics';

export const STARTER_CHECK_NAME = 'Starter check';
export const DEMO_RUBRIC_NAME = 'Demo: agent-ready flight plan';

/** The starter questions, worded exactly as on the front page. */
export const starterQuestions = (): QuestionInput[] => checkQuestions(STARTER_CHECKS);

const DEMO_QUESTIONS = [
	'scope.single_unit',
	'ac.present',
	'ac.testable',
	'verify.how',
	'verify.no_open_questions',
	'context.problem'
];

/** Create and publish a check set, unless the workspace already has one by that name. Returns its id. */
async function seed(
	db: Db,
	ws: string,
	jevModel: string,
	set: { name: string; description: string; questions: QuestionInput[] }
) {
	const [existing] = await db
		.select({ id: rubric.id })
		.from(rubric)
		.where(and(eq(rubric.name, set.name), eq(rubric.workspaceId, ws)));
	if (existing) return existing.id;

	const created = await createRubric(db, ws, { ...set, jevModel });
	await saveDraft(db, ws, created.id, 1, { passScore: PASS_SCORE, questions: set.questions });
	await publishDraft(db, ws, created.id, 1);
	return created.id;
}

export const seedStarterCheck = (db: Db, ws: string, jevModel: string) =>
	seed(db, ws, jevModel, {
		name: STARTER_CHECK_NAME,
		description:
			'Is the flight plan done, bounded and verifiable? Edit it, or build your own checks.',
		questions: starterQuestions()
	});

export const seedDemoRubric = (db: Db, ws: string, jevModel: string) =>
	seed(db, ws, jevModel, {
		name: DEMO_RUBRIC_NAME,
		description: 'Built from the question library for API calls that name no check set.',
		questions: DEMO_QUESTIONS.map((id) => fromLibrary(LIBRARY.find((l) => l.id === id)!))
	});
