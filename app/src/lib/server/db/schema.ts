import {
	boolean,
	doublePrecision,
	index,
	integer,
	jsonb,
	pgEnum,
	pgTable,
	real,
	text,
	timestamp,
	uniqueIndex,
	uuid,
	type AnyPgColumn
} from 'drizzle-orm/pg-core';
import type { QuestionCriteria } from '$lib/jev-types';

export const versionStatus = pgEnum('version_status', ['draft', 'published', 'archived']);
export const questionType = pgEnum('question_type', ['noul', 'score', 'choice']);
export const itemKind = pgEnum('item_kind', ['epic', 'milestone', 'issue', 'subtask']);

const id = () => uuid('id').primaryKey().defaultRandom();
const createdAt = () => timestamp('created_at', { withTimezone: true }).notNull().defaultNow();

const updatedAt = () =>
	timestamp('updated_at', { withTimezone: true })
		.notNull()
		.defaultNow()
		.$onUpdate(() => new Date());

// ---- People and workspaces (Better Auth). See docs/architecture/08-users-and-workspaces.md. ----

export const user = pgTable('user', {
	id: id(),
	name: text('name').notNull(),
	email: text('email').notNull().unique(),
	emailVerified: boolean('email_verified').notNull().default(false),
	image: text('image'),
	createdAt: createdAt(),
	updatedAt: updatedAt()
});

/** A team. Better Auth calls it an organization; we keep our name. */
export const workspace = pgTable('workspace', {
	id: id(),
	name: text('name').notNull(),
	slug: text('slug').notNull().unique(),
	logo: text('logo'),
	metadata: text('metadata'),
	createdAt: createdAt()
});

export const session = pgTable(
	'session',
	{
		id: id(),
		token: text('token').notNull().unique(),
		userId: uuid('user_id')
			.notNull()
			.references(() => user.id, { onDelete: 'cascade' }),
		activeOrganizationId: uuid('active_workspace_id').references(() => workspace.id, {
			onDelete: 'set null'
		}),
		expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
		ipAddress: text('ip_address'),
		userAgent: text('user_agent'),
		createdAt: createdAt(),
		updatedAt: updatedAt()
	},
	(t) => [index('session_user_idx').on(t.userId)]
);

export const account = pgTable(
	'account',
	{
		id: id(),
		userId: uuid('user_id')
			.notNull()
			.references(() => user.id, { onDelete: 'cascade' }),
		accountId: text('account_id').notNull(),
		providerId: text('provider_id').notNull(),
		accessToken: text('access_token'),
		refreshToken: text('refresh_token'),
		idToken: text('id_token'),
		accessTokenExpiresAt: timestamp('access_token_expires_at', { withTimezone: true }),
		refreshTokenExpiresAt: timestamp('refresh_token_expires_at', { withTimezone: true }),
		scope: text('scope'),
		password: text('password'),
		createdAt: createdAt(),
		updatedAt: updatedAt()
	},
	(t) => [index('account_user_idx').on(t.userId)]
);

export const verification = pgTable(
	'verification',
	{
		id: id(),
		identifier: text('identifier').notNull(),
		value: text('value').notNull(),
		expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
		createdAt: createdAt(),
		updatedAt: updatedAt()
	},
	(t) => [index('verification_identifier_idx').on(t.identifier)]
);

export const memberRole = ['owner', 'admin', 'member'] as const;
export type MemberRole = (typeof memberRole)[number];

export const member = pgTable(
	'member',
	{
		id: id(),
		organizationId: uuid('workspace_id')
			.notNull()
			.references(() => workspace.id, { onDelete: 'cascade' }),
		userId: uuid('user_id')
			.notNull()
			.references(() => user.id, { onDelete: 'cascade' }),
		role: text('role').notNull().default('member'),
		createdAt: createdAt()
	},
	(t) => [uniqueIndex('member_unique').on(t.organizationId, t.userId)]
);

export const invitation = pgTable(
	'invitation',
	{
		id: id(),
		organizationId: uuid('workspace_id')
			.notNull()
			.references(() => workspace.id, { onDelete: 'cascade' }),
		email: text('email').notNull(),
		role: text('role'),
		status: text('status').notNull().default('pending'),
		expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
		inviterId: uuid('inviter_id')
			.notNull()
			.references(() => user.id, { onDelete: 'cascade' }),
		createdAt: createdAt()
	},
	(t) => [index('invitation_workspace_idx').on(t.organizationId)]
);

