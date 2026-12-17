// Integration tests against a real Postgres. Set TEST_DATABASE_URL (schema pushed) to run them.
import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import * as schema from '../db/schema';
import { listRubrics, versionForScoring } from '../rubrics';
import { STARTER_CHECK_NAME, seedStarterCheck } from '../starter';
import {
	activeWorkspaceFor,
	legacyKeysWorkspace,
	parseEmails,
	roleIn,
	setUpNewUser,
	slugify,
	workspacesOf
} from './workspaces';

const url = process.env.TEST_DATABASE_URL;
if (url && !new URL(url).pathname.endsWith('_test'))
	throw new Error('TEST_DATABASE_URL must point at a database whose name ends in _test.');
const client = url ? postgres(url, { onnotice: () => {} }) : null;
const db = client ? drizzle(client, { schema }) : (null as never);

afterAll(async () => {
	await client?.end();
});

describe('slugify and parseEmails', () => {
	it('makes URL-safe unique slugs', () => {
		expect(slugify('Madison’s Team!')).toMatch(/^madison-s-team-[0-9a-f]{6}$/);
		expect(slugify('***')).toMatch(/^workspace-[0-9a-f]{6}$/);
		expect(slugify('x')).not.toBe(slugify('x'));
	});
	it('reads a comma-separated, case-insensitive email list', () => {
		expect([...parseEmails(' A@x.com, b@y.com ,')]).toEqual(['a@x.com', 'b@y.com']);
		expect(parseEmails(undefined).size).toBe(0);
	});
});

describe.skipIf(!url)('new people and workspaces (Postgres)', () => {
	beforeEach(async () => {
		await client!`truncate "user", workspace cascade`;
	});

	const newUser = async (name: string, email: string) =>
		(await db.insert(schema.user).values({ name, email }).returning())[0];

	it('gives everyone a workspace they own', async () => {
		const u = await newUser('Sam Lee', 'sam@example.com');
		const ws = await setUpNewUser(db, u);
		expect(ws.name).toBe('Sam’s workspace');
		expect(await roleIn(db, u.id, ws.id)).toBe('owner');
		expect(await activeWorkspaceFor(db, u.id)).toBe(ws.id);
		expect((await workspacesOf(db, u.id)).map((w) => w.role)).toEqual(['owner']);
	});

	it('gives an initial owner only their own workspace, and points the legacy keys at it', async () => {
		const u = await newUser('Madison', 'Madison@Example.com');
		const ws = await setUpNewUser(db, u);
		expect((await workspacesOf(db, u.id)).map((w) => w.id)).toEqual([ws.id]);
		expect(await legacyKeysWorkspace(db, new Set(['madison@example.com']))).toBe(ws.id);
	});

	it('gives the legacy keys no workspace until an initial owner signs in', async () => {
		const other = await newUser('Sam', 'sam@example.com');
		await setUpNewUser(db, other);
		expect(await legacyKeysWorkspace(db, new Set(['madison@example.com']))).toBeNull();
		expect(await legacyKeysWorkspace(db, new Set())).toBeNull();
	});

	it('opens a session in the workspace the person joined first', async () => {
		const a = await newUser('A', 'a@example.com');
		const b = await newUser('B', 'b@example.com');
		const own = await setUpNewUser(db, a);
		const shared = await setUpNewUser(db, b);
		await db
			.insert(schema.member)
			.values({ organizationId: shared.id, userId: a.id, role: 'member' });
		expect(await activeWorkspaceFor(db, a.id)).toBe(own.id);
	});

	it('leaves people outside a workspace without a role there', async () => {
		const a = await newUser('A', 'a@example.com');
		const b = await newUser('B', 'b@example.com');
		const wsA = await setUpNewUser(db, a);
		await setUpNewUser(db, b);
		expect(await roleIn(db, b.id, wsA.id)).toBeNull();
	});

	it('gives a new person one published check, with the done, bounded and verifiable questions', async () => {
		const u = await newUser('Sam Lee', 'sam@example.com');
		const ws = await setUpNewUser(db, u);
		const checks = await listRubrics(db, ws.id);
		expect(checks).toHaveLength(1);
		expect(checks[0].name).toBe(STARTER_CHECK_NAME);
		expect(checks[0].published?.version).toBe(1);
		expect(checks[0].draft).toBeNull();
		const v = await versionForScoring(db, ws.id, checks[0].id);
		expect(v.questions.map((q) => q.key)).toEqual(['done', 'bounded', 'verify']);
		expect(v.passScore).toBe(70);
	});

	it('never adds a second starter check to a workspace', async () => {
		const u = await newUser('Sam Lee', 'sam@example.com');
		const ws = await setUpNewUser(db, u);
		const first = (await listRubrics(db, ws.id))[0].id;
		expect(await seedStarterCheck(db, ws.id, 'jev-1.14.0')).toBe(first);
		expect(await listRubrics(db, ws.id)).toHaveLength(1);
	});
});
