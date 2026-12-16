// Integration tests against a real Postgres. Set TEST_DATABASE_URL (schema pushed) to run them.
import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import * as schema from '../db/schema';
import {
	activeWorkspaceFor,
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
		const ws = await setUpNewUser(db, u, new Set());
		expect(ws.name).toBe('Sam’s workspace');
		expect(await roleIn(db, u.id, ws.id)).toBe('owner');
		expect(await activeWorkspaceFor(db, u.id)).toBe(ws.id);
		expect((await workspacesOf(db, u.id)).map((w) => w.role)).toEqual(['owner']);
	});

	it('makes initial owners owners of the legacy workspace and opens there', async () => {
		const u = await newUser('Madison', 'Madison@Example.com');
		await setUpNewUser(db, u, new Set(['madison@example.com']));
		const all = await workspacesOf(db, u.id);
		expect(all).toHaveLength(2);
		const legacy = all.find((w) => w.slug === 'default')!;
		expect(legacy.role).toBe('owner');
		expect(await activeWorkspaceFor(db, u.id)).toBe(legacy.id);
	});

	it('leaves people outside a workspace without a role there', async () => {
		const a = await newUser('A', 'a@example.com');
		const b = await newUser('B', 'b@example.com');
		const wsA = await setUpNewUser(db, a, new Set());
		await setUpNewUser(db, b, new Set());
		expect(await roleIn(db, b.id, wsA.id)).toBeNull();
	});
});
