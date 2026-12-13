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

export const DEMO_SAMPLES = {
	strong: {
		kind: 'issue',
		title: 'Add an Export CSV button to the invoices table',
		body: `Finance reconciles invoices in a spreadsheet and today copies rows by hand from the invoices table (about 30 minutes a week). We want a one-click CSV export.

Acceptance criteria
- An "Export CSV" button appears above the invoices table for users with the "billing" role.
- Clicking it downloads invoices.csv containing every row that matches the current filters, not just the visible page.
- The columns are: invoice number, customer, issue date (ISO 8601), amount in cents, status.
- With zero matching rows the file contains only the header row.
- Exporting 10,000 rows completes in under 5 seconds.

Out of scope: PDF export, scheduled exports, changing the table's filters.

Verification: add an API test for the export endpoint (filters respected, empty result, 10,000-row fixture) and check in staging that the file opens in Excel.`
	},
	vague: {
		kind: 'issue',
		title: 'Improve exports',
		body: `Exporting is slow and annoying. We should make it better and maybe support more formats. Not sure which ones yet, TBD with finance. Would be nice if it was faster too.`
	}
} as const;
