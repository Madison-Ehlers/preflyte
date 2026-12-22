# Auth: sign-in, sessions, workspaces, roles, API keys

Design and tables: [../architecture/08-users-and-workspaces.md](../architecture/08-users-and-workspaces.md).
This file is the _how to write code_ side.

## Who is calling: decided once, in `hooks.server.ts`

1. `hooks.server.ts` is the only place that reads credentials. It runs two handles in `sequence`:
   - **authenticate**: API key (workspace `pf_` key or legacy `API_KEYS`) on `/api/*` and `/mcp`, otherwise the Better
     Auth session cookie. It fills `event.locals` (`user`, `session`, `workspaceId`, `role`, `via`,
     `apiKeyName`) and hands `/api/auth/*` to Better Auth (`svelteKitHandler`).
   - **authorize**: public routes pass; everything else needs a workspace (401 JSON for `/api`, redirect to
     `/login` for pages).
2. **Decide on `event.route.id`, not `event.url.pathname`.** Encoded paths (`/%61pi/…`) can slip past string
   checks on the pathname; the route id is what SvelteKit actually runs.
3. A wrong API key is a 401. It never falls back to a cookie session. `/mcp` ignores cookies altogether.

## Check again where the data is used

4. Every load, action and endpoint that touches workspace data calls a guard from
   `src/lib/server/auth/guard.ts`: `requireWorkspace()` (who and which workspace) and `requireRole(action,
what)` (may they do it). The hook is the front door; the guard is the lock on each room. Both are needed:
   routes get added, hooks get refactored.
5. Permissions are named actions from `src/lib/roles.ts` (`{ checks: ['publish'] }`), never role names
   compared inline (`role === 'admin'`). The UI uses the same `can()` to hide what you can't do, but hiding is
   a courtesy, not security.
6. The role is read from `member` on every request, so a demotion or removal takes effect at once, without
   waiting for the session to expire.

## Data isolation

7. Server functions that read or write workspace data take the workspace id as an argument and filter on
   it. Another workspace's row is a 404, not a 403, so ids can't be probed.
8. Never trust a workspace id from the request body or URL for authorization; use `locals.workspaceId`.

## Sessions (Better Auth)

9. Server-side sessions in Postgres, so sign-out and removal revoke at once. Cookies are `HttpOnly`,
   `SameSite=Lax`, and `Secure` with the `__Secure-` prefix on HTTPS (Better Auth defaults; don't override).
10. Sessions last 7 days and refresh daily while in use. Sign-out deletes the session row, not just the
    cookie.
11. `BETTER_AUTH_SECRET` is required outside local dev, differs per environment, and is never committed.
12. Call Better Auth from the server with `auth.api.*({ body, headers: request.headers })`, **always with
    headers**, even for calls that don't need a session (`verifyApiKey`): without them Better Auth can't
    resolve its base URL and the call fails. Keep `sveltekitCookies(getRequestEvent)` as the **last** plugin so cookies those calls set
    reach the response.

## API keys

13. Keys are created by admins in the app, shown once, stored hashed, and act as admin in one workspace.
    Name them after who uses them. Revoke instead of sharing.
14. Accept keys only in headers (`Authorization: Bearer`, `X-API-Key`), never in URLs, and only on `/api/*` and
    `/mcp`.

## Redirects and input

15. `next=` and similar targets go through `safeRedirectPath()`: same-site absolute paths only, no `//` or
    `/\`. External redirects need an allow-list (`{ external: [...] }`).
16. Validate form input at the edge (`str()`, role whitelist via `asRole()`), and let Better Auth validate
    what it owns (emails, invitation state).

## Don't

- Don't add a second way to authenticate without updating `hooks.server.ts`, this file, and the tests.
- Don't log tokens, keys, cookies or full request headers.
- Don't put secrets in `PageData`, URLs, or error messages.

## Sources

- SvelteKit auth: <https://svelte.dev/docs/kit/auth>
- Better Auth + SvelteKit: <https://better-auth.com/docs/integrations/svelte-kit>
- Better Auth organizations and API keys: <https://better-auth.com/docs/plugins/organization>,
  <https://better-auth.com/docs/plugins/api-key>
- OWASP Session Management Cheat Sheet: <https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html>
- OWASP Authentication Cheat Sheet: <https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html>
