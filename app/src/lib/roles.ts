// Who can do what in a workspace. Shared by the server (Better Auth access control) and the UI (to hide
// buttons a person can't use). See docs/architecture/08-users-and-workspaces.md.

import { createAccessControl } from 'better-auth/plugins/access';
import {
	adminAc,
	defaultStatements,
	memberAc,
	ownerAc
} from 'better-auth/plugins/organization/access';

export const statements = {
	...defaultStatements,
	/** Workspace API keys. */
	apiKey: ['create', 'read', 'update', 'delete'],
	/** Definitions of done (check sets). */
	checks: ['edit', 'publish']
} as const;

export const ac = createAccessControl(statements);

export const roles = {
	owner: ac.newRole({
		...ownerAc.statements,
		apiKey: ['create', 'read', 'update', 'delete'],
		checks: ['edit', 'publish']
	}),
	admin: ac.newRole({
		...adminAc.statements,
		apiKey: ['create', 'read', 'update', 'delete'],
		checks: ['edit', 'publish']
	}),
	member: ac.newRole({
		...memberAc.statements,
		checks: ['edit']
	})
};

export type Role = keyof typeof roles;
export const ROLES: Role[] = ['owner', 'admin', 'member'];

export const ROLE_LABEL: Record<Role, string> = {
	owner: 'Owner',
	admin: 'Admin',
	member: 'Member'
};

export const ROLE_HINT: Record<Role, string> = {
	owner: 'Everything, including deleting the workspace',
	admin: 'Invite people, manage API keys, publish checks',
	member: 'Run checks and edit drafts'
};

type Action = { [K in keyof typeof statements]?: (typeof statements)[K][number][] };

/** Can this role do all of these? A missing or unknown role can do nothing. */
export function can(role: string | null | undefined, action: Action): boolean {
	if (!role || !(role in roles)) return false;
	const granted = roles[role as Role].statements as Record<string, readonly string[]>;
	return Object.entries(action).every(([k, acts]) =>
		(acts ?? []).every((a) => granted[k]?.includes(a))
	);
}

/** A role from untrusted input, or null. */
export function parseRole(v: unknown): Role | null {
	return typeof v === 'string' && (ROLES as string[]).includes(v) ? (v as Role) : null;
}
