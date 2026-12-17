# DRY, without hasty abstractions

DRY is about **knowledge**, not text: every fact (a rule, a limit, a role, a URL shape) should have one
authoritative home. Two pieces of code that merely look alike are not duplication if they would change for
different reasons.

## Rules

1. **One home per fact.** Roles and what they may do live in `app/src/lib/roles.ts`. Public routes live in
   one list. Limits (`MAX_ITEMS`, pass score) are named constants next to the code that enforces them.
   If you need a fact in two places, import it; never retype it.
2. **Rule of three for code shape.** Write it once. The second time, notice it. The third time, extract it.
   Exception: security checks are extracted on the **second** use, because a drifted copy is a hole.
3. **Prefer duplication over the wrong abstraction.** A helper that grows boolean flags or `if (caller === …)`
   branches is the wrong abstraction. Inline it back and re-extract once the real pattern is clear.
4. **Extract the boring, risky parts first:** input parsing, error-to-response mapping, auth guards,
   redirect-target validation. These are where copies drift into bugs.
5. **Keep call sites explicit.** A helper should remove noise, not hide what the route does. Passing
   `headers` to `auth.api.*` each time is fine; hiding which endpoint is called is not.
6. **Shared ≠ global.** Share through imports of pure functions and constants. No module-level mutable state
   on the server (see [sveltekit.md](sveltekit.md)).
7. **Tests may repeat themselves.** Readable, self-contained tests beat clever shared fixtures. Share only
   setup that would otherwise hide what's being tested (e.g. creating a workspace).

## In this repo

| Fact                                | Its one home                                                                            |
| ----------------------------------- | --------------------------------------------------------------------------------------- |
| Roles and permissions               | `app/src/lib/roles.ts` (`can()`, `roles`)                                               |
| Who the caller is, which workspace  | `app/src/hooks.server.ts` → `event.locals`; read via `app/src/lib/server/auth/guard.ts` |
| Public routes                       | `PUBLIC_ROUTES` in `app/src/lib/server/auth/routes.ts`                                  |
| Turning known errors into responses | `app/src/lib/server/http.ts` (API) and `app/src/lib/server/forms.ts` (form actions)     |
| Safe redirect targets               | `safeRedirectPath()` in `app/src/lib/server/http.ts`                                    |
| Env variables and their meaning     | `app/src/env.ts` (descriptions), `.env.example` (examples)                              |

## Sources

- Hunt & Thomas, _The Pragmatic Programmer_ (DRY is about knowledge): <https://en.wikipedia.org/wiki/Don%27t_repeat_yourself>
- Kent C. Dodds, AHA Programming (avoid hasty abstractions): <https://kentcdodds.com/blog/aha-programming>
- Sandi Metz, "duplication is far cheaper than the wrong abstraction" (cited in the above).
