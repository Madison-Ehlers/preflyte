# Preflyte app

SvelteKit app: the landing page, the definition-of-done editor with versioning, and the JSON API that the MCP
server will call. Architecture: [../docs/architecture](../docs/architecture/README.md).

## Run the home page

The home page needs Node 22 and a scoring key, but no database:

```bash
cd app
npm install
echo 'JEV_API_KEY="<your key>"' >> .env   # see "Scoring key" below; never commit it
npm run dev                               # open http://localhost:5173
```

Type what you want done (or click **vague** / **ready**). When you pause, the server scores it against your
checks (three to start: specific rules or outcomes for the finished work, bounded work with a clear
end, and, as a tip that never blocks, how to verify it) and returns a yes probability per check plus the lines each answer rests on. Hover a check to see
its question, answer, weight and pass mark, with those lines highlighted. Click a red one to start a section
for it. **Build your own checks** edits, adds and removes checks (up to 8) for this visit; a refresh brings back the
starters.
When every required check passes and the score clears 70: **Cleared for takeoff ✈️**.

The page calls `POST /api/check`, which is public (no API key) so the page works signed out. It is limited to
60 calls a minute per client and stores nothing. Without a scoring key it answers `503` and the page says
scoring is not set up. Tips for failing checks load on their own from `POST /api/tip` (same limits),
which needs `ANTHROPIC_API_KEY`.

Everything else needs you signed in (or a workspace API key). Locally, `/login` offers email + password: the
first sign-in with an email makes the account. The rest of this file sets up Postgres for sign-in, the rubric
editor and `/api/score`.

## Run it

Prerequisites: **Node 22** (`nvm use`; the app refuses Node 23) and a Docker daemon. On macOS without Docker
Desktop: `brew install colima docker-compose && colima start`.

```bash
cp .env.example .env      # add the scoring key to score items (see "Scoring key" below)
npm install
npm run db:start          # Postgres 17 in Docker (compose.yaml), waits on the healthcheck
npm run db:push           # create the tables (prompts to confirm; add -- --force when there is no TTY)
npm run dev               # http://localhost:5173
```

Reset the database with `docker compose down -v && npm run db:start && npm run db:push`.

## Scoring key

Full scoring calls a hosted scoring model. Everything else (editing and publishing rubrics) works without a
key, and `/api/score` answers `503` until one is configured. The variable names below are internal.