/** Workspace API keys (Better Auth api-key plugin). `key` is a hash; `referenceId` is the workspace id. */
export const apikey = pgTable(
	'apikey',
	{
		id: id(),
		configId: text('config_id').notNull().default('default'),
		name: text('name'),
		start: text('start'),
		prefix: text('prefix'),
		key: text('key').notNull(),
		referenceId: text('reference_id').notNull(),
		refillInterval: integer('refill_interval'),
		refillAmount: integer('refill_amount'),
		lastRefillAt: timestamp('last_refill_at', { withTimezone: true }),
		enabled: boolean('enabled').default(true),
		rateLimitEnabled: boolean('rate_limit_enabled').default(true),
		rateLimitTimeWindow: integer('rate_limit_time_window'),
		rateLimitMax: integer('rate_limit_max'),
		requestCount: integer('request_count').default(0),
		remaining: integer('remaining'),
		lastRequest: timestamp('last_request', { withTimezone: true }),
		expiresAt: timestamp('expires_at', { withTimezone: true }),
		permissions: text('permissions'),
		metadata: text('metadata'),
		createdAt: createdAt(),
		updatedAt: updatedAt()
	},
	(t) => [index('apikey_key_idx').on(t.key), index('apikey_reference_idx').on(t.referenceId)]
);

// ---- Definitions of done and scoring ----

export const rubric = pgTable('rubric', {
	id: id(),
	workspaceId: uuid('workspace_id')
		.notNull()
		.references(() => workspace.id, { onDelete: 'cascade' }),
	name: text('name').notNull(),
	description: text('description').notNull().default(''),
	createdAt: createdAt()
});

export const rubricVersion = pgTable(
	'rubric_version',
	{
		id: id(),
		rubricId: uuid('rubric_id')
			.notNull()
			.references(() => rubric.id, { onDelete: 'cascade' }),
		version: integer('version').notNull(),
		status: versionStatus('status').notNull().default('draft'),
		jevModel: text('jev_model').notNull(),
		passScore: integer('pass_score').notNull().default(70),
		changelog: text('changelog').notNull().default(''),
		contentHash: text('content_hash'),
		createdAt: createdAt(),
		publishedAt: timestamp('published_at', { withTimezone: true })
	},
	(t) => [uniqueIndex('rubric_version_unique').on(t.rubricId, t.version)]
);

export const question = pgTable(
	'question',
	{
		id: id(),
		rubricVersionId: uuid('rubric_version_id')
			.notNull()
			.references(() => rubricVersion.id, { onDelete: 'cascade' }),
		key: text('key').notNull(),
		position: integer('position').notNull(),
		type: questionType('type').notNull(),
		instructions: text('instructions').notNull(),
		criteria: jsonb('criteria').$type<QuestionCriteria>(),
		weight: real('weight').notNull().default(1),
		threshold: real('threshold').notNull().default(0.7),
		required: boolean('required').notNull().default(true),
		libraryId: text('library_id')
	},
	(t) => [uniqueIndex('question_key_unique').on(t.rubricVersionId, t.key)]
);

export const workItem = pgTable(
	'work_item',
	{
		id: id(),
		workspaceId: uuid('workspace_id')
			.notNull()
			.references(() => workspace.id, { onDelete: 'cascade' }),
		source: text('source').notNull(),
		externalId: text('external_id').notNull(),
		url: text('url'),
		kind: itemKind('kind').notNull().default('issue'),
		title: text('title').notNull(),
		body: text('body').notNull().default(''),
		labels: jsonb('labels').$type<string[]>().notNull().default([]),
		parentId: uuid('parent_id').references((): AnyPgColumn => workItem.id, {
			onDelete: 'set null'
		}),
		fetchedAt: timestamp('fetched_at', { withTimezone: true }).notNull().defaultNow()
	},
	(t) => [uniqueIndex('work_item_unique').on(t.workspaceId, t.source, t.externalId)]
);

export const scoreRun = pgTable('score_run', {
	id: id(),
	workItemId: uuid('work_item_id')
		.notNull()
		.references(() => workItem.id, { onDelete: 'cascade' }),
	rubricVersionId: uuid('rubric_version_id')
		.notNull()
		.references(() => rubricVersion.id),
	jevModel: text('jev_model'),
	state: jsonb('state').notNull(),
	score: integer('score'),
	passed: boolean('passed'),
	durationMs: integer('duration_ms'),
	error: text('error'),
	createdAt: createdAt()
});

export const scoreAnswer = pgTable('score_answer', {
	id: id(),
	scoreRunId: uuid('score_run_id')
		.notNull()
		.references(() => scoreRun.id, { onDelete: 'cascade' }),
	questionId: uuid('question_id')
		.notNull()
		.references(() => question.id),
	raw: jsonb('raw'),
	value: doublePrecision('value'),
	confidence: doublePrecision('confidence'),
	passed: boolean('passed').notNull()
});
