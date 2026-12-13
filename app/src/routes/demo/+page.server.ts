import { fail } from '@sveltejs/kit';
import { JEV_API_KEY, JEV_MODEL } from '$app/env/private';
import { db } from '$lib/server/db';
import { DEMO_RUBRIC_NAME, DEMO_SAMPLES, seedDemoRubric } from '$lib/server/demo';
import { jev } from '$lib/server/jev-client';
import { JevError } from '$lib/server/jev';
import { listRubrics, RubricError, versionForScoring } from '$lib/server/rubrics';
import { buildJevRequest, scoreItem, type ItemKind, type WorkItemInput } from '$lib/server/scoring';
import { str, type QuestionInput } from '$lib/jev-types';
import type { Actions, PageServerLoad } from './$types';

const KINDS: ItemKind[] = ['epic', 'milestone', 'issue', 'subtask'];

export const load: PageServerLoad = async () => {
	const rubrics = (await listRubrics(db))
		.filter((r) => r.published)
		.map((r) => ({ id: r.id, name: r.name, version: r.published!.version }));
	const hasDemo = rubrics.some((r) => r.name === DEMO_RUBRIC_NAME);
	return { rubrics, hasDemo, hasKey: Boolean(JEV_API_KEY), samples: DEMO_SAMPLES };
};

export const actions: Actions = {
	seed: async () => {
		const rubricId = await seedDemoRubric(db, JEV_MODEL ?? 'jev-1.14.0');
		return { seeded: rubricId };
	},

	score: async ({ request }) => {
		const form = await request.formData();
		const rubricId = str(form.get('rubricId'));
		const kind = str(form.get('kind')) as ItemKind;
		const title = str(form.get('title')).trim();
		const body = str(form.get('body'));
		const parentTitle = str(form.get('parentTitle')).trim();
		const parentBody = str(form.get('parentBody'));
		if (!rubricId) return fail(400, { error: 'Pick a definition of done.' });
		if (!title) return fail(400, { error: 'Give the ticket a title.' });

		const stamp = Date.now();
		const item: WorkItemInput = {
			source: 'demo',
			externalId: `demo-${stamp}`,
			kind: KINDS.includes(kind) ? kind : 'issue',
			title,
			body,
			labels: [],
			parents: parentTitle
				? [
						{
							source: 'demo',
							externalId: `demo-${stamp}-parent`,
							kind: 'epic',
							title: parentTitle,
							body: parentBody,
							labels: []
						}
					]
				: []
		};

		try {
			const version = await versionForScoring(db, rubricId);
			const questions = version.questions as unknown as (QuestionInput & { id: string })[];

			// Without a key, show what we would send so the page is still useful.
			if (!JEV_API_KEY) {
				const preview = buildJevRequest(item, { jevModel: version.jevModel, questions });
				return fail(503, {
					error:
						'JEV_API_KEY is not set, so nothing was scored. Here is the request that would be sent.',
					preview: JSON.stringify(preview, null, 2)
				});
			}

			const outcome = await scoreItem(db, jev, { rubricId, item });
			const byKey = new Map(questions.map((q) => [q.key, q]));
			return {
				result: {
					score: outcome.score,
					passed: outcome.passed,
					passScore: version.passScore,
					rubricVersion: outcome.rubricVersion,
					jevModel: outcome.jevModel,
					rows: outcome.results.map((r) => {
						const q = byKey.get(r.key)!;
						return {
							key: r.key,
							type: q.type,
							instructions: q.instructions,
							weight: q.weight,
							threshold: q.threshold,
							required: r.required,
							value: r.value,
							confidence: r.confidence,
							passed: r.passed
						};
					})
				}
			};
		} catch (e) {
			if (e instanceof RubricError) return fail(e.status, { error: e.message });
			if (e instanceof JevError) return fail(502, { error: e.message });
			throw e;
		}
	}
};
