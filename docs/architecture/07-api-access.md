# API access (v0: static keys)

> Superseded by [08-users-and-workspaces.md](08-users-and-workspaces.md). `API_KEYS` still works for API calls,
> acting on the workspace of the first `INITIAL_OWNER_EMAILS` person, until it is removed. Pages now use Google
> sign-in, not the key prompt.

Until real auth and workspaces exist, the deployed app is protected by a short list of **static, opaque API
keys**. It is enough to let two people (Madison and a coworker) call the API from anywhere with curl.

## How it works

- `API_KEYS` (host secret) holds named keys: `madison:<key>,coworker:<key>`. Generate keys with
  `npm run keys:new` (24 random bytes, base64url, `dg_` prefix). Each key must be at least 24 characters.
- `src/hooks.server.ts` runs before every route. Open routes: `/`, `/api/health`, built assets. Everything
  else needs a key:
  - API: `Authorization: Bearer <key>` or `X-API-Key: <key>`, else `401` JSON.
  - Pages: HTTP Basic, the key as password, so the browser's own sign-in prompt works with no login UI.
- Keys are compared as SHA-256 digests with `timingSafeEqual`, checking every key each time.
- The key's **name** is put on `event.locals.apiKeyName` and into generated item IDs (`api-<name>-…`), so
  scored items can be traced to a caller.
- No keys configured: open in `npm run dev`, `503` everywhere protected in production (fail closed).

## What this is not

- No per-key permissions: both keys can edit and publish definitions of done.
- No rate limit. JEV calls cost money, so keep the keys private and add limits before sharing wider.
- Rotation means editing `API_KEYS` and redeploying.

Replaced later by component 9 (auth / workspaces) in [01-components.md](01-components.md): keys per
workspace, stored hashed in Postgres, created and revoked in the web app.
