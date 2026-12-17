// Integration tests against a real Postgres. Set TEST_DATABASE_URL (schema pushed) to run them.
import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import * as schema from './db/schema';
import type { JevCaller } from './jev';
import {
	createRubric,
	getRubric,
	getVersion,
	listRubrics,
	newDraft,
	publishDraft,
	RubricError,
	saveDraft,
	versionForScoring
} from './rubrics';
import { seedDemoRubric } from './starter';
import { scoreItem } from './scoring';

const url = process.env.TEST_DATABASE_URL;
// These tests truncate every table, so refuse anything that isn't a dedicated test database.
if (url && !new URL(url).pathname.endsWith('_test'))
	throw new Error('TEST_DATABASE_URL must point at a database whose name ends in _test.');
const client = url ? postgres(url, { onnotice: () => {} }) : null;
const db = client ? drizzle(client, { schema }) : (null as never);

let ws: string;

afterAll(async () => {
	await client?.end();
});

const question = (key: string, instructions = 'Is it testable?') => ({
	key,
	type: 'noul',
	instructions,
	criteria: null,
	weight: 1,
	threshold: 0.7,
	required: true
});

describe.skipIf(!url)('rubric versioning (Postgres)', () => {
	beforeEach(async () => {
		await client!`truncate workspace, rubric, rubric_version, question, work_item, score_run, score_answer cascade`;
		ws = (await db.insert(schema.workspace).values({ name: 'Team', slug: 'team' }).returning())[0]
			.id;
	});
	it('drafts, publishes, and versions immutably', async () => {
		const r = await createRubric(db, ws, { name: 'Agent ready', jevModel: 'jev-1.14.0' });
		await expect(publishDraft(db, ws, r.id, 1)).rejects.toThrow('Fix these');

		await saveDraft(db, ws, r.id, 1, { passScore: 60, questions: [question('testable')] });
		const v1 = await publishDraft(db, ws, r.id, 1);
		expect(v1.status).toBe('published');
		expect(v1.contentHash).toMatch(/^[0-9a-f]{64}$/);
		await expect(saveDraft(db, ws, r.id, 1, { questions: [] })).rejects.toThrow('can’t be changed');

		const draft = await newDraft(db, ws, r.id);
		expect(draft.version).toBe(2);
		expect((await newDraft(db, ws, r.id)).id).toBe(draft.id); // only one draft at a time
		expect((await getVersion(db, ws, r.id, 2)).questions.map((q) => q.key)).toEqual(['testable']);

		await expect(publishDraft(db, ws, r.id, 2)).rejects.toThrow('Nothing changed');
		await saveDraft(db, ws, r.id, 2, {
			passScore: 60,
			questions: [question('testable', 'Is every criterion testable?')]
		});
		await publishDraft(db, ws, r.id, 2);

		const versions = (await getRubric(db, ws, r.id)).versions;
		expect(versions.map((v) => [v.version, v.status])).toEqual([
			[2, 'published'],
			[1, 'archived']
		]);
		expect((await versionForScoring(db, ws, r.id)).version).toBe(2);
		expect((await versionForScoring(db, ws, r.id, 1)).questions[0].instructions).toBe(
			'Is it testable?'
		);
	});

	it('rejects duplicate keys on save', async () => {
		const r = await createRubric(db, ws, { name: 'x', jevModel: 'jev-1.14.0' });
		await expect(
			saveDraft(db, ws, r.id, 1, { questions: [question('a'), question('a')] })
		).rejects.toBeInstanceOf(RubricError);
	});

	it('scores an item and stores every answer linked to its question', async () => {
		const r = await createRubric(db, ws, { name: 'x', jevModel: 'jev-1.14.0' });
		await saveDraft(db, ws, r.id, 1, {
			passScore: 50,
			questions: [question('testable'), question('scoped', 'Is it scoped?')]
		});
		await publishDraft(db, ws, r.id, 1);

		const jev: JevCaller = async (req) => {
			expect(Object.keys(req.questions)).toEqual(['testable', 'scoped']);
			return { model: 'jev-1.14.0', answers: { testable: { noul: 0.9 }, scoped: { noul: 0.4 } } };
		};
		const result = await scoreItem(db, jev, {
			workspaceId: ws,
			rubricId: r.id,
			item: {
				source: 'github',
				externalId: 'o/r#2',
				kind: 'subtask',
				title: 'Add button',
				body: '',
				labels: [],
				parents: [
					{
						source: 'github',
						externalId: 'o/r#1',
						kind: 'epic',
						title: 'Export',
						body: '',
						labels: []
					}
				]
			}
		});
		expect(result).toMatchObject({ score: 65, passed: false, rubricVersion: 1 });

		const items = await db.select().from(schema.workItem);
		const child = items.find((i) => i.externalId === 'o/r#2')!;
		expect(child.parentId).toBe(items.find((i) => i.externalId === 'o/r#1')!.id);
		const answers = await db.select().from(schema.scoreAnswer);
		expect(answers).toHaveLength(2);
		expect(answers.every((a) => a.questionId)).toBe(true);
	});

	it('stores a failed JEV call on the run', async () => {
		const r = await createRubric(db, ws, { name: 'x', jevModel: 'jev-1.14.0' });
		await saveDraft(db, ws, r.id, 1, { questions: [question('a')] });
		await publishDraft(db, ws, r.id, 1);
		const jev: JevCaller = async () => {
			throw new Error('JEV down');
		};
		await expect(
			scoreItem(db, jev, {
				workspaceId: ws,
				rubricId: r.id,
				item: {
					source: 'manual',
					externalId: '1',
					kind: 'issue',
					title: 't',
					body: '',
					labels: [],
					parents: []
				}
			})
		).rejects.toThrow('JEV down');
		const [run] = await db.select().from(schema.scoreRun);
		expect(run.error).toBe('JEV down');
	});
});

