// Workspace bookkeeping around Better Auth: what a new person gets, which workspace a session opens in,
// and the role a person has in a workspace.

import { randomBytes } from 'node:crypto';
import { and, asc, desc, eq, inArray, sql } from 'drizzle-orm';
import { INITIAL_OWNER_EMAILS, JEV_MODEL } from '$app/env/private';
import { member, user as userTable, workspace } from '$lib/server/db/schema';
import type { Db } from '$lib/server/rubrics';
import { seedStarterCheck } from '$lib/server/starter';

export function slugify(name: string) {
	const base = name
		.toLowerCase()
		.normalize('NFKD')
		.replace(/[^a-z0-9]+/g, '-')
		.replace(/^-+|-+$/g, '')
		.slice(0, 40);
	return `${base || 'workspace'}-${randomBytes(3).toString('hex')}`;
}

export function parseEmails(raw: string | undefined) {
	return new Set(
		(raw ?? '')
			.split(',')
			.map((e) => e.trim().toLowerCase())
			.filter(Boolean)
	);
}

/**
 * The workspace the legacy API_KEYS act on: the oldest one owned by a person listed in INITIAL_OWNER_EMAILS.
 * Null until one of them has signed in.
 */
export async function legacyKeysWorkspace(
	db: Db,
	ownerEmails = parseEmails(INITIAL_OWNER_EMAILS)
): Promise<string | null> {
	if (!ownerEmails.size) return null;
	const [row] = await db
		.select({ id: member.organizationId })
		.from(member)
		.innerJoin(userTable, eq(userTable.id, member.userId))
		.where(and(eq(member.role, 'owner'), inArray(sql`lower(${userTable.email})`, [...ownerEmails])))
		.orderBy(asc(member.createdAt))
		.limit(1);
	return row?.id ?? null;
}

/** Everyone gets a workspace of their own on first sign-in, with one check in it (the starter questions). */
export async function setUpNewUser(
	db: Db,
	user: { id: string; name: string; email: string },
	jevModel = JEV_MODEL ?? 'jev-1.14.0'
) {
	const first = user.name.trim().split(/\s+/)[0] || user.email.split('@')[0];
	const name = `${first}’s workspace`;
	const [ws] = await db
		.insert(workspace)
		.values({ name, slug: slugify(first) })
		.returning();
	await db.insert(member).values({ organizationId: ws.id, userId: user.id, role: 'owner' });
	await seedStarterCheck(db, ws.id, jevModel);
	return ws;
}

/** Which workspace a new session opens in: the one the person joined first (usually their own). */
export async function activeWorkspaceFor(db: Db, userId: string): Promise<string | null> {
	const [row] = await db
		.select({ id: member.organizationId })
		.from(member)
		.where(eq(member.userId, userId))
		.orderBy(asc(member.createdAt))
		.limit(1);
	return row?.id ?? null;
}

/** The person's role in a workspace, or null if they aren't a member. */
export async function roleIn(db: Db, userId: string, workspaceId: string) {
	const [row] = await db
		.select({ role: member.role })
		.from(member)
		.where(and(eq(member.userId, userId), eq(member.organizationId, workspaceId)));
	return row?.role ?? null;
}

/** Every workspace the person belongs to, newest membership last. */
export async function workspacesOf(db: Db, userId: string) {
	return db
		.select({ id: workspace.id, name: workspace.name, slug: workspace.slug, role: member.role })
		.from(member)
		.innerJoin(workspace, eq(workspace.id, member.organizationId))
		.where(eq(member.userId, userId))
		.orderBy(desc(member.createdAt));
}
