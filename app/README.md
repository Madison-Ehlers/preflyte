# Preflyte app

SvelteKit app: the landing page, the definition-of-done editor with versioning, and the JSON API that the MCP
server will call. Architecture: [../docs/architecture](../docs/architecture/README.md).

## Just look at it (no database, no keys)

The home page scores a prompt or ticket live in your browser, so it needs only Node 22:

```bash
cd app
npm install
npm run dev               # open http://localhost:5173
```

Type what you want done (or click **vague** / **ready**). Six cards answer the same questions as the demo
definition of done; hover one to see the question, its answer type (yes/no probability or a level), its
weight and pass mark, and the words in your text it used. Click a red card to add what's missing. When every
required question passes and the score clears 70: **Consider it done 👍**.

With `API_KEYS` unset, `npm run dev` leaves every page open on your machine. The rest of this file sets up
Postgres and a scoring key for full scoring.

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

## Try it

Open [localhost:5173/demo](http://localhost:5173/demo) ("Try it" in the header). Click **Create the demo
definition of done** once, load the strong or the vague example (or paste your own ticket) and hit **Score it**.
You get a 0-100 score, ready or not, and a pass/fail line per question. Without a scoring key it shows what
would be scored instead. Demo runs are stored as work items with source `demo`.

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
| `src/routes/+page.svelte`             | Home: live preflight check (scored in the browser by `src/lib/preflight.ts`)              |
| `src/routes/rubrics`                  | List and create definitions of done                                                       |
| `src/routes/demo`                     | Paste a ticket and score it                                                               |
| `src/routes/rubrics/[id]/v/[version]` | Edit a draft, publish it, view published versions                                         |
| `src/routes/api`                      | JSON API (`/api/rubrics`, `/api/rubrics/:id/versions[/:version[/publish]]`, `/api/score`) |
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

## API keys

Every `/api` call and every page except the landing page needs an API key. Keys are static and opaque, set
in `API_KEYS` as `name:key` pairs (one for Madison, one for a coworker):

```bash
npm run keys:new   # prints a fresh random key; run it once per person
# then on the host (never in the repo or chat):
API_KEYS="madison:dg_…,coworker:dg_…"
```

- API calls: `Authorization: Bearer <key>` (or `X-API-Key: <key>`). Wrong or missing key: `401`.
- Browser pages (`/demo`, `/rubrics`): the browser asks you to sign in; any username, the key as password.
- `GET /api/health` is open (for the host's health check). `GET /api/me` tells you which key you used.
- Locally, leaving `API_KEYS` empty keeps `npm run dev` open. In production an empty `API_KEYS` makes every
  protected route answer `503`, so a missing secret never leaves the app open.
- To rotate a key, change its value in `API_KEYS` and restart/redeploy. The name shows up in stored item IDs.

## Try it with curl

```bash
export PREFLYTE_URL=https://<your-deployment>   # or http://localhost:5173
export PREFLYTE_KEY=dg_…                        # your key from API_KEYS

# Is my key accepted?
curl -s "$PREFLYTE_URL/api/me" -H "Authorization: Bearer $PREFLYTE_KEY"

# Score one ticket with the latest published version of the built-in demo definition of done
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

# Which definitions of done and versions exist?
curl -s "$PREFLYTE_URL/api/rubrics" -H "Authorization: Bearer $PREFLYTE_KEY"
curl -s "$PREFLYTE_URL/api/rubrics/<rubricId>/versions" -H "Authorization: Bearer $PREFLYTE_KEY"
```

Always send `content-type: application/json`: SvelteKit rejects a cross-site form-encoded POST with `403`
before the key is checked.

### `POST /api/score`

| Field      | Meaning                                                                                               |
| ---------- | ----------------------------------------------------------------------------------------------------- |
| `rubricId` | Definition of done to score against. Omitted: the built-in demo one (created on the first call).      |
| `version`  | Published version number of its questions, or `"latest"` (default). Drafts are refused.               |
| `dryRun`   | `true`: return what would be scored per item instead of scoring. Works without a scoring key.         |
| `title` …  | One ticket at the top level: `title` (required), `body`, `kind`, `labels`, `parents` (nearest first). |
| `items`    | Or up to 20 tickets: `[{ externalId?, title, body, kind, labels, parents }]`.                         |

The response names the `rubricId`, the `version` actually used and `passScore`, then per item a
0-100 `score`, `passed`, and a result per question. Errors are `{ "error": "…" }`: `400` bad input, `401` bad
key, `404` unknown version, `502` scoring failed, `503` scoring not set up on the server.

## Deploy

The app is one Node server plus Postgres. Whatever the host, it needs these secrets: `DATABASE_URL`,
`API_KEYS`, `JEV_API_KEY` (plus `JEV_BASE_URL`/`JEV_PATH`/`JEV_MODEL` if not the defaults).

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
