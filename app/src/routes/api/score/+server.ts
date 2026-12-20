import { JEV_API_KEY, JEV_MODEL } from '$app/env/private';
import { db } from '$lib/server/db';
import { seedDemoRubric } from '$lib/server/starter';
import { handle, parseVersion } from '$lib/server/http';
import { requireWorkspace } from '$lib/server/auth/guard';
import { jev } from '$lib/server/jev-client';
import { RubricError, versionForScoring } from '$lib/server/rubrics';
import { buildJevRequest, scoreItem, type ItemKind, type WorkItemInput } from '$lib/server/scoring';
import { str, type QuestionInput } from '$lib/jev-types';
import type { RequestHandler } from './$types';

type Raw = Record<string, unknown>;
const KINDS: ItemKind[] = ['epic', 'milestone', 'issue', 'subtask'];
const MAX_ITEMS = 20;

function toItem(
	raw: Raw,
	fallbackSource: string,
	fallbackId: string
): Omit<WorkItemInput, 'parents'> {
	const kind = str(raw.kind) as ItemKind;
	return {
		source: str(raw.source) || fallbackSource,
		externalId: str(raw.externalId) || fallbackId,
		url: str(raw.url) || undefined,
		kind: KINDS.includes(kind) ? kind : 'issue',
		title: str(raw.title).trim(),
		body: str(raw.body),
		labels: Array.isArray(raw.labels) ? raw.labels.map((l) => str(l)) : []
	};
}

const withoutModel = ({ model: _model, ...rest }: { model: string } & Raw) => rest;

/**
 * Score flight plans (work items) against a definition of done (rubric) version.
 *
 * Body: { rubricId?, version?, dryRun?, items: WorkItem[] } or a single flight plan at the top level
 * ({ rubricId?, version?, title, body?, kind?, labels?, parents? }). Each item's `parents` go nearest first.
 * Without rubricId the built-in demo definition of done is used (created on first call).
 * dryRun returns what would be scored for each item without scoring or storing anything.
 */
export const POST: RequestHandler = async ({ request, locals }) => {
	const body = (await request.json().catch(() => null)) as Raw | null;
	return handle(async () => {
		if (!body || typeof body !== 'object' || Array.isArray(body))
			throw new RubricError('Send a JSON object body.');

		const ws = requireWorkspace().workspaceId;
		const version = parseVersion(body.version);
		const dryRun = body.dryRun === true;
		const rubricId = str(body.rubricId) || (await seedDemoRubric(db, ws, JEV_MODEL));

		const rawItems = Array.isArray(body.items) ? (body.items as Raw[]) : body.title ? [body] : [];
		if (!rawItems.length)
			throw new RubricError('Send a flight plan (title, body) or items: [...].');
		if (rawItems.length > MAX_ITEMS)
			throw new RubricError(`Send at most ${MAX_ITEMS} items per call.`);

		const stamp = Date.now();
		const caller = (locals.apiKeyName ?? locals.user?.id ?? 'anon').replace(/\s+/g, '-');
		const items: WorkItemInput[] = rawItems.map((raw, i) => {
			const base = toItem(raw, 'api', `api-${caller}-${stamp}-${i}`);
			if (!base.title) throw new RubricError(`Item ${i + 1} needs a title.`);
			const parents = Array.isArray(raw.parents)
				? (raw.parents as Raw[]).map((p, j) =>
						toItem(p, base.source, `${base.externalId}-parent-${j}`)
					)
				: [];
			return { ...base, parents };
		});

		// Resolve the version once so every item (and the response) uses the same one.
		const resolved = await versionForScoring(db, ws, rubricId, version);
		const meta = {
			rubricId,
			version: resolved.version,
			passScore: resolved.passScore
		};

		if (dryRun) {
			const questions = resolved.questions as unknown as (QuestionInput & { id: string })[];
			return {
				...meta,
				dryRun: true,
				requests: items.map((item) => ({
					externalId: item.externalId,
					request: withoutModel(buildJevRequest(item, { jevModel: resolved.jevModel, questions }))
				}))
			};
		}

		if (!JEV_API_KEY)
			throw new RubricError(
				'Scoring is not set up on this server yet. Add "dryRun": true to see what would be scored.',
				503
			);

		const results = [];
		for (const item of items) {
			const outcome = await scoreItem(db, jev, {
				workspaceId: ws,
				rubricId,
				version: resolved.version,
				item
			});
			results.push({ externalId: item.externalId, ...outcome });
		}
		return { ...meta, results };
	});
};