describe.skipIf(!url)('workspace isolation (Postgres)', () => {
	beforeEach(async () => {
		await client!`truncate workspace, rubric, rubric_version, question, work_item, score_run, score_answer cascade`;
		ws = (await db.insert(schema.workspace).values({ name: 'Team', slug: 'team' }).returning())[0]
			.id;
	});

	it('hides one workspace’s check sets from another', async () => {
		const [other] = await db
			.insert(schema.workspace)
			.values({ name: 'Other', slug: 'other' })
			.returning();
		const r = await createRubric(db, ws, { name: 'Mine', jevModel: 'jev-1.14.0' });
		expect((await listRubrics(db, ws)).map((x) => x.name)).toEqual(['Mine']);
		expect(await listRubrics(db, other.id)).toEqual([]);
		await expect(getRubric(db, other.id, r.id)).rejects.toMatchObject({ status: 404 });
		await expect(getVersion(db, other.id, r.id, 1)).rejects.toMatchObject({ status: 404 });
		await expect(
			saveDraft(db, other.id, r.id, 1, { questions: [question('a')] })
		).rejects.toMatchObject({ status: 404 });
		await expect(publishDraft(db, other.id, r.id, 1)).rejects.toMatchObject({ status: 404 });
		await expect(newDraft(db, other.id, r.id)).rejects.toMatchObject({ status: 404 });
		await expect(versionForScoring(db, other.id, r.id)).rejects.toMatchObject({ status: 404 });
		await expect(getRubric(db, ws, 'not-a-uuid')).rejects.toMatchObject({ status: 404 });
	});

	it('gives each workspace its own demo check set', async () => {
		const [other] = await db
			.insert(schema.workspace)
			.values({ name: 'Other', slug: 'other' })
			.returning();
		const a = await seedDemoRubric(db, ws, 'jev-1.14.0');
		const b = await seedDemoRubric(db, other.id, 'jev-1.14.0');
		expect(a).not.toBe(b);
	});
});

describe.skipIf(!url)('demo rubric (Postgres)', () => {
	beforeEach(async () => {
		await client!`truncate workspace, rubric, rubric_version, question, work_item, score_run, score_answer cascade`;
		ws = (await db.insert(schema.workspace).values({ name: 'Team', slug: 'team' }).returning())[0]
			.id;
	});

	it('seeds a published rubric once and reuses it', async () => {
		const id = await seedDemoRubric(db, ws, 'jev-1.14.0');
		expect(await seedDemoRubric(db, ws, 'jev-1.14.0')).toBe(id);
		const v = await versionForScoring(db, ws, id);
		expect(v.status).toBe('published');
		expect(v.questions.length).toBe(6);
	});
});