1. Get a key. Either:
   - **TypeSafe direct:** sign in at [console.typesafe.ai](https://console.typesafe.ai), create a key at
     `/keys`. Defaults in `.env.example` already point here. Third-party posts say new signups were paused on
     2026-09-22; if so, use OpenRouter.
   - **OpenRouter:** create a key at [openrouter.ai/settings/keys](https://openrouter.ai/settings/keys) and set
     `JEV_BASE_URL=https://openrouter.ai/api/alpha`, `JEV_PATH=/decisions`, `JEV_MODEL=typesafe/jev-1.14`.
2. Put it in `app/.env` as `JEV_API_KEY` (`.env` is gitignored; never commit or paste a key into chat).
3. Run `npm run jev:check`. It makes one tiny live call, prints the last four characters of the key, and says
   whether the key, endpoint and model are accepted. Restart `npm run dev` after changing `.env`.
4. Pinned models: each rubric version stores the `JEV_MODEL` it was created with, so changing `JEV_MODEL`
   only affects new versions.

For deployed environments, set the same variables in the host's secret store, not in the repo.

## Where things are

| Path                                  | What                                                                                      |
| ------------------------------------- | ----------------------------------------------------------------------------------------- |
| `src/routes/+page.svelte`             | Home: your checks, scored as you type via `/api/check` (`src/lib/server/check.ts`)        |
| `src/routes/rubrics`                  | List and build your own check sets                                                        |
| `src/routes/rubrics/[id]/v/[version]` | Edit a draft, publish it, view published versions                                         |
| `src/routes/api`                      | JSON API (`/api/rubrics`, `/api/rubrics/:id/versions[/:version[/publish]]`, `/api/score`) |
| `src/routes/mcp`                      | Server for coding agents (`src/lib/server/mcp.ts`)                                        |
| `src/lib/library.ts`                  | Our library of well-worded "done" questions                                               |
| `src/lib/jev-types.ts`                | Question shapes, validation, and the `questions` payload sent for scoring                 |
| `src/lib/server/rubrics.ts`           | Versioning: drafts, publish, content hash                                                 |
| `src/lib/server/scoring.ts`           | Build the scoring request, interpret answers, store score runs                            |
| `src/lib/server/jev.ts`               | Scoring HTTP client with retries                                                          |
| `src/lib/server/db/schema.ts`         | Postgres schema (Drizzle)                                                                 |
| `src/lib/components/ui`               | shadcn-svelte components                                                                  |

## Checks

```bash
npm run check   # types
npm run lint    # prettier + eslint
npm test        # unit tests (the Postgres tests are skipped)
npm run test:db # everything, incl. Postgres tests, against a separate preflyte_test database
```

## Sign-in, workspaces and API keys

People sign in with Google and work in **workspaces** (teams) as owner, admin or member. Check sets, flyte plans
and scores belong to a workspace. Details: [08-users-and-workspaces.md](../docs/architecture/08-users-and-workspaces.md).

- **Workspace page** (`/workspace`, the avatar in the header): people and roles, invites (copy the link and
  send it; it works for whoever signs in with that email), API keys, switching and creating workspaces.
- **API keys**: admins make them on the workspace page. Each key is shown once, stored as a hash, acts on its
  workspace only, and can be revoked there. Send it as `Authorization: Bearer <key>` (or `X-API-Key`).
- **Legacy keys**: `API_KEYS="madison:dg_…,coworker:dg_…"` still works for API calls and acts on the
  `default` workspace (the one that holds checks made before sign-in). Remove it once everyone has a workspace
  key.
- `GET /api/health` is open. `GET /api/me` tells you which key or person you are and which workspace you act on.

## Use it from a coding agent

```bash
claude mcp add --transport http preflyte https://www.preflyte.app/mcp
```

No account needed. Add a workspace key to use your own checks:
[10-mcp-server.md](../docs/architecture/10-mcp-server.md).

## Try it with curl

```bash
export PREFLYTE_URL=https://<your-deployment>   # or http://localhost:5173
export PREFLYTE_KEY=pf_…                        # a key from the workspace page

# Is my key accepted?
curl -s "$PREFLYTE_URL/api/me" -H "Authorization: Bearer $PREFLYTE_KEY"

# Score one flyte plan with the latest published version of the built-in starter checks
curl -s "$PREFLYTE_URL/api/score" \
  -H "Authorization: Bearer $PREFLYTE_KEY" -H 'content-type: application/json' \
  -d '{
    "title": "Add Export CSV button to the invoices table",
    "body": "Acceptance: clicking Export downloads a CSV of the filtered rows, opens in Excel.",
    "parents": [{ "kind": "epic", "title": "CSV export for finance" }]
  }'

# Pin a version of the questions: "version": 1 (a published version number) or "latest" (default)
curl -s "$PREFLYTE_URL/api/score" \
  -H "Authorization: Bearer $PREFLYTE_KEY" -H 'content-type: application/json' \
  -d '{ "version": 1, "title": "Improve exports" }'

# See exactly what would be scored, without scoring or storing anything
curl -s "$PREFLYTE_URL/api/score" \
  -H "Authorization: Bearer $PREFLYTE_KEY" -H 'content-type: application/json' \
  -d '{ "dryRun": true, "version": 1, "title": "Improve exports" }'

# Which check sets and versions exist?
curl -s "$PREFLYTE_URL/api/rubrics" -H "Authorization: Bearer $PREFLYTE_KEY"
curl -s "$PREFLYTE_URL/api/rubrics/<rubricId>/versions" -H "Authorization: Bearer $PREFLYTE_KEY"
```

Always send `content-type: application/json`: SvelteKit rejects a cross-site form-encoded POST with `403`
before the key is checked.

### `POST /api/score`

| Field      | Meaning                                                                                                   |
| ---------- | --------------------------------------------------------------------------------------------------------- |
| `rubricId` | Check set to score against. Omitted: the built-in starter checks (created on the first call).             |
| `version`  | Published version number of its questions, or `"latest"` (default). Drafts are refused.                   |
| `dryRun`   | `true`: return what would be scored per item instead of scoring. Works without a scoring key.             |
| `title` …  | One flyte plan at the top level: `title` (required), `body`, `kind`, `labels`, `parents` (nearest first). |
| `items`    | Or up to 20 flyte plans: `[{ externalId?, title, body, kind, labels, parents }]`.                         |

The response names the `rubricId`, the `version` actually used and `passScore`, then per item a
0-100 `score`, `passed`, and a result per question. Errors are `{ "error": "…" }`: `400` bad input, `401` bad
key, `403` your role can't do that, `404` unknown version or another workspace's check set, `502` scoring failed, `503` scoring not set up on the server.

## Deploy

The app is one Node server plus Postgres. Whatever the host, it needs these secrets: `DATABASE_URL`,
`BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `INITIAL_OWNER_EMAILS`,
`JEV_API_KEY`, `ANTHROPIC_API_KEY` (plus `JEV_BASE_URL`/`JEV_PATH`/`JEV_MODEL` if not the defaults, and `API_KEYS` while legacy keys
are still in use).

**Google sign-in** needs an OAuth client in Google Cloud Console (APIs & Services → Credentials → Create
credentials → OAuth client ID → Web application). Add each URL's redirect URI, `<url>/api/auth/callback/google`
(one client can hold the dev and production URIs). Put the client ID and secret in `GOOGLE_CLIENT_ID` /
`GOOGLE_CLIENT_SECRET`, and `<url>` in `BETTER_AUTH_URL`. Set the consent screen to External so people outside
your Google Workspace can sign in.

1. **Database:** any Postgres 15+ reachable from the host (Neon, Supabase, RDS, a container…). Create the
   tables once from your machine: `DATABASE_URL=<url> npm run db:push -- --force`. Run it again after a schema
   change.
2. **App**, either:
   - **Docker** (Fly.io, Render, Railway, Cloud Run, a VM): `docker build -t preflyte app` then
     `docker run -p 3000:3000 -e DATABASE_URL=… -e API_KEYS=… -e JEV_API_KEY=… preflyte`. It listens on
     `PORT` (3000) and has a health check on `/api/health`.
   - **Vercel:** import the repo with root directory `app`; builds there switch to `adapter-vercel`
     automatically. Set the secrets as environment variables. Turn off Vercel Authentication (Deployment
     Protection) for the production URL, or external curl calls hit Vercel's login page instead of the API.
3. Check it: `curl $PREFLYTE_URL/api/health`, then the curl examples above.
