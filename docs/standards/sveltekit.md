# SvelteKit

SvelteKit 3 on Node 22; `adapter-vercel` on Vercel, `adapter-node` elsewhere. Server-only code lives in
`src/lib/server/` so it can never be bundled for the browser.

## Imports and environment

1. Env vars are declared once, with a description, in `src/env.ts`, and read from `$app/env/private`
   (server) or `$app/env/public`. Never `process.env` in app code. Build/dev flags come from `$app/env`
   (`building`, `dev`, `browser`), not `$app/environment`.
2. `$lib/...` imports for now (the alias is deprecated in Kit 3; switch the whole repo to `#lib/...` in one
   dedicated PR, not file by file).

## Routes

3. **Pages read with `load`, write with form actions.** Forms are plain `<form method="POST">` with
   `use:enhance`, so they work without JavaScript.
4. **`/api/*` endpoints are for programs** (agents, curl, MCP). Pages don't call our own API with `fetch`
   when a form action or load does the job.
5. Wrap API handlers in `handle()` from `src/lib/server/http.ts` and form actions in `formAction()` from
   `src/lib/server/forms.ts`. Known errors (`RubricError`, Better Auth `APIError`) become `{ error }` with the
   right status; anything else is rethrown so it's logged as a 500.
6. Throw `redirect()` / `error()` from `@sveltejs/kit`; never catch them by accident. `formAction()` rethrows
   them untouched.
7. External redirects must be allow-listed: `redirect(303, url, { external: ['https://accounts.google.com'] })`.
   Redirect targets from user input go through `safeRedirectPath()` (same-site paths only).

## Load functions

8. `load` is pure: read, then return data. No writes, no module-level state.
9. Do authorization in `+page.server.ts` / `+server.ts`, not in `+layout.server.ts`: layouts don't rerun on
   every navigation and pages can be loaded without them. Layout loads may _display_ who is signed in.
10. Return only what the page shows. No password hashes, tokens, or other workspaces' data in `PageData`.

## State

11. **No per-user data in module-level variables on the server**: one server instance serves everyone.
    Module-level caches are only for values that are the same for every request (parsed env, config).
12. State that should survive a reload or be shareable (filters, tabs) goes in URL search params.

## Errors and responses

13. API errors are `{ "error": string, "details"?: string[] }` with an honest status: 400 bad input, 401 not
    signed in / bad key, 403 signed in but not allowed, 404 not found _or not yours_, 409 conflict, 422
    validation, 502 upstream (scoring) failed, 503 not configured.
14. Responses for signed-in people are not cached by shared caches (`Cache-Control: private, no-store`).

## Data

15. All SQL goes through drizzle in `src/lib/server/`. Every query on workspace data filters by the caller's
    workspace id; a row from another workspace is reported as not found.
16. Schema changes: edit `src/lib/server/db/schema.ts`, generate the SQL with drizzle-kit, commit it under
    `app/sql/`, and apply it to every database (Neon `dev` and `production`) before deploying.

## Tests

17. Pure logic gets unit tests next to it (`*.spec.ts`). Database code gets `*.db.spec.ts` tests that run
    against a throwaway `*_test` database (`npm run test:db`). Run `npm run check`, `npm run lint` and the
    tests before pushing.

## Sources

- SvelteKit docs: form actions <https://svelte.dev/docs/kit/form-actions>, state management
  <https://svelte.dev/docs/kit/state-management>, auth <https://svelte.dev/docs/kit/auth>
