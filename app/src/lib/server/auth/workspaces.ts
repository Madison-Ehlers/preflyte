// Workspace bookkeeping around Better Auth: what a new person gets, which workspace a session opens in,
// and the role a person has in a workspace.

import { randomBytes } from 'node:crypto';
import { and, asc, desc, eq } from 'drizzle-orm';
import { INITIAL_OWNER_EMAILS, JEV_MODEL, LEGACY_KEYS_WORKSPACE } from '$app/env/private';
import { member, workspace } from '$lib/server/db/schema';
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

export const legacySlug = () => LEGACY_KEYS_WORKSPACE || 'default';

/** The workspace that holds checks made before sign-in existed (and that the legacy API_KEYS act on). */
export async function legacyWorkspace(db: Db) {
	const slug = legacySlug();
	const [ws] = await db
		.insert(workspace)
		.values({ name: slug === 'default' ? 'Preflyte' : slug, slug })
		.onConflictDoUpdate({ target: workspace.slug, set: { slug } })
		.returning();
	return ws;
}

/**
 * Everyone gets a workspace of their own on first sign-in. People listed in INITIAL_OWNER_EMAILS also become
 * owners of the legacy workspace, so the checks made before sign-in stay theirs. The new workspace starts
 * with one check (the starter questions); workspaces they join are left as they are.
 */
export async function setUpNewUser(
	db: Db,
	user: { id: string; name: string; email: string },
	ownerEmails = parseEmails(INITIAL_OWNER_EMAILS),
	jevModel = JEV_MODEL ?? 'jev-1.14.0'
) {
	if (ownerEmails.has(user.email.toLowerCase())) {
		const legacy = await legacyWorkspace(db);
		await db
			.insert(member)
			.values({ organizationId: legacy.id, userId: user.id, role: 'owner' })
			.onConflictDoNothing();
	}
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

/** Which workspace a new session opens in: the shared one an owner was added to first, else the oldest. */
export async function activeWorkspaceFor(db: Db, userId: string): Promise<string | null> {
	const rows = await db
		.select({ id: member.organizationId, slug: workspace.slug })
		.from(member)
		.innerJoin(workspace, eq(workspace.id, member.organizationId))
		.where(eq(member.userId, userId))
		.orderBy(asc(member.createdAt));
	return (rows.find((r) => r.slug === legacySlug()) ?? rows[0])?.id ?? null;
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
