# Users, workspaces and API keys

People sign in with Google. Every check set, flyte plan and score belongs to a **workspace** (a team). A person
can be in several workspaces and switch between them; API keys belong to one workspace.

Built on [Better Auth](https://better-auth.com) inside the app, with its organization and API key plugins,
storing everything in our Postgres through drizzle. Code: `app/src/lib/server/auth/`, `app/src/hooks.server.ts`,
`app/src/lib/roles.ts`.

## Roles

| Role   | Can                                                                                             |
| ------ | ----------------------------------------------------------------------------------------------- |
| Owner  | Everything, including deleting the workspace and changing other owners                          |
| Admin  | Invite and remove people, change roles, make and revoke API keys, publish check sets            |
| Member | See everything in the workspace, create check sets, edit drafts; can't publish or manage people |

Roles are Better Auth access-control statements (`app/src/lib/roles.ts`): the default organization ones plus
`apiKey` and `checks: [edit, publish]`. The same file hides buttons in the UI. API keys act as **admin** in
their workspace.

## How a request is identified (`hooks.server.ts`)

1. `/api/auth/*` goes to Better Auth (Google callback, sessions).
2. An API key in `Authorization: Bearer` or `X-API-Key` on an `/api` path or `/mcp`:
   - a legacy `API_KEYS` key acts on the oldest workspace owned by someone in `INITIAL_OWNER_EMAILS` (their own,
     made at first sign-in); until one of them has signed in, it gets `401` saying so;
   - a workspace key (`pf_…`) is verified by Better Auth (stored as a hash) and acts on its own workspace.
   - A wrong key is `401`, never a fallback to a cookie session.
3. Otherwise a session cookie: the session's **active workspace**, checked against `member` on every request.
   If the person was removed from it, the session falls back to another workspace of theirs.
4. Public routes (`/`, `/login`, `/api/check`, `/api/tip`, `/api/health`, `/mcp`; matched on route id, see `auth/routes.ts`) need nothing. Anything else without a
   workspace: `401` JSON for `/api`, a redirect to `/login` for pages.

Each load, action and endpoint then checks again with `auth/guard.ts` (`requireWorkspace`, `requireRole`).
Every rubric function in `rubrics.ts` takes the workspace id and treats another workspace's check set as
not found (`404`). Scored items are stored in the caller's workspace.

## First sign-in

- Everyone gets a workspace of their own, as owner. It starts with one published check, "Starter check", holding
  the front page's three starter questions (done, bounded, and verifiable as an optional tip); see `app/src/lib/server/starter.ts`.
  Workspaces a person joins later are not touched.
- A session opens in the workspace the person joined first, which is their own unless they joined by invite
  before signing in. The workspace switcher in the header only shows for people in more than one workspace.

## The original workspace (`default`)

Before sign-in existed, every check lived in one workspace with slug `default`. It is folded into its
owner's own workspace by `app/sql/2026-12-17-fold-default-workspace.sql` (checks, scored items, invites and
keys move; then it is deleted). On a database where nobody owns `default` yet (production), the owner signs
in once, then the script runs with `SET LOCAL preflyte.owner_email = '<email>'` in the same transaction.

## Invites

Admins invite by email and role on `/workspace`. There is no email service yet, so the page shows a link to
send by hand (`/invite/<id>`, valid 7 days). The invite only works for someone signed in with that email,
so invite the email the person signs in with.

## Tables

Better Auth's tables, mapped to ours: `user`, `session` (with `active_workspace_id`), `account` (Google
link), `verification`, `member` (workspace, user, role), `invitation`, `apikey` (`key` is a hash,
`reference_id` the workspace). Better Auth's "organization" is our existing `workspace` table, with `logo` and
`metadata` columns added. Ids are UUIDs.

## Settings

| Variable                                   |                                                                                                                                              |
| ------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `BETTER_AUTH_SECRET`                       | Signs sessions. Required outside local dev; `npm run keys:new` makes one. Different per environment.                                         |
| `BETTER_AUTH_URL`                          | This deployment's public URL. Without it, the request's host is used if it is localhost, `preflyte.app`, `*.preflyte.app` or `*.vercel.app`. |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | A Google OAuth client (web application) with redirect URI `<BETTER_AUTH_URL>/api/auth/callback/google` for each environment.                 |
| `INITIAL_OWNER_EMAILS`                     | Comma-separated. The legacy `API_KEYS` act on the oldest workspace one of these people owns.                                                 |
| `API_KEYS`                                 | Legacy static keys (`name:key`, comma separated). Remove once everyone uses workspace keys.                                                  |

Local development (`npm run dev`) also offers email + password sign-in, since there is no Google client on
localhost. It is off in every build.

## Not yet

- Invite emails, more sign-in providers (GitHub, Microsoft) or SSO, per-key permissions or rate limits, billing per workspace.
- Tracker credentials per workspace (for the GitHub Issues connector).
